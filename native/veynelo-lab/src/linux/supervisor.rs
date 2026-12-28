use super::{
    Error, Result, VERSION,
    cli::Serve,
    emit, guard,
    host::{self, Host},
    relay, require,
    transport::{Backend, local},
};
use serde_json::json;
use std::{process::ExitStatus, time::Duration};
use tokio::{
    net::TcpListener,
    process::Child,
    signal::unix::{Signal, SignalKind, signal},
    time::{sleep, timeout},
};

struct Signals {
    interrupt: Signal,
    terminate: Signal,
    hangup: Signal,
}

impl Signals {
    fn install() -> Result<Self> {
        Ok(Self {
            interrupt: signal(SignalKind::interrupt())?,
            terminate: signal(SignalKind::terminate())?,
            hangup: signal(SignalKind::hangup())?,
        })
    }

    async fn shutdown(&mut self) {
        tokio::select! {
            _ = self.interrupt.recv() => {},
            _ = self.terminate.recv() => {},
            _ = self.hangup.recv() => {},
        }
    }
}

async fn startup(child: &mut Child, port: u16) -> Result<Backend> {
    let pid = child.id().ok_or(Error("missing_child"))?;
    timeout(Duration::from_secs(10), async {
        loop {
            require(child.try_wait()?.is_none(), "child_startup_exit")?;
            if let Some(backend) = Backend::discover(pid, port)? {
                backend.ready(true).await?;
                return Ok(backend);
            }
            sleep(Duration::from_millis(35)).await;
        }
    })
    .await
    .map_err(|_| Error("startup_timeout"))?
}

async fn running(
    signals: &mut Signals,
    child: &mut Child,
    backend: &Backend,
    guard: Option<&guard::Server>,
) -> Result<Option<ExitStatus>> {
    let monitor = async {
        let mut healthy = true;
        loop {
            sleep(Duration::from_secs(10)).await;
            if let Some(guard) = guard {
                guard.check()?;
            }
            let now = backend.ready(false).await.is_ok();
            if healthy != now {
                emit("health", json!({"ready":now}));
                healthy = now;
            }
        }
    };
    tokio::select! {
        biased;
        _ = signals.shutdown() => Ok(None),
        result = child.wait() => Ok(Some(result?)),
        result = monitor => result,
    }
}

pub(super) async fn serve(config: Serve) -> Result<()> {
    let mut signals = Signals::install()?;
    let mut host = Host::open(&config)?;
    let local_turn = match &config.local_turn {
        Some(path) => Some(relay::start(path, config.port, &mut host).await?),
        None => None,
    };
    let outcome = supervise(&config, &host, &mut signals).await;
    if let Some(local_turn) = local_turn {
        local_turn.stop().await?;
    }
    outcome
}

async fn supervise(config: &Serve, host: &Host, signals: &mut Signals) -> Result<()> {
    for generation in 0..=config.restarts {
        let reserved = TcpListener::bind(local(config.port))
            .await
            .map_err(|_| Error("port_in_use"))?;
        let (front, port) = if config.guarded {
            let backend = TcpListener::bind(local(0)).await?;
            (Some(reserved), backend.local_addr()?.port())
        } else {
            drop(reserved);
            (None, config.port)
        };
        let mut child = host.spawn(port)?;
        let ready = tokio::select! {
            _ = signals.shutdown() => return host::stop(&mut child).await,
            result = startup(&mut child, port) => result,
        };
        let backend = match ready {
            Ok(backend) => backend,
            Err(err) => {
                let _ = host::stop(&mut child).await;
                return Err(err);
            }
        };
        let guard =
            front.map(|listener| guard::Server::start(listener, backend.clone(), config.port));
        emit(
            "ready",
            json!({
                "version":VERSION, "protocol":2, "port":config.port, "guarded":config.guarded,
                "generation":generation, "pid":child.id(), "turn":config.turn_port.is_some()||config.local_turn.is_some()
            }),
        );
        let reason = running(signals, &mut child, &backend, guard.as_ref()).await;
        let drained = match guard {
            Some(guard) => guard.drain().await,
            None => true,
        };
        let status = match reason {
            Ok(None) => {
                host::stop(&mut child).await?;
                return require(drained, "guard_drain_timeout");
            }
            Err(err) => {
                let _ = host::stop(&mut child).await;
                return Err(err);
            }
            Ok(Some(status)) => status,
        };
        if status.success() {
            emit("stopped", json!({"clean":true,"code":0}));
            return Ok(());
        }
        emit(
            "crash",
            json!({"generation":generation, "code":status.code()}),
        );
        require(generation < config.restarts, "restart_budget_exhausted")?;
        let delay_ms = 250u64 << generation;
        emit("retry", json!({"delayMs":delay_ms}));
        tokio::select! {
            _ = signals.shutdown() => return Ok(()),
            _ = sleep(Duration::from_millis(delay_ms)) => {},
        }
    }
    Err(Error("restart_budget_exhausted"))
}
