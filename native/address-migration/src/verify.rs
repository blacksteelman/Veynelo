use crate::{Error, OFFICIAL, Result};
use serde_json::Value;
use std::time::Duration;
use ureq::{
    Agent,
    config::Config,
    tls::{RootCerts, TlsConfig, TlsProvider},
};

pub(crate) fn ready(bytes: &[u8]) -> Result<String> {
    let answer: Value = serde_json::from_slice(bytes).map_err(|_| Error::Incompatible)?;
    if !crate::address::preserves_members(bytes, &answer) {
        return Err(Error::Incompatible);
    }
    let version = answer["version"].as_str().ok_or(Error::Incompatible)?;
    let parts = version.split('.').collect::<Vec<_>>();
    let official = answer["preferredOrigin"]
        .as_str()
        .is_some_and(|origin| origin.strip_suffix('/').unwrap_or(origin) == OFFICIAL);
    if answer["ready"] != true
        || !official
        || parts.len() != 3
        || parts[0] != "17"
        || parts
            .iter()
            .any(|s| s.is_empty() || s.len() > 8 || !s.bytes().all(|ch| ch.is_ascii_digit()))
    {
        return Err(Error::Incompatible);
    }
    Ok(version.to_owned())
}

/// The app never contacts the IP, follows redirects or transmits profile data
/// during verification. SChannel validates the chain and hostname on Windows.
pub fn verify_domain() -> Result<String> {
    let agent: Agent = Config::builder()
        .https_only(true)
        .max_redirects(0)
        .timeout_global(Some(Duration::from_secs(7)))
        .tls_config(
            TlsConfig::builder()
                .provider(TlsProvider::NativeTls)
                .root_certs(RootCerts::PlatformVerifier)
                .build(),
        )
        .build()
        .into();
    let mut res = agent
        .get(format!("{OFFICIAL}/api/ready"))
        .header("cache-control", "no-store")
        .call()
        .map_err(|_| Error::Unverified)?;
    if res.status().as_u16() != 200 {
        return Err(Error::Unverified);
    }
    let bytes = res
        .body_mut()
        .with_config()
        .limit(8192)
        .read_to_vec()
        .map_err(|_| Error::Unverified)?;
    ready(&bytes)
}
