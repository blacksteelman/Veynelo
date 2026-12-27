//! Only a fresh lab profile (or one of our restores) can be opened. The marker
//! is also the shared lock inode. It is never replaced during a profile's life.
use super::{Error, Result, require};
use rustix::{
    fs::{CWD, RenameFlags, renameat_with},
    process::geteuid,
};
use std::{
    fs::{DirBuilder, File, Metadata, OpenOptions, Permissions},
    io::{ErrorKind, Read, Write},
    os::unix::fs::{DirBuilderExt, MetadataExt, OpenOptionsExt, PermissionsExt},
    path::{Path, PathBuf},
};
use tempfile::TempDir;

const MARKER: &str = ".veynelo-lab";
const FORMAT: &[u8] = b"VEYNELO lab profile v1 / 17.0.41\n";
const SUBDIRS: [&str; 4] = ["data", "home", "tmp", "updates"];

pub(super) struct Profile {
    pub root: PathBuf,
    pub lock: File,
}

/// Resolve the parent even when the destination doesn't exist. Do not turn a
/// final symlink into an acceptable source or an overwrite target.
pub(super) fn slot(path: &Path) -> Result<PathBuf> {
    let name = path.file_name().ok_or(Error("invalid_directory"))?;
    let parent = path
        .parent()
        .filter(|p| !p.as_os_str().is_empty())
        .unwrap_or(Path::new("."));
    let path = parent.canonicalize()?.join(name);
    match path.symlink_metadata() {
        Ok(m) => require(!m.is_symlink(), "link_rejected")?,
        Err(e) if e.kind() == ErrorKind::NotFound => {}
        Err(e) => return Err(e.into()),
    }
    Ok(path)
}

pub(super) fn separate(a: &Path, b: &Path) -> Result<()> {
    require(
        !a.starts_with(b) && !b.starts_with(a),
        "overlapping_directories",
    )
}

pub(super) fn private(meta: &Metadata) -> Result<()> {
    require(
        meta.uid() == geteuid().as_raw() && meta.mode() & 0o7077 == 0,
        "private_permissions_required",
    )?;
    require(
        meta.is_dir() || (meta.is_file() && meta.nlink() == 1),
        "unsafe_entry",
    )
}

pub(super) fn directory(path: &Path) -> Result<Metadata> {
    let meta = path.symlink_metadata()?;
    require(meta.is_dir(), "not_directory")?;
    private(&meta)?;
    Ok(meta)
}

pub(super) fn read_file(path: &Path) -> Result<File> {
    let file = OpenOptions::new()
        .read(true)
        .custom_flags(libc::O_NOFOLLOW | libc::O_NONBLOCK)
        .open(path)?;
    let meta = file.metadata()?;
    require(meta.is_file(), "not_file")?;
    private(&meta)?;
    Ok(file)
}

pub(super) fn mkdir(path: &Path) -> Result<()> {
    DirBuilder::new().mode(0o700).create(path)?;
    Ok(())
}

pub(super) fn create_file(path: &Path) -> Result<File> {
    Ok(OpenOptions::new()
        .create_new(true)
        .write(true)
        .mode(0o600)
        .open(path)?)
}

pub(super) fn write_file(path: &Path, bytes: &[u8]) -> Result<()> {
    let mut dest = create_file(path)?;
    dest.write_all(bytes)?;
    dest.sync_all()?;
    Ok(())
}

pub(super) fn staging(out: &Path) -> Result<TempDir> {
    require(!out.try_exists()?, "destination_exists")?;
    Ok(tempfile::Builder::new()
        .prefix(".veynelo-staging-")
        .permissions(Permissions::from_mode(0o700))
        .tempdir_in(out.parent().ok_or(Error("invalid_directory"))?)?)
}

/// Build and check beside the destination. RENAME_NOREPLACE also protects an
/// empty directory that appeared after we started writing the snapshot.
pub(super) fn publish(temp: TempDir, out: &Path) -> Result<()> {
    File::open(temp.path())?.sync_all()?;
    renameat_with(CWD, temp.path(), CWD, out, RenameFlags::NOREPLACE)
        .map_err(|_| Error("atomic_publish_failed"))?;
    let _ = temp.keep();
    File::open(out.parent().ok_or(Error("invalid_directory"))?)?.sync_all()?;
    Ok(())
}

pub(super) fn initialize(root: &Path) -> Result<()> {
    for name in SUBDIRS {
        mkdir(&root.join(name))?;
    }
    write_file(&root.join(MARKER), FORMAT)
}

impl Profile {
    pub fn open(root: PathBuf, create: bool) -> Result<Self> {
        if create && !root.try_exists()? {
            let stage = staging(&root)?;
            initialize(stage.path())?;
            publish(stage, &root)?;
        }
        let root_meta = directory(&root)?;
        let lock = read_file(&root.join(MARKER)).map_err(|_| Error("lab_profile_required"))?;
        lock.try_lock().map_err(|_| Error("profile_busy"))?;
        let mut text = Vec::new();
        (&lock)
            .take(FORMAT.len() as u64 + 1)
            .read_to_end(&mut text)?;
        require(text == FORMAT, "lab_profile_required")?;
        for name in SUBDIRS {
            let meta = directory(&root.join(name))?;
            require(root_meta.dev() == meta.dev(), "cross_device")?;
        }
        Ok(Self { root, lock })
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::{fs, os::unix::fs::symlink};

    #[test]
    fn refuses_existing_unmanaged_and_locked_directories() {
        let temp = tempfile::tempdir().unwrap();
        let path = temp.path().join("managed");
        let profile = Profile::open(path.clone(), true).unwrap();
        assert!(matches!(
            Profile::open(path.clone(), true),
            Err(Error("profile_busy"))
        ));
        drop(profile);
        assert!(Profile::open(path.clone(), false).is_ok());
        let other = temp.path().join("other");
        mkdir(&other).unwrap();
        assert!(Profile::open(other.clone(), true).is_err());
        assert!(!other.join(MARKER).exists());
        let alias = temp.path().join("alias");
        symlink(path.clone(), &alias).unwrap();
        assert!(slot(&alias).is_err());
        fs::set_permissions(path.clone(), Permissions::from_mode(0o755)).unwrap();
        assert!(Profile::open(path, false).is_err());
    }

    #[test]
    fn racing_destination_is_kept() {
        let temp = tempfile::tempdir().unwrap();
        let path = temp.path().join("out");
        let stage = staging(&path).unwrap();
        write_file(&stage.path().join("sentinel"), b"copy").unwrap();
        mkdir(&path).unwrap();
        assert!(publish(stage, &path).is_err());
        assert!(!path.join("sentinel").exists());
    }
}
