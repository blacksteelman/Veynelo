//! Offline copy of DATA_DIR. Only filesystem entries drive traversal. A manifest
//! from an untrusted source is never interpreted as a list of paths to open.
use super::{
    Error, Result, SERVER_SHA256, VERSION, emit,
    profile::{self, Profile},
    require,
};
use serde::Serialize;
use serde_json::json;
use sha2::{Digest, Sha256};
use std::{
    collections::BTreeMap,
    fs::{self, File},
    io::{Read, Write},
    os::unix::{
        fs::{MetadataExt, OpenOptionsExt},
        io::AsRawFd,
    },
    path::{Path, PathBuf},
};

const MAX_ENTRIES: usize = 100_000;
const MAX_MANIFEST: usize = 32 * 1024 * 1024;
const MAX_DEPTH: usize = 32;
const MANIFEST: &str = "manifest.json";

#[derive(Serialize, PartialEq, Eq)]
struct Fingerprint {
    bytes: u64,
    sha256: String,
}

#[derive(Serialize, PartialEq, Eq)]
struct Inventory {
    format: u8,
    version: &'static str,
    server_sha256: &'static str,
    // None represents an empty or non-empty directory.
    entries: BTreeMap<String, Option<Fingerprint>>,
}

impl Inventory {
    fn bytes(&self) -> Result<Vec<u8>> {
        let bytes = serde_json::to_vec(self).map_err(|_| Error("manifest"))?;
        require(bytes.len() <= MAX_MANIFEST, "manifest_too_large")?;
        Ok(bytes)
    }

    fn report(&self, event: &'static str) {
        let files = self.entries.values().flatten();
        let bytes = files.clone().map(|f| f.bytes).sum::<u64>();
        emit(
            event,
            json!({"files": files.count(), "bytes": bytes, "verified": true}),
        );
    }
}

/// Visit a private tree with a pinned descriptor for every parent. A file must
/// still be the same regular inode when opened, and directories cannot be
/// replaced with links during recursion.
fn walk(
    root: &Path,
    relative: &Path,
    device: u64,
    remaining: &mut usize,
    visit: &mut impl FnMut(&Path, Option<File>) -> Result<()>,
) -> Result<()> {
    require(relative.components().count() <= MAX_DEPTH, "tree_depth")?;
    let dir = File::options()
        .read(true)
        .custom_flags(libc::O_DIRECTORY | libc::O_NOFOLLOW)
        .open(root)?;
    let info = dir.metadata()?;
    profile::private(&info)?;
    require(info.dev() == device, "cross_device")?;
    for entry in fs::read_dir(format!("/proc/self/fd/{}", dir.as_raw_fd()))? {
        *remaining = remaining.checked_sub(1).ok_or(Error("too_many_entries"))?;
        let entry = entry?;
        let path = entry.path();
        let name = relative.join(entry.file_name());
        let meta = path.symlink_metadata()?;
        profile::private(&meta)?;
        require(meta.dev() == device, "cross_device")?;
        if meta.is_dir() {
            visit(&name, None)?;
            walk(&path, &name, device, remaining, visit)?;
        } else {
            let file = profile::read_file(&path)?;
            let opened = file.metadata()?;
            require(
                opened.ino() == meta.ino() && opened.dev() == device,
                "source_changed",
            )?;
            visit(&name, Some(file))?;
        }
    }
    Ok(())
}

pub(super) fn inspect(root: &Path) -> Result<()> {
    let mut remaining = MAX_ENTRIES;
    walk(
        root,
        Path::new(""),
        profile::directory(root)?.dev(),
        &mut remaining,
        &mut |_, _| Ok(()),
    )
}

pub(super) fn hash(input: &mut File, mut output: Option<File>) -> Result<String> {
    let mut digest = Sha256::new();
    let mut buf = [0u8; 64 * 1024];
    loop {
        let n = input.read(&mut buf)?;
        if n == 0 {
            break;
        }
        digest.update(&buf[..n]);
        if let Some(file) = &mut output {
            file.write_all(&buf[..n])?;
        }
    }
    if let Some(file) = output {
        file.sync_all()?;
    }
    use std::fmt::Write as _;
    let mut hex = String::with_capacity(64);
    for byte in digest.finalize() {
        write!(&mut hex, "{byte:02x}").map_err(|_| Error("digest"))?;
    }
    Ok(hex)
}

/// Hash during the copy and independently read back the published bytes.
fn inventory(root: &Path, copy_to: Option<&Path>) -> Result<Inventory> {
    let mut dirs = Vec::new();
    let mut remaining = MAX_ENTRIES;
    let mut entries = BTreeMap::new();
    let mut record = |name: &Path, file: Option<File>| {
        let to = copy_to.map(|p| p.join(name));
        let key = name.to_str().ok_or(Error("non_utf8_path"))?.to_owned();
        let item = if let Some(mut input) = file {
            let initial = input.metadata()?;
            let output = to.as_deref().map(profile::create_file).transpose()?;
            let sha256 = hash(&mut input, output)?;
            let after = input.metadata()?;
            require(
                initial.len() == after.len() && initial.modified()? == after.modified()?,
                "source_changed",
            )?;
            Some(Fingerprint {
                bytes: initial.len(),
                sha256,
            })
        } else {
            if let Some(to) = to {
                profile::mkdir(&to)?;
                dirs.push(to);
            }
            None
        };
        entries.insert(key, item);
        Ok(())
    };
    walk(
        root,
        Path::new(""),
        profile::directory(root)?.dev(),
        &mut remaining,
        &mut record,
    )?;
    if let Some(dest) = copy_to {
        for path in dirs.iter().rev() {
            File::open(path)?.sync_all()?;
        }
        File::open(dest)?.sync_all()?;
    }
    Ok(Inventory {
        format: 1,
        version: VERSION,
        server_sha256: SERVER_SHA256,
        entries,
    })
}

