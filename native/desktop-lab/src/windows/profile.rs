use super::{App, Problem};
use std::{
    env,
    fs::{self, File},
    io::{self, Read, Write},
    mem::size_of,
    os::windows::fs::{MetadataExt, OpenOptionsExt},
    path::{Path, PathBuf},
};
use tao::{
    event_loop::EventLoopWindowTarget, platform::windows::MonitorHandleExtWindows, window::Window,
};
use veynelo_desktop_lab::{Bounds, Placement, restore};
use windows_sys::Win32::Graphics::Gdi::{GetMonitorInfoW, MONITORINFO};

pub struct Profile {
    path: PathBuf,
    _lock: File,
    pub position: Option<Placement>,
}
fn checked_dir(parent: &Path, name: &str) -> Result<PathBuf, Problem> {
    let path = parent.join(name);
    if let Err(e) = fs::create_dir(&path)
        && e.kind() != io::ErrorKind::AlreadyExists
    {
        return Err(e.into());
    }
    let meta = fs::symlink_metadata(&path)?;
    if !meta.is_dir() || meta.file_attributes() & 0x400 != 0 {
        return Err("Недопустимая папка профиля.".into());
    }
    Ok(path)
}

fn saved(path: &Path) -> Option<Placement> {
    let path = path.join("position.json");
    let meta = fs::symlink_metadata(&path).ok()?;
    if !meta.is_file() || meta.len() > 1024 || meta.file_attributes() & 0x400 != 0 {
        return None;
    }
    let mut bytes = Vec::new();
    File::open(path)
        .ok()?
        .take(1025)
        .read_to_end(&mut bytes)
        .ok()?;
    serde_json::from_slice(&bytes).ok()
}

impl Profile {
    pub fn open(port: u16, events: &EventLoopWindowTarget<App>) -> Result<Self, Problem> {
        let local = PathBuf::from(env::var_os("LOCALAPPDATA").ok_or("LOCALAPPDATA недоступна")?);
        if !local.is_absolute() {
            return Err("Не найдена папка локального профиля.".into());
        }
        let root = checked_dir(&local, "VeyneloNextLab")?;
        let path = checked_dir(&root, &port.to_string())?;
        let lock = File::options()
            .create(true)
            .truncate(false)
            .read(true)
            .write(true)
            .share_mode(0)
            .custom_flags(0x00200000)
            .open(path.join("window.lock"))
            .map_err(|_| "Профиль занят или недоступен. Проверьте значок VEYNELO NEXT в трее.")?;
        let monitors = events
            .primary_monitor()
            .into_iter()
            .chain(events.available_monitors())
            .filter_map(|m| {
                let mut info = MONITORINFO {
                    cbSize: size_of::<MONITORINFO>() as u32,
                    ..Default::default()
                };
                // SAFETY: borrow a monitor handle from Tao and pass a correctly
                // sized, writable MONITORINFO for this synchronous call only.
                if unsafe { GetMonitorInfoW(m.hmonitor() as _, &mut info) } == 0 {
                    return None;
                }
                let area = info.rcWork;
                Some((
                    Bounds {
                        left: area.left,
                        top: area.top,
                        width: area.right.abs_diff(area.left),
                        height: area.bottom.abs_diff(area.top),
                    },
                    (m.scale_factor() * 96.).round() as u32,
                ))
            })
            .collect::<Vec<_>>();
        let position = restore(saved(&path), &monitors);
        Ok(Self {
            path,
            _lock: lock,
            position,
        })
    }
    pub fn web_dir(&self) -> Result<PathBuf, Problem> {
        checked_dir(&self.path, "WebView2")
    }
    pub fn capture(&mut self, window: &Window) {
        if !window.is_visible() || window.is_minimized() {
            return;
        }
        if window.is_maximized() {
            if let Some(position) = self.position.as_mut() {
                position.maximized = true;
            }
            return;
        }
        let Ok(pos) = window.outer_position() else {
            return;
        };
        let size = window.outer_size();
        let placement = Placement {
            rect: Bounds {
                left: pos.x,
                top: pos.y,
                width: size.width,
                height: size.height,
            },
            dpi: (window.scale_factor() * 96.).round() as u32,
            maximized: false,
        };
        if placement.valid() {
            self.position = Some(placement);
        }
    }
    pub fn save(&self) -> io::Result<()> {
        if let Some(position) = self.position {
            let path = self
                .path
                .join(format!(".position-{}.tmp", std::process::id()));
            let mut temp = File::create_new(&path)?;
            temp.write_all(&serde_json::to_vec(&position)?)?;
            temp.sync_all()?;
            drop(temp);
            fs::rename(path, self.path.join("position.json"))?;
        }
        Ok(())
    }
}
