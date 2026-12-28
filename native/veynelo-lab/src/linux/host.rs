use super::{
    Error, Result, SERVER_SHA256, backup,
    cli::Serve,
    emit,
    profile::{self, Profile},
    require,
};
use rustix::process::{Pid, Signal, kill_process};
use seccompiler::{
    BpfProgram, SeccompAction, SeccompCmpArgLen, SeccompCmpOp, SeccompCondition, SeccompFilter,
    SeccompRule, TargetArch,
};
use serde_json::json;
use std::{
    fs::{self, File},
    io,
    os::unix::{
        fs::{MetadataExt, OpenOptionsExt},
        io::AsRawFd,
    },
    path::{Path, PathBuf},
    process::Stdio,
    time::Duration,
};
use tokio::{
    process::{Child, Command},
    time::timeout,
};

pub(super) struct Host {
    server: File,
    public: PathBuf,
    profile: Profile,
    turn: Option<(u16, String)>,
}

fn check_public(dir: &Path) -> Result<()> {
    for entry in fs::read_dir(dir)? {
        let entry = entry?;
        let info = entry.metadata()?;
        require(entry.file_name() != ".veynelo-lab", "profile_in_public")?;
        if info.is_dir() {
            check_public(&entry.path())?;
        } else {
            require(info.is_file() && info.nlink() == 1, "unsafe_public_entry")?;
        }
    }
    Ok(())
}

fn binary(path: &Path) -> Result<File> {
    checked_binary(path, SERVER_SHA256)
}

pub(super) fn checked_binary(path: &Path, expected: &str) -> Result<File> {
    let mut file = File::options()
        .read(true)
        .custom_flags(libc::O_NOFOLLOW | libc::O_NONBLOCK)
        .open(path)?;
    let meta = file.metadata()?;
    require(
        meta.is_file() && meta.mode() & 0o6022 == 0 && meta.mode() & 0o111 != 0,
        "unsafe_binary",
    )?;
    require(
        backup::hash(&mut file, None)? == expected,
        "binary_mismatch",
    )?;
    Ok(file)
}

/// The verified server needs to listen, accept TCP and write to accepted
/// connections. No outbound connect, UDP (including DNS), raw sockets or
/// io_uring in the child. TURN credentials are issued locally for the browser.
fn network_policy() -> Result<BpfProgram> {
    let error = |_| Error("network_policy");
    let mut sockets = Vec::new();
    for kind in [libc::SOCK_DGRAM, libc::SOCK_RAW] {
        let condition = SeccompCondition::new(
            1,
            SeccompCmpArgLen::Dword,
            SeccompCmpOp::MaskedEq(0xf),
            kind as u64,
        )
        .map_err(error)?;
        sockets.push(SeccompRule::new(vec![condition]).map_err(error)?);
    }
    let rules = [
        (libc::SYS_connect, vec![]),
        (libc::SYS_socket, sockets),
        (libc::SYS_io_uring_setup, vec![]),
    ]
    .into_iter()
    .collect();
    SeccompFilter::new(
        rules,
        SeccompAction::Allow,
        SeccompAction::Errno(libc::EACCES as u32),
        TargetArch::x86_64,
    )
    .map_err(error)?
    .try_into()
    .map_err(error)
}

impl Host {
    pub fn open(config: &Serve) -> Result<Self> {
        let server = binary(&config.server)?;
        let public = profile::slot(&config.public)?;
        require(public.join("index.html").is_file(), "missing_client")?;
        check_public(&public)?;
        let root = profile::slot(&config.profile)?;
        profile::separate(&root, &public)?;
        let turn = config
            .turn_port
            .map(|port| {
                let secret =
                    std::env::var("TURN_SECRET").map_err(|_| Error("turn_secret_required"))?;
                require(
                    (32..=256).contains(&secret.len())
                        && secret.bytes().all(|c| c.is_ascii_graphic()),
                    "invalid_turn_secret",
                )?;
                Ok::<_, Error>((port, secret))
            })
            .transpose()?;
        let profile = Profile::open(root, true)?;
        Ok(Self {
            server,
            public,
            profile,
            turn,
        })
    }

    pub(super) fn set_relay(&mut self, port: u16, secret: String) {
        self.turn = Some((port, secret));
    }