fn read_manifest(root: &Path) -> Result<Vec<u8>> {
    let mut bytes = Vec::new();
    profile::read_file(&root.join(MANIFEST))?
        .take(MAX_MANIFEST as u64 + 1)
        .read_to_end(&mut bytes)?;
    require(bytes.len() <= MAX_MANIFEST, "manifest_too_large")?;
    Ok(bytes)
}

fn paths(source: &Path, out: &Path) -> Result<(PathBuf, PathBuf)> {
    let source = profile::slot(source)?;
    let out = profile::slot(out)?;
    profile::separate(&source, &out)?;
    Ok((source, out))
}

pub(super) fn snapshot(source: &Path, out: &Path) -> Result<()> {
    let (source, out) = paths(source, out)?;
    let profile = Profile::open(source, false)?;
    let stage = profile::staging(&out)?;
    let data = stage.path().join("data");
    profile::mkdir(&data)?;
    let source = profile.root.join("data");
    let listing = inventory(&source, Some(&data))?;
    profile::write_file(&stage.path().join(MANIFEST), &listing.bytes()?)?;
    require(inventory(&source, None)? == listing, "source_changed")?;
    require(
        inventory(&data, None)?.bytes()? == read_manifest(stage.path())?,
        "snapshot_verification",
    )?;
    profile::publish(stage, &out)?;
    listing.report("snapshot");
    Ok(())
}

pub(super) fn restore(source: &Path, out: &Path) -> Result<()> {
    let (source, out) = paths(source, out)?;
    profile::directory(&source)?;
    require(fs::read_dir(&source)?.count() == 2, "snapshot_layout")?;
    let manifest = read_manifest(&source)?;
    let data = source.join("data");
    let listing = inventory(&data, None)?;
    require(listing.bytes()? == manifest, "snapshot_verification")?;
    let stage = profile::staging(&out)?;
    profile::initialize(stage.path())?;
    let restored = stage.path().join("data");
    require(
        inventory(&data, Some(&restored))? == listing,
        "source_changed",
    )?;
    require(
        inventory(&restored, None)? == listing,
        "restore_verification",
    )?;
    profile::publish(stage, &out)?;
    listing.report("restore");
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::os::unix::fs::symlink;

    #[test]
    fn offline_roundtrip_and_corruption() {
        let temp = tempfile::tempdir().unwrap();
        let src = temp.path().join("profile");
        let snap = temp.path().join("snapshot");
        let dst = temp.path().join("restore");
        let managed = Profile::open(src.clone(), true).unwrap();
        let file = "data/history.json";
        profile::write_file(&src.join(file), b"[]").unwrap();
        profile::mkdir(&src.join("data/empty")).unwrap();
        assert_eq!(snapshot(&src, &snap), Err(Error("profile_busy")));
        drop(managed);
        assert!(!snap.exists());
        assert!(snapshot(&src, &src.join("inside")).is_err());
        snapshot(&src, &snap).unwrap();
        assert!(snapshot(&src, &snap).is_err());
        restore(&snap, &dst).unwrap();
        assert!(dst.join("data/empty").is_dir());
        assert_eq!(fs::read(dst.join(file)).unwrap(), b"[]");
        assert!(restore(&snap, &dst).is_err());
        fs::write(snap.join(file), b"{}").unwrap();
        let bad = temp.path().join("damaged");
        assert_eq!(restore(&snap, &bad), Err(Error("snapshot_verification")));
        assert!(!bad.exists());
        assert_eq!(fs::read(src.join(file)).unwrap(), b"[]");
    }

    #[test]
    fn rejects_links_and_injected_paths() {
        let temp = tempfile::tempdir().unwrap();
        let src = temp.path().join("profile");
        let snap = temp.path().join("snapshot");
        let dst = temp.path().join("restore");
        drop(Profile::open(src.clone(), true).unwrap());
        let outside = temp.path().join("outside");
        profile::write_file(&outside, b"safe").unwrap();
        let link = src.join("data/linked");
        fs::hard_link(&outside, &link).unwrap();
        assert!(snapshot(&src, &snap).is_err());
        fs::remove_file(&link).unwrap();
        symlink(&outside, &link).unwrap();
        assert!(snapshot(&src, &snap).is_err());
        fs::remove_file(&link).unwrap();
        snapshot(&src, &snap).unwrap();
        let link = snap.join("data/linked");
        symlink(&outside, &link).unwrap();
        assert!(restore(&snap, &dst).is_err());
        fs::remove_file(&link).unwrap();
        fs::write(snap.join(MANIFEST), br#"{"../outside":"unsafe"}"#).unwrap();
        assert!(restore(&snap, &dst).is_err());
        assert!(!dst.exists());
        assert_eq!(fs::read(outside).unwrap(), b"safe");
    }
}
