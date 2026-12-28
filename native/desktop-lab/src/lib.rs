//! Protocol and window rules for a disposable loopback client. No production
//! address, authentication data or installer is part of the desktop harness.

pub const PROTOCOL: &str = "17.0.41";
pub const DEFAULT_PORT: u16 = 18741;

use serde::{Deserialize, Serialize};
use sha2::{Digest, Sha256};
use std::{fmt, time::Duration};

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub struct Local(u16);

impl Local {
    pub fn new(port: u16) -> Option<Self> {
        (port >= 1024).then_some(Self(port))
    }
    pub fn port(self) -> u16 {
        self.0
    }
    pub fn origin(self) -> String {
        format!("http://127.0.0.1:{}", self.0)
    }
    pub fn accepts(self, raw: &str) -> bool {
        // WebView2 supplies the absolute URI. No relative URLs, credentials,
        // host suffixes, content attachments, encoded paths or other ports.
        if raw.len() > 4096 || raw.bytes().any(|b| b <= 32 || b == b'\\' || b == 127) {
            return false;
        }
        let Some(tail) = raw.strip_prefix(&self.origin()) else {
            return false;
        };
        let path = tail.split(['?', '#']).next().unwrap_or_default();
        if matches!(path, "/" | "/index.html") {
            return true;
        }
        path.strip_prefix("/room/").is_some_and(|id| {
            (1..=128).contains(&id.len())
                && id
                    .bytes()
                    .all(|b| b.is_ascii_alphanumeric() || matches!(b, b'-' | b'_'))
        })
    }
    pub fn message(self, source: &str, payload: &str) -> Option<Room> {
        if !self.accepts(source) || payload.len() > 192 {
            return None;
        }
        let room: Room = serde_json::from_str(payload).ok()?;
        if room.participants > 10000 {
            return None;
        }
        Some(if room.joined { room } else { Room::default() })
    }
    pub fn bridge(self) -> String {
        include_str!("../bridge.js").replace("@@ORIGIN@@", &self.origin())
    }
    pub fn verify(self, pins: Pins<'_>) -> Result<(), Failure> {
        if !pins.valid() {
            return Err(Failure::NoPins);
        }
        let config = ureq::Agent::config_builder()
            .proxy(None)
            .max_redirects(0)
            .timeout_global(Some(Duration::from_secs(3)))
            .build();
        let agent = ureq::Agent::new_with_config(config);
        let fetch = |path: &str, limit| -> Result<Vec<u8>, Failure> {
            let mut response = agent
                .get(format!("{}{path}", self.origin()))
                .header("Cache-Control", "no-store")
                .header("Accept-Encoding", "identity")
                .call()
                .map_err(|_| Failure::Unavailable)?;
            if response.status().as_u16() != 200 {
                return Err(Failure::Unavailable);
            }
            response
                .body_mut()
                .with_config()
                .limit(limit)
                .read_to_vec()
                .map_err(|_| Failure::Response)
        };
        let info = |name: &str| -> Result<serde_json::Value, Failure> {
            serde_json::from_slice(&fetch(name, 8192)?).map_err(|_| Failure::Response)
        };
        let ready = info("/api/ready")?;
        if ready["ready"] != true || ready["version"] != PROTOCOL {
            return Err(Failure::Protocol);
        }
        let health = info("/api/health")?;
        if health["ok"] != true
            || health["clientProtocol"] != 2
            || health["builtinTurn"] != false
            || health["builtinStun"] != false
        {
            return Err(Failure::Protocol);
        }
        for (path, expected) in [("/", pins.document), ("/sw.js", pins.worker)] {
            let bytes = fetch(path, 1024 * 1024)?;
            if digest(&bytes) != expected {
                return Err(Failure::Assets);
            }
        }
        Ok(())
    }
}

fn digest(bytes: &[u8]) -> String {
    use std::fmt::Write;
    Sha256::digest(bytes)
        .iter()
        .fold(String::with_capacity(64), |mut s, b| {
            write!(&mut s, "{b:02x}").unwrap();
            s
        })
}

#[derive(Debug, Clone, Copy)]
pub struct Pins<'a> {
    pub document: &'a str,
    pub worker: &'a str,
}

impl Pins<'_> {
    pub fn compiled() -> Pins<'static> {
        Pins {
            document: env!("LAB_INDEX_SHA256"),
            worker: env!("LAB_WORKER_SHA256"),
        }
    }
    pub fn valid(self) -> bool {
        [self.document, self.worker].iter().all(|value| {
            value.len() == 64
                && value
                    .bytes()
                    .all(|b| b.is_ascii_digit() || (b'a'..=b'f').contains(&b))
        })
    }
}
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum Failure {
    NoPins,
    Unavailable,
    Response,
    Protocol,
    Assets,
}
impl fmt::Display for Failure {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        f.write_str(match self{
            Failure::NoPins=>"Тестовое окно собрано без контрольных сумм интерфейса.",
            Failure::Unavailable=>"Локальная проверка недоступна. Запустите ./start.sh --media в комплекте Linux и проверьте порт.",
            Failure::Response=>"Локальный сервер вернул некорректный ответ.",
            Failure::Protocol=>"Для проверки нужен локальный сервер 17.0.41 с протоколом 2 из комплекта.",
            Failure::Assets=>"Версия интерфейса отличается от комплекта окна. Откройте соответствующий локальный стенд.",
        })
    }
}
impl std::error::Error for Failure {}

