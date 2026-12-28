#![cfg_attr(windows, windows_subsystem = "windows")]

use std::{env, error::Error, process::ExitCode};
use veynelo_desktop_lab::{DEFAULT_PORT, Local, Pins};

#[cfg(windows)]
mod windows;

fn open() -> Result<(), Box<dyn Error>> {
    let mut args = env::args().skip(1);
    let mut port = None;
    let mut only = false;
    const HELP: &str = "veynelo-desktop-lab [--verify] [--port 18741]";
    while let Some(flag) = args.next() {
        match flag.as_str() {
            "--verify" if !only => only = true,
            "--port" if port.is_none() => port = Some(args.next().ok_or(HELP)?.parse::<u16>()?),
            _ => return Err(HELP.into()),
        }
    }
    let host = Local::new(port.unwrap_or(DEFAULT_PORT)).ok_or(HELP)?;
    host.verify(Pins::compiled())?;
    if only {
        return Ok(());
    }
    #[cfg(windows)]
    return windows::run(host);
    #[cfg(not(windows))]
    Err("WebView2 requires Windows x64. Use --verify to check the loopback bridge.".into())
}

fn main() -> ExitCode {
    match open() {
        Ok(()) => ExitCode::SUCCESS,
        Err(error) => {
            eprintln!("VEYNELO NEXT Lab: {error}");
            #[cfg(windows)]
            if !env::args().any(|s| s == "--verify") {
                windows::show_error(&error.to_string());
            }
            ExitCode::FAILURE
        }
    }
}
