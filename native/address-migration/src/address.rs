//! Only the exact former production authority is eligible. Do not feed an
//! arbitrary saved string through a forgiving browser URL normalizer first.
use crate::{Error, Result};
use serde_json::Value;

pub const OFFICIAL: &str = "https://veynelo.ru";
pub const LEGACY: &str = "5.16.20.122";

/// Replace only the authority, retaining relative endpoints and escaped room
/// names verbatim. In particular, leave private ports and userinfo untouched.
pub fn migrate_endpoint(value: &str) -> Option<String> {
    let raw = value.trim();
    if raw
        .chars()
        .any(|ch| ch.is_whitespace() || ch.is_control() || ch == '\\')
    {
        return None;
    }
    let (scheme, rest) = match raw.split_once("://") {
        Some((proto, tail)) if proto.chars().all(|ch| ch.is_ascii_alphabetic()) => {
            (proto.to_ascii_lowercase(), tail)
        }
        _ => (String::new(), raw),
    };
    let end = rest.find(['/', '?', '#']).unwrap_or(rest.len());
    let (host, path) = rest.split_at(end);
    let port = host.strip_prefix(LEGACY)?;
    let new = match (scheme.as_str(), port) {
        ("" | "http", "" | ":80") | ("" | "https", ":443") | ("https", "") => OFFICIAL,
        ("ws", "" | ":80") | ("wss", "" | ":443") => "wss://veynelo.ru",
        _ => return None,
    };
    Some(format!("{new}{path}"))
}

fn update_scalar(item: &mut Value) -> usize {
    if let Some(next) = item.as_str().and_then(migrate_endpoint) {
        *item = Value::String(next);
        1
    } else {
        0
    }
}

fn rewrite_fields(item: &mut Value, base: bool) -> usize {
    let Some(map) = item.as_object_mut() else {
        return 0;
    };
    let mut count = 0;
    for (field, value) in map.iter_mut() {
        match field.as_str() {
            "url" | "origin" if base => count += update_scalar(value),
            "serverUrl" | "remoteUrl" | "preferredUrl" | "preferredOrigin" | "server"
            | "apiBase" | "apiUrl" | "wsUrl" | "websocketUrl" | "eventsUrl" | "sseUrl"
            | "updateUrl" | "updateBaseUrl" => count += update_scalar(value),
            "serverSeen" => {
                // The Electron 16 format indexes the most recent read time by origin.
                if let Some(times) = value.as_object_mut() {
                    let mut best = times.get(OFFICIAL).and_then(|x| x.as_u64());
                    let mut remove = Vec::new();
                    for (key, time) in times.iter() {
                        if migrate_endpoint(key).as_deref() == Some(OFFICIAL)
                            && let Some(last) = time.as_u64()
                        {
                            remove.push(key.to_string());
                            best = Some(last.max(best.unwrap_or(0)));
                        }
                    }
                    if !remove.is_empty() {
                        count += remove.len();
                        for key in remove {
                            times.shift_remove(&key);
                        }
                        times.insert(OFFICIAL.into(), Value::from(best));
                    }
                }
            }
            "servers" | "serverFallbacks" | "fallback"
                if base || field == "serverFallbacks" || field == "servers" =>
            {
                if let Some(entries) = value.as_array_mut() {
                    for entry in entries {
                        count += if entry.is_object() {
                            rewrite_server(entry)
                        } else {
                            update_scalar(entry)
                        };
                    }
                }
            }
            _ => {}
        }
    }
    count
}
fn rewrite_server(entry: &mut Value) -> usize {
    let mut count = 0;
    if let Some(map) = entry.as_object_mut() {
        for key in [
            "url",
            "origin",
            "server",
            "serverUrl",
            "remoteUrl",
            "preferredUrl",
        ] {
            if let Some(url) = map.get_mut(key) {
                count += update_scalar(url);
            }
        }
    }
    count
}
pub(crate) fn updated(file: &str, original: &[u8]) -> Result<Option<Vec<u8>>> {
    let bytes = original.strip_prefix(b"\xef\xbb\xbf").unwrap_or(original);
    let base = matches!(
        file,
        "connection.json" | "server-connection.json" | "servers.json" | "default-server.json"
    );
    let mut object: Value = match serde_json::from_slice(bytes) {
        Ok(object) => object,
        Err(_) if !bytes.windows(LEGACY.len()).any(|w| w == LEGACY.as_bytes()) => return Ok(None),
        Err(_) => return Err(Error::Malformed),
    };
    let count = match &mut object {
        Value::String(_) if base => update_scalar(&mut object),
        Value::Array(array) if file == "servers.json" => array
            .iter_mut()
            .map(|item| {
                if item.is_object() {
                    rewrite_server(item)
                } else {
                    update_scalar(item)
                }
            })
            .sum(),
        Value::Object(_) => rewrite_fields(&mut object, base),
        _ => 0,
    };
    if count == 0 {
        return Ok(None);
    }
    let mut result = Vec::with_capacity(original.len());
    if bytes.len() != original.len() {
        result.extend_from_slice(b"\xef\xbb\xbf");
    }
    serde_json::to_writer_pretty(&mut result, &object).map_err(|_| Error::Malformed)?;
    result.push(b'\n');
    Ok(Some(result))
}
