//! Only the exact former production authority is eligible. Do not feed an
//! arbitrary saved string through a forgiving browser URL normalizer first.
use crate::{Error, Result};
use serde_json::Value;

pub const OFFICIAL: &str = "https://veynelo.ru";
pub const LEGACY: &str = "5.16.20.122";

/// Replace only the authority, retaining relative endpoints and escaped room
/// names verbatim. In particular, leave private ports and userinfo untouched.
pub fn migrate_endpoint(value: &str) -> Option<String> {
    // Match the JS WhiteSpace / LineTerminator set, including BOM but not NEL.
    let space = |c: char| c == '\u{feff}' || (c != '\u{85}' && c.is_whitespace());
    let raw = value.trim_matches(space);
    if raw
        .chars()
        .any(|ch| space(ch) || ch.is_control() || ch == '\\')
    {
        return None;
    }
    let (scheme, rest) = match raw.split_once("://") {
        Some((proto, tail))
            if !proto.is_empty() && proto.chars().all(|ch| ch.is_ascii_alphabetic()) =>
        {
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
            key if connection_field(key, base) => count += update_scalar(value),
            "serverSeen" => {
                // The Electron 16 format indexes the most recent read time by origin.
                if let Some(times) = value.as_object_mut() {
                    let mut best = match times.get(OFFICIAL) {
                        None => 0,
                        Some(old) => match old.as_u64() {
                            Some(value) => value,
                            None => continue, // a different schema must not be overwritten
                        },
                    };
                    let mut remove = Vec::new();
                    for (key, time) in times.iter() {
                        if let Some(url) = migrate_endpoint(key)
                            && url.strip_suffix('/').unwrap_or(&url) == OFFICIAL
                            && let Some(last) = time.as_u64()
                        {
                            remove.push(key.to_string());
                            best = last.max(best);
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
fn connection_field(key: &str, base: bool) -> bool {
    (base && matches!(key, "url" | "origin"))
        || matches!(
            key,
            "serverUrl"
                | "remoteUrl"
                | "preferredUrl"
                | "preferredOrigin"
                | "server"
                | "apiBase"
                | "apiUrl"
                | "wsUrl"
                | "websocketUrl"
                | "eventsUrl"
                | "sseUrl"
                | "updateUrl"
                | "updateBaseUrl"
        )
}
fn rewrite_server(entry: &mut Value) -> usize {
    // Entries in a server list have the same endpoint names as a connection.
    // Never descend into user-defined labels, credentials, or nested settings.
    let Some(map) = entry.as_object_mut() else {
        return 0;
    };
    map.iter_mut()
        .filter(|(key, _)| connection_field(key, true))
        .map(|(_, value)| update_scalar(value))
        .sum()
}
/// `Value` collapses repeated object names, even when a key is written using
/// a different escape. Only run on JSON that has *already* passed the parser.
/// Each ':' outside a quoted string denotes exactly one object member. Compare
/// that count to the parsed document before writing any part of a profile.
pub(crate) fn preserves_members(bytes: &[u8], parsed: &Value) -> bool {
    fn members(value: &Value) -> usize {
        match value {
            Value::Object(m) => m.len() + m.values().map(members).sum::<usize>(),
            Value::Array(a) => a.iter().map(members).sum(),
            _ => 0,
        }
    }
    let mut quoted = false;
    let mut escaped = false;
    let mut count = 0;
    for &byte in bytes {
        match byte {
            _ if escaped => escaped = false,
            b'\\' if quoted => escaped = true,
            b'"' => quoted = !quoted,
            b':' if !quoted => count += 1,
            _ => {}
        }
    }
    count == members(parsed)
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
    let intact = preserves_members(bytes, &object);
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
    if !intact {
        return Err(Error::Malformed);
    }
    let mut result = Vec::with_capacity(original.len());
    if bytes.len() != original.len() {
        result.extend_from_slice(b"\xef\xbb\xbf");
    }
    serde_json::to_writer_pretty(&mut result, &object).map_err(|_| Error::Malformed)?;
    result.push(b'\n');
    Ok(Some(result))
}