    pub fn spawn(&self, port: u16) -> Result<Child> {
        let root = &self.profile.root;
        backup::inspect(root)?;
        // Execute the very same open inode that was hashed, never re-resolve
        // the user-supplied executable path between validation and execve.
        let mut cmd = Command::new(format!("/proc/self/fd/{}", self.server.as_raw_fd()));
        cmd.env_clear()
            .current_dir(root.join("home"))
            .env("HOME", root.join("home"))
            .env("TMPDIR", root.join("tmp"))
            .env("HOST", "127.0.0.1")
            .env("PORT", port.to_string())
            .env("PUBLIC_DIR", &self.public)
            .env("DATA_DIR", root.join("data"))
            .env("VEYNELO_UPDATES_DIR", root.join("updates"))
            .env("BUILTIN_STUN", "0")
            .env("BUILTIN_TURN", "0")
            .stdin(Stdio::null())
            .stdout(Stdio::null())
            .stderr(Stdio::null())
            .process_group(0)
            .kill_on_drop(true);
        if let Some((turn_port, secret)) = &self.turn {
            cmd.env(
                "TURN_URLS",
                format!("turn:127.0.0.1:{turn_port}?transport=tcp"),
            )
            .env("TURN_SECRET", secret);
        }
        let policy = network_policy()?;
        let parent = std::process::id() as libc::pid_t;
        let lock = self.profile.lock.as_raw_fd();
        // SAFETY: this hook only invokes syscalls on values prepared before
        // fork. seccompiler 0.5.0 apply_filter uses prctl + seccomp, no allocator.
        // The inherited lock covers a SIGKILL of the supervisor while the child
        // is still processing its parent-death SIGTERM.
        unsafe {
            cmd.pre_exec(move || {
                if libc::prctl(libc::PR_SET_PDEATHSIG, libc::SIGTERM, 0, 0, 0) != 0
                    || libc::fcntl(lock, libc::F_SETFD, 0) < 0
                {
                    return Err(io::Error::last_os_error());
                }
                if libc::getppid() != parent || seccompiler::apply_filter(&policy).is_err() {
                    return Err(io::Error::from_raw_os_error(libc::EPERM));
                }
                Ok(())
            });
        }
        cmd.spawn().map_err(|_| Error("child_spawn"))
    }
}

pub(super) async fn stop(child: &mut Child) -> Result<()> {
    if let Some(pid) = child.id().and_then(|n| Pid::from_raw(n as i32)) {
        // The child is ours and hasn't been reaped. ESRCH is possible if it
        // completed just before the signal; always wait before releasing locks.
        let _ = kill_process(pid, Signal::TERM);
    }
    match timeout(Duration::from_secs(6), child.wait()).await {
        Ok(result) => {
            let status = result?;
            emit(
                "stopped",
                json!({"clean":status.success(),"code":status.code()}),
            );
            require(status.success(), "child_exit")
        }
        Err(_) => {
            child.kill().await?;
            emit("stopped", json!({"clean":false,"forced":true}));
            Err(Error("shutdown_timeout"))
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::os::unix::fs::PermissionsExt;

    #[test]
    fn rejects_an_unverified_executable() {
        let t = tempfile::tempdir().unwrap();
        let path = t.path().join("untrusted");
        fs::write(&path, b"sample").unwrap();
        fs::set_permissions(&path, fs::Permissions::from_mode(0o700)).unwrap();
        assert!(matches!(binary(&path), Err(Error("binary_mismatch"))));
    }

    #[test]
    fn child_policy_denies_outgoing_even_on_loopback() {
        use std::net::{TcpListener, TcpStream, UdpSocket};
        let listener = TcpListener::bind(("127.0.0.1", 0)).unwrap();
        let addr = listener.local_addr().unwrap();
        // Seccomp affects this disposable thread only. No external endpoint.
        std::thread::spawn(move || {
            seccompiler::apply_filter(&network_policy().unwrap()).unwrap();
            assert_eq!(
                TcpStream::connect(addr).unwrap_err().kind(),
                io::ErrorKind::PermissionDenied
            );
            assert_eq!(
                UdpSocket::bind(("127.0.0.1", 0)).unwrap_err().kind(),
                io::ErrorKind::PermissionDenied
            );
        })
        .join()
        .unwrap();
    }

    #[test]
    fn policy_compiles_and_hash_matches_release_metadata() {
        assert!(!network_policy().unwrap().is_empty());
        assert!(
            include_str!("../../../../original/binaries.sha256")
                .lines()
                .any(|line| line == format!("{SERVER_SHA256}  Linux/veynelo-server"))
        );
    }
}
