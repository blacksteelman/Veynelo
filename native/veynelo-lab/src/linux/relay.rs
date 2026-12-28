//! Optional same-machine media for clients which cannot use direct UDP.
//! A single pinned coturn executable, private config in memory and no
//! persistent credentials. The default serve/snapshot paths never start it.

use super::{
    Error, Result, emit,
    host::{self, Host},
    require,
    transport::{Backend, local},
};
use rustix::{
    fs::{MemfdFlags, SealFlags, fcntl_add_seals, memfd_create},
    process::{Pid, Signal, kill_process},
};
use serde_json::json;
use std::{
    fs::File,
    io::{self, Read, Seek, Write},
    os::unix::io::AsRawFd,
    path::Path,
    process::Stdio,
    time::Duration,
};
use tokio::{
    net::TcpListener,
    process::{Child, Command},
    sync::oneshot,
    task::JoinHandle,
    time::{sleep, timeout},
};

const TURN_SHA256: &str = include_str!("../../turn.sha256");

struct Local {
    exec: File,
    port: u16,
    secret: String,
}

fn key() -> Result<String> {
    let mut value = [0_u8; 32];
    File::open("/dev/urandom")?.read_exact(&mut value)?;
    Ok(value.iter().map(|b| format!("{b:02x}")).collect())
}

// Pin both addresses and authentication even if coturn cannot read its config.
const LOCAL_ARGS: &[&str] = &[
    "--listening-ip=127.0.0.1",
    "--relay-ip=127.0.0.1",
    "--min-port=53000",
    "--max-port=53799",
    "--realm=veynelo.test",
    "--use-auth-secret",
    "--no-udp",
    "--no-tls",
    "--no-tcp-relay",
    "--no-multicast-peers",
    "--denied-peer-ip=0.0.0.0-255.255.255.255",
    "--denied-peer-ip=::-ffff:ffff:ffff:ffff:ffff:ffff:ffff:ffff",
    "--allowed-peer-ip=127.0.0.1",
    "--allow-loopback-peers",
    "--total-quota=192",
    "--relay-threads=1",
    "--pidfile=/dev/null",
    "--log-file=stdout",
];

fn settings(port: u16, secret: &str) -> Result<File> {
    let fd = memfd_create(
        "veynelo-local-media",
        MemfdFlags::CLOEXEC | MemfdFlags::ALLOW_SEALING,
    )?;
    let mut config = File::from(fd);
    write!(
        config,
        "listening-port={port}\nstatic-auth-secret={secret}\n"
    )?;
    fcntl_add_seals(
        &config,
        SealFlags::WRITE | SealFlags::GROW | SealFlags::SHRINK | SealFlags::SEAL,
    )?;
    config.rewind()?;
    Ok(config)
}

impl Local {
    async fn spawn(&self) -> Result<Child> {
        // The server reads its config several times. Reopening a memfd
        // through procfs gives it a seekable file with no directory entry.
        let mut cmd = Command::new(format!("/proc/self/fd/{}", self.exec.as_raw_fd()));
        cmd.env_clear()
            .current_dir("/")
            .arg("-c")
            .arg("/proc/self/fd/0")
            .args(LOCAL_ARGS)
            .stdin(Stdio::from(settings(self.port, &self.secret)?))
            .stdout(Stdio::null())
            .stderr(Stdio::null())
            .process_group(0)
            .kill_on_drop(true);
        let parent = std::process::id() as libc::pid_t;
        // SAFETY: only async-signal-safe system calls between fork and exec.
        unsafe {
            cmd.pre_exec(move || {
                if libc::prctl(libc::PR_SET_PDEATHSIG, libc::SIGKILL, 0, 0, 0) != 0
                    || libc::prctl(libc::PR_SET_NO_NEW_PRIVS, 1, 0, 0, 0) != 0
                {
                    return Err(io::Error::last_os_error());
                }
                if libc::getppid() != parent {
                    return Err(io::Error::from_raw_os_error(libc::EPERM));
                }
                Ok(())
            });
        }
        let mut child = cmd.spawn().map_err(|_| Error("relay_spawn"))?;
        let pid = child.id().ok_or(Error("missing_relay"))?;
        timeout(Duration::from_secs(6), async {
            loop {
                require(child.try_wait()?.is_none(), "relay_startup_exit")?;
                if Backend::discover(pid, self.port)?.is_some() {
                    return Ok::<(), Error>(());
                }
                sleep(Duration::from_millis(35)).await;
            }
        })
        .await
        .map_err(|_| Error("relay_timeout"))??;
        emit("relay_ready", json!({"pid":pid,"port":self.port}));
        Ok(child)
    }

