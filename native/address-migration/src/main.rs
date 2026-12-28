use std::{
    env,
    io::{Read, Write},
    path::PathBuf,
    process::ExitCode,
    sync::mpsc,
    time::Duration,
};
use veynelo_address::{
    Error, Result, check, install_profiles, migrate, migrate_profiles, restore, verify_domain,
};

/// The installer runs in user context. Only known, existing application roots
/// are eligible. An explicit portable profile takes precedence over all others.
fn startup(installing: bool) -> Result<usize> {
    let mut profiles = Vec::new();
    if let Some(value) = env::var_os("VEYNELO_PROFILE_DIR") {
        profiles.push(PathBuf::from(value));
    } else {
        for (base, folder) in [
            ("LOCALAPPDATA", "VEYNELO17"),
            ("APPDATA", "VEYNELO17"),
            ("APPDATA", "Voxora"),
            ("APPDATA", "VEYNELO"),
            ("APPDATA", "voxora-desktop"),
        ] {
            if let Some(value) = env::var_os(base) {
                profiles.push(PathBuf::from(value).join(folder));
            }
        }
    }
    let roots = profiles
        .iter()
        .filter(|dir| dir.is_absolute() && dir.is_dir())
        .map(PathBuf::as_path);
    if installing {
        install_profiles(roots, wait_for_client)
    } else {
        migrate_profiles(roots)
    }
}

// A private anonymous pipe to LegacySetup. Plain ASCII, no file paths or
// tokens. Bound the wait even if a child inherits a duplicate handle.
fn wait_for_client(deferred: bool) -> Result<bool> {
    let (send, receive) = mpsc::sync_channel(1);
    std::thread::Builder::new().spawn(move || {
        let mut reply = [0];
        if std::io::stdin().read_exact(&mut reply).is_ok() {
            let _ = send.send(reply[0]);
        }
    })?;
    let status = if deferred { "V1 LATER" } else { "V1 READY" };
    let mut response = std::io::stdout().lock();
    writeln!(response, "{status}")?;
    response.flush()?;
    match receive.recv_timeout(Duration::from_secs(30)) {
        Ok(b'C') => Ok(true),
        Ok(b'R') => Ok(false),
        _ => Err(Error::Io),
    }
}

fn run(mode: &str, dir: Option<PathBuf>) -> Result<usize> {
    match (mode, dir) {
        ("--startup", None) => startup(false),
        ("--installer", None) => startup(true),
        ("--verify-domain", None) => {
            println!("HTTPS veynelo.ru · {}", verify_domain()?);
            Ok(0)
        }
        ("--check", Some(dir)) => check(&dir),
        ("--apply", Some(dir)) => migrate(&dir),
        ("--restore", Some(dir)) => restore(&dir),
        _ => Err(veynelo_address::Error::UnsafePath),
    }
}

fn main() -> ExitCode {
    let mut args = env::args_os().skip(1);
    let mode = args.next().unwrap_or_default();
    let path = args.next().map(PathBuf::from);
    if args.next().is_some() || mode.is_empty() {
        eprintln!(
            "veynelo-address --startup | --verify-domain | --check DIR | --apply DIR | --restore DIR"
        );
        return ExitCode::from(2);
    }
    let handshake = mode == "--installer";
    match run(&mode.to_string_lossy(), path) {
        Ok(total) => {
            if !handshake {
                println!("Файлов в операции — {total}");
            }
            ExitCode::SUCCESS
        }
        Err(e) => {
            eprintln!("{e}");
            ExitCode::FAILURE
        }
    }
}
