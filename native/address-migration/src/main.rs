use std::{env, path::PathBuf, process::ExitCode};
use veynelo_address::{Result, check, migrate, migrate_profiles, restore, verify_domain};

/// The installer runs in user context. Only known, existing application roots
/// are eligible. An explicit portable profile takes precedence over all others.
fn startup() -> Result<usize> {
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
    migrate_profiles(
        profiles
            .iter()
            .filter(|dir| dir.is_absolute() && dir.is_dir())
            .map(PathBuf::as_path),
    )
}

fn run(mode: &str, dir: Option<PathBuf>) -> Result<usize> {
    match (mode, dir) {
        ("--startup", None) => startup(),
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
    match run(&mode.to_string_lossy(), path) {
        Ok(total) => {
            println!("Файлов в операции — {total}");
            ExitCode::SUCCESS
        }
        Err(e) => {
            eprintln!("{e}");
            ExitCode::FAILURE
        }
    }
}