    async fn supervise(self, mut child: Child, mut stop: oneshot::Receiver<()>) -> Result<()> {
        for attempt in 0..=1 {
            tokio::select! {
                biased;
                _=&mut stop=>return shutdown(&mut child).await,
                status=child.wait()=>{
                    emit("relay_exit",json!({"code":status?.code(),"attempt":attempt}));
                }
            }
            if attempt > 0 {
                break;
            }
            tokio::select! {
                _=&mut stop=>return Ok(()),
                _=sleep(Duration::from_millis(250))=>{},
            }
            // Keep the existing REST credentials and endpoint, allowing the
            // application's ICE restart to restore peer media without re-login.
            child = self.spawn().await?;
        }
        Err(Error("relay_restart_limit"))
    }
}

async fn shutdown(child: &mut Child) -> Result<()> {
    if let Some(pid) = child.id().and_then(|id| Pid::from_raw(id as i32)) {
        let _ = kill_process(pid, Signal::TERM);
    }
    let clean = match timeout(Duration::from_secs(3), child.wait()).await {
        Ok(status) => status?.success(),
        Err(_) => {
            child.kill().await?;
            false
        }
    };
    emit("relay_stopped", json!({"clean":clean}));
    require(clean, "relay_shutdown_failed")
}

pub(super) struct Running {
    stop: oneshot::Sender<()>,
    task: JoinHandle<Result<()>>,
}

impl Running {
    pub(super) async fn stop(self) -> Result<()> {
        let _ = self.stop.send(());
        self.task.await.map_err(|_| Error("relay_task"))?
    }
}

pub(super) async fn start(path: &Path, web_port: u16, host: &mut Host) -> Result<Running> {
    let exec =
        host::checked_binary(path, TURN_SHA256.trim()).map_err(|_| Error("unverified_relay"))?;
    let port = TcpListener::bind(local(0)).await?.local_addr()?.port();
    require(port != web_port, "relay_port_conflict")?;
    let relay = Local {
        exec,
        port,
        secret: key()?,
    };
    let child = relay.spawn().await?;
    host.set_relay(port, relay.secret.clone());
    let (stop, rx) = oneshot::channel();
    let task = tokio::spawn(async move {
        let result = relay.supervise(child, rx).await;
        if let Err(err) = result {
            emit("relay_unavailable", json!({"reason":err.0}));
        }
        result
    });
    Ok(Running { stop, task })
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn private_one_run_secret_and_bound_relay() {
        let secret = key().unwrap();
        assert_eq!(secret.len(), 64);
        assert_ne!(secret, key().unwrap());
        let mut config = settings(19886, &secret).unwrap();
        assert!(config.write_all(b"altered").is_err());
        assert!(config.set_len(0).is_err());
        let mut raw = String::new();
        config.read_to_string(&mut raw).unwrap();
        assert_eq!(raw.matches(&secret).count(), 1);
        assert_eq!(raw.lines().count(), 2);
        assert!(LOCAL_ARGS.iter().all(|s| !s.contains("static-auth-secret")));
        let raw = LOCAL_ARGS
            .iter()
            .map(|s| s.trim_start_matches("--"))
            .collect::<Vec<_>>()
            .join("\n");
        assert!(raw.lines().any(|x| x == "use-auth-secret"));
        assert!(raw.lines().any(|x| x == "no-tcp-relay"));
        for prefix in ["allowed-peer-ip", "listening-ip", "relay-ip"] {
            let addresses = raw
                .lines()
                .filter_map(|s| s.strip_prefix(&format!("{prefix}=")))
                .collect::<Vec<_>>();
            assert_eq!(addresses, ["127.0.0.1"]);
        }
        assert!(raw.contains("denied-peer-ip=0.0.0.0-255.255.255.255"));
        assert!(raw.contains("denied-peer-ip=::-ffff:ffff:ffff:ffff:ffff:ffff:ffff:ffff"));
        assert!(
            raw.lines()
                .all(|x| x != "daemon" && x != "cli" && x != "no-auth")
        );
    }
}
