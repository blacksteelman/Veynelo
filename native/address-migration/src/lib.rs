//! Independent native module for the supplied host. This is not an older client
//! rebuilt as 17.0.41. Run at startup before opening the profile or the WebView.
mod address;
mod verify;
pub use address::{LEGACY, OFFICIAL, migrate_endpoint};
use std::{
    fs::{self, File, OpenOptions},
    io::{Read, Write},
    path::Path,
};
use tempfile::NamedTempFile;
pub use verify::verify_domain;

const FILES: [&str; 6] = [
    "servers.json",
    "desktop-preferences.json",
    "desktop-settings.json",
    "server-connection.json",
    "default-server.json",
    "connection.json",
];
const BACKUP: &str = ".veynelo-address-v1";
const LIMIT: u64 = 2 * 1024 * 1024;
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Error {
    UnsafePath,
    TooLarge,
    Malformed,
    Io,
    Busy,
    Unverified,
    Incompatible,
    Changed,
    Recovery,
}
impl From<std::io::Error> for Error {
    fn from(_: std::io::Error) -> Self {
        Error::Io
    }
}
impl std::fmt::Display for Error {
    fn fmt(&self, f: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        f.write_str(match self {
            Self::Unverified => "Не удалось проверить HTTPS и доступность veynelo.ru",
            Self::Incompatible => "Адрес или версия ответа сервера не подтверждены",
            Self::Busy => "Профиль занят",
            Self::UnsafePath => "Неподходящий файл или каталог профиля",
            Self::TooLarge => "Размер файла настроек превышает лимит",
            Self::Malformed => "Формат настроек не распознан",
            Self::Io => "Не удалось прочитать или сохранить настройки",
            Self::Changed => "Настройки изменились после резервного копирования",
            Self::Recovery => "Проверьте резервные копии профиля",
        })
    }
}
impl std::error::Error for Error {}
pub type Result<T> = std::result::Result<T, Error>;

fn link(meta: &fs::Metadata) -> bool {
    #[cfg(windows)]
    {
        use std::os::windows::fs::MetadataExt;
        const FILE_ATTRIBUTE_REPARSE_POINT: u32 = 0x400;
        if meta.file_attributes() & FILE_ATTRIBUTE_REPARSE_POINT != 0 {
            return true;
        }
    }
    meta.is_symlink()
}
fn directory(path: &Path, missing_ok: bool) -> Result<bool> {
    match path.symlink_metadata() {
        Ok(meta) if meta.is_dir() && !link(&meta) => Ok(true),
        Err(error) if error.kind() == std::io::ErrorKind::NotFound && missing_ok => Ok(false),
        _ => Err(Error::UnsafePath),
    }
}
fn read(path: &Path) -> Result<Option<Vec<u8>>> {
    match path.symlink_metadata() {
        Ok(meta) if meta.is_file() && !link(&meta) => {}
        Err(error) if error.kind() == std::io::ErrorKind::NotFound => return Ok(None),
        _ => return Err(Error::UnsafePath),
    }
    let mut bytes = Vec::new();
    File::open(path)?.take(LIMIT + 1).read_to_end(&mut bytes)?;
    if bytes.len() as u64 > LIMIT {
        return Err(Error::TooLarge);
    }
    Ok(Some(bytes))
}
fn flush_dir(dir: &Path) -> Result<()> {
    #[cfg(unix)]
    File::open(dir)?.sync_all()?;
    #[cfg(not(unix))]
    let _ = dir;
    Ok(())
}
fn atomic(path: &Path, before: Option<&[u8]>, bytes: &[u8]) -> Result<()> {
    let parent = path.parent().ok_or(Error::UnsafePath)?;
    let mut temp = NamedTempFile::new_in(parent)?;
    temp.write_all(bytes)?;
    temp.as_file().sync_all()?;
    if read(path)?.as_deref() != before {
        return Err(Error::Changed);
    }
    let result = if before.is_none() {
        temp.persist_noclobber(path)
    } else {
        temp.persist(path)
    };
    result.map_err(|_| Error::Io)?;
    flush_dir(parent)?;
    Ok(())
}
struct Change {
    file: &'static str,
    initial: Vec<u8>,
    migrated: Vec<u8>,
}
fn plan(dir: &Path, restore: bool) -> Result<Vec<Change>> {
    let mut changes = Vec::new();
    directory(dir, false)?;
    let backup = dir.join(BACKUP);
    if !directory(&backup, true)? && restore {
        return Ok(changes);
    }
    for file in FILES {
        let path = dir.join(file);
        let saved = backup.join(file);
        let source = if restore { &saved } else { &path };
        let Some(initial) = read(source)? else {
            continue;
        };
        let Some(migrated) = address::updated(file, &initial)? else {
            continue;
        };
        if migrated.len() as u64 > LIMIT {
            return Err(Error::TooLarge);
        }
        if restore {
            let current = read(&path)?.ok_or(Error::Changed)?;
            if current == initial {
                continue;
            }
            if current != migrated {
                return Err(Error::Changed);
            }
        } else if read(&saved)?.is_some_and(|old| old != initial) {
            return Err(Error::Changed);
        }
        changes.push(Change {
            file,
            initial,
            migrated,
        });
    }
    Ok(changes)
}
pub fn check(dir: &Path) -> Result<usize> {
    Ok(plan(dir, false)?.len())
}
pub fn migrate(dir: &Path) -> Result<usize> {
    transaction(dir, false, verify_domain)
}
/// One readiness proof per installer run, only if at least one address
/// qualifies. Each root retains its own transaction and original files.
pub fn migrate_profiles<'a>(dirs: impl IntoIterator<Item = &'a Path>) -> Result<usize> {
    startup_batch(dirs, verify_domain)
}