// No host commands, arguments, URLs, names, paths or message text are
// accepted from the renderer. The native process only presents call state.
#[derive(Clone, Copy, Debug, Default, PartialEq, Eq, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct Room {
    pub joined: bool,
    pub muted: bool,
    pub deafened: bool,
    pub ptt: bool,
    pub participants: u16,
    pub unread: u16,
}
impl Room {
    pub fn tooltip(self) -> String {
        if !self.joined {
            return "VEYNELO NEXT · Проверка · Главная".to_owned();
        }
        let mic = if self.deafened {
            "Звук выключен"
        } else if self.ptt && self.muted {
            "PTT · Ожидание"
        } else if self.muted {
            "Микрофон выключен"
        } else {
            "Микрофон включён"
        };
        let unread = if self.unread > 0 {
            format!(" · Новых: {}", self.unread)
        } else {
            String::new()
        };
        format!(
            "VEYNELO NEXT · В комнате: {} · {mic}{unread}",
            self.participants
        )
    }
}

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum Action {
    Mute,
    Deafen,
    Chat,
    Leave,
    Wake,
}
impl Action {
    pub fn code(self, room: Room) -> Option<&'static str> {
        if !room.joined {
            return None;
        }
        Some(match self {
            Self::Mute if room.ptt || room.deafened => return None,
            Self::Mute => "window.veyneloLab?.dispatch('toggle-mute')",
            Self::Deafen => "window.veyneloLab?.dispatch('toggle-deafen')",
            Self::Chat => "window.veyneloLab?.dispatch('show-chat')",
            Self::Leave => "window.veyneloLab?.dispatch('leave')",
            Self::Wake => "window.veyneloLab?.dispatch('system-resume')",
        })
    }
}

#[derive(Debug, Clone, Copy, Serialize, Deserialize, PartialEq, Eq)]
#[serde(deny_unknown_fields)]
pub struct Bounds {
    pub left: i32,
    pub top: i32,
    pub width: u32,
    pub height: u32,
}
impl Bounds {
    fn overlap(&self, other: &Bounds) -> u64 {
        let intersect = |a: i32, w: u32, b: i32, x: u32| {
            let end = (a as i64 + w as i64).min(b as i64 + x as i64);
            (end - a.max(b) as i64).max(0) as u64
        };
        intersect(self.left, self.width, other.left, other.width)
            * intersect(self.top, self.height, other.top, other.height)
    }
    pub fn sane(self) -> bool {
        (320..=32768).contains(&self.width)
            && (180..=32768).contains(&self.height)
            && self.left.unsigned_abs() <= 262144
            && self.top.unsigned_abs() <= 262144
    }
}

#[derive(Debug, Clone, Copy, Serialize, Deserialize, PartialEq, Eq)]
#[serde(deny_unknown_fields)]
pub struct Placement {
    pub rect: Bounds,
    pub dpi: u32,
    pub maximized: bool,
}
impl Placement {
    pub fn valid(&self) -> bool {
        self.rect.sane() && (48..=960).contains(&self.dpi)
    }
}
// Monitor list begins with the primary work area (excluding taskbar).
// Retain only window geometry, in physical pixels with the original DPI.
pub fn restore(saved: Option<Placement>, monitors: &[(Bounds, u32)]) -> Option<Placement> {
    let saved = saved.filter(Placement::valid);
    let mut selected = None;
    let mut most = 0;
    for &(bounds, dpi) in monitors {
        if !bounds.sane() || !(48..=960).contains(&dpi) {
            continue;
        }
        let overlap = saved.map_or(0, |p| p.rect.overlap(&bounds));
        if selected.is_none() || overlap > most {
            selected = Some((bounds, dpi));
            most = overlap;
        }
    }
    let (screen, dpi) = selected?;
    let logical = |v: u32| v * dpi / 96;
    let desired = saved
        .map(|p| (p.rect.width * dpi / p.dpi, p.rect.height * dpi / p.dpi))
        .unwrap_or((logical(1344), logical(856)));
    let size = |available: u32, preferred: u32, min: u32| {
        preferred.max(logical(min)).min(
            available
                .saturating_sub(logical(56))
                .max(logical(min))
                .min(available),
        )
    };
    let width = size(screen.width, desired.0, 740);
    let height = size(screen.height, desired.1, 480);
    let coord = |start: i32, room: u32, prior: Option<i32>| {
        let slack = room as i32;
        if most == 0 {
            return start + slack / 2;
        }
        prior.unwrap_or(start).clamp(start, start + slack)
    };
    Some(Placement {
        rect: Bounds {
            left: coord(
                screen.left,
                screen.width - width,
                saved.map(|p| p.rect.left),
            ),
            top: coord(
                screen.top,
                screen.height - height,
                saved.map(|p| p.rect.top),
            ),
            width,
            height,
        },
        dpi,
        maximized: saved.is_some_and(|p| p.maximized),
    })
}

#[cfg(test)]
mod tests;
