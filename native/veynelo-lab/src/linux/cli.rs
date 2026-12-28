use super::{Error, Result, require};
use std::{collections::BTreeMap, ffi::OsString, path::PathBuf};

pub(super) const USAGE: &str = "\
veynelo-lab serve --server FILE --public DIR --profile DIR --port 1024..65535
                  [--guarded] [--restarts 0..3] [--turn-port 1024..65535 | --local-turn FILE]
veynelo-lab snapshot --profile DIR --out NEW_DIR
veynelo-lab restore --snapshot DIR --out NEW_DIR

Linux x86_64 · 17.0.41 · 127.0.0.1 only · no root
Use a new private lab profile. Set TURN_SECRET only with --turn-port.\n--local-turn needs --guarded and the pinned local coturn build.";

pub(super) struct Serve {
    pub server: PathBuf,
    pub public: PathBuf,
    pub profile: PathBuf,
    pub port: u16,
    pub guarded: bool,
    pub restarts: u8,
    pub turn_port: Option<u16>,
    pub local_turn: Option<PathBuf>,
}

pub(super) enum Command {
    Serve(Serve),
    Snapshot { profile: PathBuf, out: PathBuf },
    Restore { snapshot: PathBuf, out: PathBuf },
}

const USAGE_ERROR: Error = Error("usage");

fn port(value: OsString) -> Result<u16> {
    value
        .to_str()
        .and_then(|s| s.parse().ok())
        .filter(|n| *n >= 1024)
        .ok_or(USAGE_ERROR)
}

pub(super) fn parse(mut args: impl Iterator<Item = OsString>) -> Result<Command> {
    let mode = args.next().ok_or(USAGE_ERROR)?;
    let mut fields = BTreeMap::new();
    while let Some(flag) = args.next() {
        let name = flag.to_str().ok_or(USAGE_ERROR)?;
        let value = if name == "--guarded" {
            OsString::new()
        } else {
            args.next()
                .filter(|s| !s.is_empty() && !s.as_encoded_bytes().starts_with(b"--"))
                .ok_or(USAGE_ERROR)?
        };
        require(fields.insert(name.to_owned(), value).is_none(), "usage")?;
    }
    let mut path = |flag: &str| fields.remove(flag).map(PathBuf::from).ok_or(USAGE_ERROR);
    let command = match mode.to_str() {
        Some("serve") => {
            let server = path("--server")?;
            let public = path("--public")?;
            let profile = path("--profile")?;
            let port_number = port(fields.remove("--port").ok_or(USAGE_ERROR)?)?;
            let turn_port = fields.remove("--turn-port").map(port).transpose()?;
            let local_turn = fields.remove("--local-turn").map(PathBuf::from);
            let guarded = fields.remove("--guarded").is_some();
            require(turn_port != Some(port_number), "usage")?;
            require(
                local_turn.is_none() || (turn_port.is_none() && guarded),
                "usage",
            )?;
            let restarts = match fields.remove("--restarts") {
                None => 1,
                Some(v) => v
                    .to_str()
                    .and_then(|s| s.parse().ok())
                    .filter(|n| *n <= 3)
                    .ok_or(USAGE_ERROR)?,
            };
            Command::Serve(Serve {
                server,
                public,
                profile,
                port: port_number,
                turn_port,
                restarts,
                guarded,
                local_turn,
            })
        }
        Some("snapshot") => Command::Snapshot {
            profile: path("--profile")?,
            out: path("--out")?,
        },
        Some("restore") => Command::Restore {
            snapshot: path("--snapshot")?,
            out: path("--out")?,
        },
        _ => return Err(USAGE_ERROR),
    };
    require(fields.is_empty(), "usage")?;
    Ok(command)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn strict_options_and_loopback_only() {
        let args = "serve --server bin --public dir --profile new --port 18234";
        let parse_with = |s: &str| parse(s.split_ascii_whitespace().map(OsString::from));
        let Ok(Command::Serve(o)) = parse_with(args) else {
            panic!()
        };
        assert!(!o.guarded && o.turn_port.is_none() && o.restarts == 1);
        for suffix in [
            "--port 0",
            "--host 0.0.0.0",
            "--server elsewhere",
            "--restarts 4",
            "--turn-port 18234",
            "--turn-port 443",
            "--guarded --guarded",
            "--local-turn file",
            "--guarded --turn-port 20779 --local-turn file",
            "--guarded --local-turn one --local-turn two",
            "--profile",
            "--upstream foo",
        ] {
            assert!(parse_with(&format!("{args} {suffix}")).is_err());
        }
        assert!(parse_with(&format!("{args} --guarded --local-turn local/bin")).is_ok());
        assert!(parse_with(&args.replace("18234", "80")).is_err());
        assert!(parse_with("snapshot --profile here --out other --guarded").is_err());
        assert!(parse_with("restore --snapshot here --out other").is_ok());
    }
}