fn startup_batch<'a>(
    dirs: impl IntoIterator<Item = &'a Path>,
    verify: impl Fn() -> Result<String>,
) -> Result<usize> {
    let proof = std::cell::OnceCell::new();
    let mut total = 0;
    let mut failure = None;
    for dir in dirs {
        match transaction(dir, false, || proof.get_or_init(&verify).clone()) {
            Ok(applied) => total += applied,
            Err(e) => {
                failure.get_or_insert(e);
            }
        }
    }
    failure.map_or(Ok(total), Err)
}

pub fn restore(dir: &Path) -> Result<usize> {
    transaction(dir, true, verify_domain)
}

fn lock(dir: &Path) -> Result<File> {
    let path = dir.join(".veynelo-address.lock");
    if let Ok(meta) = path.symlink_metadata()
        && (link(&meta) || !meta.is_file())
    {
        return Err(Error::UnsafePath);
    }
    let file = OpenOptions::new()
        .create(true)
        .truncate(false)
        .read(true)
        .write(true)
        .open(path)?;
    file.try_lock().map_err(|_| Error::Busy)?;
    Ok(file)
}
struct Applied<'a> {
    dir: &'a Path,
    changes: Vec<Change>,
    _lock: File,
}

fn transaction(
    dir: &Path,
    restore: bool,
    verify: impl FnOnce() -> Result<String>,
) -> Result<usize> {
    Ok(apply_locked(dir, restore, verify)?.map_or(0, |a| a.changes.len()))
}

/// Keep the originals of *this* installer run in the helper. The caller never
/// gets the profile path, file contents, credentials or a replayable receipt.
/// Its only decision is whether the verified client passed its launch check.
pub fn install_profiles<'a>(
    dirs: impl IntoIterator<Item = &'a Path>,
    decide: impl FnOnce(bool) -> Result<bool>,
) -> Result<usize> {
    install_batch(dirs, verify_domain, decide)
}

fn install_batch<'a>(
    dirs: impl IntoIterator<Item = &'a Path>,
    verify: impl Fn() -> Result<String>,
    decide: impl FnOnce(bool) -> Result<bool>,
) -> Result<usize> {
    let proof = std::cell::OnceCell::new();
    let mut pending = Vec::new();
    let mut deferred = false;
    for dir in dirs {
        match apply_locked(dir, false, || proof.get_or_init(&verify).clone()) {
            Ok(Some(applied)) => pending.push(applied),
            Ok(None) => (),
            Err(Error::Recovery) => {
                let _ = undo_install(&pending);
                return Err(Error::Recovery);
            }
            Err(_) => deferred = true,
        }
    }
    let decision = decide(deferred);
    if matches!(decision, Ok(true)) {
        return Ok(pending.iter().map(|a| a.changes.len()).sum());
    }
    // The client failed, the pipe closed or the installer didn't confirm.
    undo_install(&pending)?;
    decision.map(|_| 0)
}

fn undo_install(pending: &[Applied<'_>]) -> Result<()> {
    let mut failure = None;
    for applied in pending.iter().rev() {
        for change in applied.changes.iter().rev() {
            let restore = || {
                directory(applied.dir, false)?;
                let path = applied.dir.join(change.file);
                // A first launch may have saved unrelated preferences. Never
                // overwrite those or restore a pre-existing migration.
                if read(&path)?.as_deref() == Some(&change.initial) {
                    return Ok(());
                }
                atomic(&path, Some(&change.migrated), &change.initial)
            };
            if let Err(error) = restore() {
                failure.get_or_insert(error);
            }
        }
    }
    failure.map_or(Ok(()), Err)
}

fn apply_locked(
    dir: &Path,
    restore: bool,
    verify: impl FnOnce() -> Result<String>,
) -> Result<Option<Applied<'_>>> {
    if plan(dir, restore)?.is_empty() {
        return Ok(None);
    }
    if !restore {
        verify()?;
    }
    let guard = lock(dir)?;
    let changes = plan(dir, restore)?;
    if changes.is_empty() {
        return Ok(None);
    }
    let backup = dir.join(BACKUP);
    if !restore {
        if !directory(&backup, true)? {
            #[cfg(unix)]
            {
                use std::os::unix::fs::DirBuilderExt;
                fs::DirBuilder::new().mode(0o700).create(&backup)?;
            }
            #[cfg(not(unix))]
            fs::create_dir(&backup)?;
            flush_dir(dir)?;
        }
        // Durable preimages first. A process killed halfway through may resume
        // with the same preimages on the next launch, or explicitly roll back.
        for change in &changes {
            let path = backup.join(change.file);
            if read(&path)?.is_none() {
                atomic(&path, None, &change.initial)?;
            }
            if read(&path)?.as_deref() != Some(change.initial.as_slice()) {
                return Err(Error::Recovery);
            }
        }
    }
    for (index, change) in changes.iter().enumerate() {
        let (old, new) = if restore {
            (&change.migrated, &change.initial)
        } else {
            (&change.initial, &change.migrated)
        };
        if let Err(error) = atomic(&dir.join(change.file), Some(old), new) {
            let mut failed = false;
            for prior in changes[..=index].iter().rev() {
                let (expected, saved) = if restore {
                    (&prior.initial, &prior.migrated)
                } else {
                    (&prior.migrated, &prior.initial)
                };
                let path = dir.join(prior.file);
                if read(&path).is_ok_and(|a| a.as_ref() == Some(expected))
                    && atomic(&path, Some(expected), saved).is_err()
                {
                    failed = true;
                }
            }
            return Err(if failed { Error::Recovery } else { error });
        }
    }
    Ok(Some(Applied {
        dir,
        changes,
        _lock: guard,
    }))
}

#[cfg(test)]
mod tests;
