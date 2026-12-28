mod backup;
mod cli;
mod guard;
mod host;
mod profile;
mod receipts;
mod relay;
mod supervisor;
mod transport;

use rustix::process::{self, Resource, Rlimit};
use serde_json::{Value, json};
use std::{
    io::{self, Write},
    process::ExitCode,
    time::{SystemTime, UNIX_EPOCH},
};

const VERSION: &str = "17.0.41";
const SERVER_SHA256: &str = "7d11225107a8b74d47e85cdaea2a5482abd52b495b1857e9a352b5e3564e6f90";

/// Deliberately carry only static identifiers across the reporting boundary.
/// OS, JSON and HTTP errors may include paths, credentials or whole messages.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
struct Error(&'static str);

impl From<io::Error> for Error {
    fn from(_: io::Error) -> Self {
        Error("io")
    }
}
impl From<rustix::io::Errno> for Error {
    fn from(_: rustix::io::Errno) -> Self {
        Error("os")
    }
}

type Result<T> = std::result::Result<T, Error>;

fn require(condition: bool, reason: &'static str) -> Result<()> {
    condition.then_some(()).ok_or(Error(reason))
}

fn emit(event: &'static str, mut fields: Value) {
    let time = SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .unwrap_or_default();
    fields["event"] = event.into();
    fields["unixMs"] = (time.as_millis() as u64).into();
    // A closed log pipe must not interrupt database shutdown.
    let _ = writeln!(io::stdout().lock(), "{fields}");
}

fn run(command: cli::Command) -> Result<()> {
    let user = process::getuid();
    require(
        !user.is_root() && user == process::geteuid(),
        "unprivileged_user_required",
    )?;
    process::umask(rustix::fs::Mode::from_raw_mode(0o077));
    process::setrlimit(
        Resource::Core,
        Rlimit {
            current: Some(0),
            maximum: Some(0),
        },
    )?;
    match command {
        cli::Command::Serve(options) => tokio::runtime::Builder::new_multi_thread()
            .worker_threads(2)
            .enable_all()
            .build()?
            .block_on(supervisor::serve(options)),
        cli::Command::Snapshot { profile, out } => backup::snapshot(&profile, &out),
        cli::Command::Restore { snapshot, out } => backup::restore(&snapshot, &out),
    }
}

pub(super) fn main() -> ExitCode {
    std::panic::set_hook(Box::new(|_| emit("error", json!({"reason":"panic"}))));
    let args = std::env::args_os().skip(1).collect::<Vec<_>>();
    if args.len() == 1 && args.first().is_some_and(|s| s == "--help" || s == "-h") {
        println!("{}", cli::USAGE);
        return ExitCode::SUCCESS;
    }
    match cli::parse(args.into_iter()).and_then(run) {
        Ok(()) => ExitCode::SUCCESS,
        Err(Error(reason)) => {
            emit("error", json!({"reason":reason}));
            if reason == "usage" {
                eprintln!("{}", cli::USAGE);
                ExitCode::from(2)
            } else {
                ExitCode::FAILURE
            }
        }
    }
}
