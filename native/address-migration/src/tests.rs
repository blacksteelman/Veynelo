use super::*;
use serde_json::{Value, json};
use tempfile::tempdir;
fn good() -> Result<String> {
    Ok("17.0.41".to_owned())
}

#[test]
fn shared_endpoint_contract() {
    let cases: Vec<(String, Option<String>)> =
        serde_json::from_str(include_str!("../../../qa/address-cases.json")).unwrap();
    for (input, want) in cases {
        let got = migrate_endpoint(&input);
        assert_eq!(got, want, "input {input}");
        if let Some(output) = got {
            assert_eq!(migrate_endpoint(&output), None);
        }
    }
}
#[test]
fn domain_proof_must_match() {
    for bad in [
        json!({}),
        json!({"ready":true,"version":"17.0.41","preferredOrigin":"https://example.org"}),
        json!({"ready":true,"version":"16.0.0","preferredOrigin":OFFICIAL}),
        json!({"ready":false,"version":"17.0.41","preferredOrigin":OFFICIAL}),
        json!({"ready":true,"version":"17.x.y","preferredOrigin":OFFICIAL}),
    ] {
        assert_eq!(
            verify::ready(&serde_json::to_vec(&bad).unwrap()),
            Err(Error::Incompatible)
        );
    }
    assert_eq!(
        verify::ready(
            br#"{"ready":true,"preferredOrigin":"https://veynelo.ru","version":"17.0.41"}"#
        ),
        good()
    );
}
#[test]
fn upgrades_mixed_profiles_then_restores_exact_bytes() {
    let root = tempdir().unwrap();
    let dir = root.path();
    let entries = [
        (
            "connection.json",
            r#"{"serverUrl":"https://5.16.20.122","settings":{"url":"https://5.16.20.122"},"user":"Иван","count":18446744073709551619}"#,
        ),
        (
            "server-connection.json",
            r#"{"url":"5.16.20.122","auth":{"session":"unchanged"}}"#,
        ),
        (
            "servers.json",
            r#"{"servers":["https://other.example",{"url":"https://5.16.20.122","name":"Друзья"}],"serverFallbacks":["5.16.20.122","http://127.0.0.1:18788"]}"#,
        ),
        (
            "desktop-preferences.json",
            r#"{"serverUrl":"https://5.16.20.122","serverChosen":true,"closeToTray":false,"startAtLogin":true}"#,
        ),
        (
            "desktop-settings.json",
            r#"{"updateUrl":"https://5.16.20.122/updates/latest.json","wsUrl":"ws://5.16.20.122/socket","name":"5.16.20.122"}"#,
        ),
    ];
    for (name, data) in entries {
        fs::write(dir.join(name), data).unwrap();
    }
    fs::write(dir.join("window.json"), "5.16.20.122").unwrap();
    let old = dir.join("connection.json");
    assert_eq!(check(dir), Ok(5));
    assert_eq!(transaction(dir, false, good), Ok(5));
    assert_eq!(
        transaction(dir, false, || panic!("no network for migrated profiles")),
        Ok(0)
    );
    assert_eq!(fs::read_to_string(dir.join("window.json")).unwrap(), LEGACY);
    let v: Value = serde_json::from_slice(&fs::read(&old).unwrap()).unwrap();
    assert_eq!(v["serverUrl"], OFFICIAL);
    assert_eq!(v["settings"]["url"], "https://5.16.20.122");
    assert_eq!(v["count"].to_string(), "18446744073709551619");
    for (name, data) in entries {
        let original: Value = serde_json::from_str(data).unwrap();
        let migrated: Value = serde_json::from_slice(&fs::read(dir.join(name)).unwrap()).unwrap();
        for key in [
            "auth",
            "settings",
            "user",
            "name",
            "closeToTray",
            "startAtLogin",
            "serverChosen",
        ] {
            assert_eq!(migrated[key], original[key]);
        }
        if name == "servers.json" {
            assert_eq!(migrated["servers"][0], "https://other.example");
            assert_eq!(migrated["servers"][1]["name"], "Друзья");
            assert_eq!(migrated["servers"][1]["url"], OFFICIAL);
        }
    }
    assert_eq!(restore(dir), Ok(5));
    assert_eq!(restore(dir), Ok(0));
    for (name, data) in entries {
        assert_eq!(fs::read_to_string(dir.join(name)).unwrap(), data);
    }
}
#[test]
fn failed_verification_cannot_touch_profile() {
    let root = tempdir().unwrap();
    let dir = root.path();
    let text = r#"{"serverUrl":"5.16.20.122"}"#;
    let current = dir.join("connection.json");
    fs::write(&current, text).unwrap();
    assert_eq!(
        transaction(dir, false, || Err(Error::Unverified)),
        Err(Error::Unverified)
    );
    assert_eq!(fs::read_to_string(current).unwrap(), text);
    assert_eq!(fs::read_dir(dir).unwrap().count(), 1);
}
#[test]
fn ipv4_literal_in_name_does_not_redirect_an_independent_server() {
    let root = tempdir().unwrap();
    let data = br#"{"name":"5.16.20.122","url":"https://other.example"}"#;
    fs::write(root.path().join("connection.json"), data).unwrap();
    assert_eq!(
        transaction(root.path(), false, || panic!("unexpected HTTPS")),
        Ok(0)
    );
}
#[test]
fn concurrent_save_or_restore_cannot_overwrite_edits() {
    let root = tempdir().unwrap();
    let dir = root.path();
    let path = dir.join("connection.json");
    fs::write(&path, r#"{"url":"5.16.20.122"}"#).unwrap();
    let held = lock(dir).unwrap();
    assert_eq!(transaction(dir, false, good), Err(Error::Busy));
    drop(held);
    assert_eq!(transaction(dir, false, good), Ok(1));
    fs::write(&path, r#"{"url":"https://other.example"}"#).unwrap();
    assert_eq!(restore(dir), Err(Error::Changed));
    assert_eq!(
        fs::read_to_string(path).unwrap(),
        r#"{"url":"https://other.example"}"#
    );
}
#[test]
fn no_partial_migration_of_damaged_profiles() {
    let root = tempdir().unwrap();
    let dir = root.path();
    fs::write(dir.join("servers.json"), r#"["https://5.16.20.122"]"#).unwrap();
    fs::write(dir.join("connection.json"), r#"{"url":"5.16.20.122""#).unwrap();
    assert_eq!(transaction(dir, false, good), Err(Error::Malformed));
    assert!(!dir.join(BACKUP).exists());
}
#[test]
#[cfg(unix)]
fn skip_links() {
    let root = tempdir().unwrap();
    let dir = root.path();
    fs::write(dir.join("user.json"), r#"{"url":"5.16.20.122"}"#).unwrap();
    std::os::unix::fs::symlink(dir.join("user.json"), dir.join("connection.json")).unwrap();
    assert_eq!(check(dir), Err(Error::UnsafePath));
}
#[test]
fn continue_after_interrupted_write() {
    let root = tempdir().unwrap();
    let dir = root.path();
    let data = br#"{"serverUrl":"https://5.16.20.122"}"#;
    fs::create_dir(dir.join(BACKUP)).unwrap();
    for file in ["connection.json", "server-connection.json"] {
        fs::write(dir.join(file), data).unwrap();
        fs::write(dir.join(BACKUP).join(file), data).unwrap();
    }
    fs::write(
        dir.join("connection.json"),
        address::updated("connection.json", data).unwrap().unwrap(),
    )
    .unwrap();
    assert_eq!(transaction(dir, false, good), Ok(1));
    assert_eq!(restore(dir), Ok(2));
}

#[test]
fn carry_forward_read_positions_and_custom_server_names() {
    let previous=br#"{"serverSeen":{"https://5.16.20.122":140,"https://veynelo.ru":122,"https://other.example":37},"servers":[{"url":"5.16.20.122","name":"Local group"}]}"#;
    let next = address::updated("desktop-preferences.json", previous)
        .unwrap()
        .unwrap();
    let config: Value = serde_json::from_slice(&next).unwrap();
    assert_eq!(
        config["serverSeen"],
        json!({"https://veynelo.ru":140,"https://other.example":37})
    );
    assert_eq!(config["servers"][0]["name"], "Local group");
    assert_eq!(
        address::updated("desktop-preferences.json", &next),
        Ok(None)
    );
}

#[test]
fn reject_ambiguous_profiles_or_readiness() {
    let dir = tempdir().unwrap();
    let path = dir.path().join("server-connection.json");
    let duplicate = br#"{"url":"5.16.20.122","audio":[{"key":"one","\u006bey":"two"}]}"#;
    fs::write(&path, duplicate).unwrap();
    assert_eq!(
        transaction(dir.path(), false, || panic!(
            "no HTTP before the plan is valid"
        )),
        Err(Error::Malformed)
    );
    assert_eq!(fs::read(&path).unwrap(), duplicate);
    assert!(!dir.path().join(BACKUP).exists());
    assert_eq!(verify::ready(br#"{"ready":false,"ready":true,"preferredOrigin":"https://veynelo.ru","version":"17.0.41"}"#),Err(Error::Incompatible));
    let ok =
        br#"{"url":"5.16.20.122","a:b":"in \"quotes:\":\\","layout":[{},{"path":"d:\\data:1"}]}"#;
    assert!(address::updated("connection.json", ok).unwrap().is_some());
}

#[test]
fn seen_accepts_root_slash_without_losing_unfamiliar_values() {
    let old=br#"{"serverSeen":{"https://5.16.20.122/":49,"http://5.16.20.122":130,"https://veynelo.ru":50,"5.16.20.122/a":57}}"#;
    let changed = address::updated("desktop-settings.json", old)
        .unwrap()
        .unwrap();
    let seen: Value = serde_json::from_slice(&changed).unwrap();
    assert_eq!(
        seen["serverSeen"],
        json!({"https://veynelo.ru":130,"5.16.20.122/a":57})
    );
    let unknown =
        br#"{"serverSeen":{"https://5.16.20.122":130,"https://veynelo.ru":{"mark":"uncertain"}}}"#;
    assert_eq!(address::updated("desktop-settings.json", unknown), Ok(None));
}

#[test]
fn one_verification_per_startup_with_no_implicit_retries() {
    use std::cell::Cell;
    let a = tempdir().unwrap();
    let b = tempdir().unwrap();
    let both = [a.path(), b.path()];
    for dir in both {
        fs::write(
            dir.join("server-connection.json"),
            br#"{"url":"5.16.20.122"}"#,
        )
        .unwrap();
    }
    let calls = Cell::new(0);
    let probe = |result| {
        calls.set(calls.get() + 1);
        result
    };
    assert_eq!(
        startup_batch(both, || probe(Err(Error::Unverified))),
        Err(Error::Unverified)
    );
    for dir in both {
        assert_eq!(check(dir), Ok(1));
        assert!(!dir.join(BACKUP).exists());
    }
    assert_eq!(calls.get(), 1);
    assert_eq!(startup_batch(both, || probe(good())), Ok(2));
    assert_eq!(calls.get(), 2);
    assert_eq!(startup_batch(both, || panic!("no changes")), Ok(0));
    for dir in both {
        assert_eq!(restore(dir), Ok(1));
    }
}

#[test]
fn failed_client_start_only_undoes_this_installation() {
    let first = tempdir().unwrap();
    let second = tempdir().unwrap();
    let prior = first.path().join("server-connection.json");
    let body = br#"{"url":"http://5.16.20.122", "notes": "keep"}"#;
    fs::write(&prior, body).unwrap();
    transaction(first.path(), false, good).unwrap();
    let already = fs::read(&prior).unwrap();
    let areas = [first.path(), second.path()];
    for dir in areas {
        fs::write(dir.join("connection.json"), body).unwrap();
    }
    let checks = std::cell::Cell::new(0);
    let outcome = install_batch(
        areas,
        || {
            checks.set(checks.get() + 1);
            good()
        },
        |deferred| {
            assert!(!deferred);
            for dir in areas {
                let v: Value =
                    serde_json::from_slice(&fs::read(dir.join("connection.json")).unwrap())
                        .unwrap();
                assert_eq!(v["url"], OFFICIAL);
                assert_eq!(restore(dir), Err(Error::Busy));
            }
            Ok(false)
        },
    );
    assert_eq!(outcome, Ok(0));
    assert_eq!(checks.get(), 1);
    for dir in areas {
        assert_eq!(fs::read(dir.join("connection.json")).unwrap(), body);
    }
    assert_eq!(fs::read(prior).unwrap(), already);
}

#[test]
fn commit_after_first_launch_and_recover_without_a_new_probe() {
    let root = tempdir().unwrap();
    let target = root.path().join("servers.json");
    let body = br#"["https://5.16.20.122", "http://unrelated.test:80"]"#;
    fs::write(&target, body).unwrap();
    let outcome = install_batch([root.path()], good, |deferred| {
        assert!(!deferred);
        Ok(true)
    });
    assert_eq!(outcome, Ok(1));
    let v: Value = serde_json::from_slice(&fs::read(&target).unwrap()).unwrap();
    assert_eq!(v, json!([OFFICIAL, "http://unrelated.test:80"]));
    assert_eq!(
        install_batch(
            [root.path()],
            || panic!("no additional probe"),
            |_| Ok(false)
        ),
        Ok(0)
    );
    assert_eq!(restore(root.path()), Ok(1));
    assert_eq!(fs::read(&target).unwrap(), body);
}

#[test]
fn interrupted_installer_or_no_ack_restores_before_images() {
    let root = tempdir().unwrap();
    let target = root.path().join("servers.json");
    let body = br#"["ws://5.16.20.122/v1/events"]"#;
    fs::write(&target, body).unwrap();
    let outcome = install_batch([root.path()], good, |_| Err(Error::Io));
    assert_eq!(outcome, Err(Error::Io));
    assert_eq!(fs::read(&target).unwrap(), body);
    assert_eq!(check(root.path()), Ok(1));
}

#[test]
fn first_launch_edits_survive_a_failed_installation() {
    let root = tempdir().unwrap();
    let target = root.path().join("desktop-preferences.json");
    let other = root.path().join("default-server.json");
    let old = br#"{"serverUrl":"https://5.16.20.122"}"#;
    let edited = br#"{"serverUrl":"https://veynelo.ru","theme":"olive"}"#;
    fs::write(&target, old).unwrap();
    fs::write(&other, old).unwrap();
    let outcome = install_batch([root.path()], good, |_| {
        fs::write(&target, edited).unwrap();
        Ok(false)
    });
    assert_eq!(outcome, Err(Error::Changed));
    assert_eq!(fs::read(&target).unwrap(), edited);
    assert_eq!(fs::read(&other).unwrap(), old);
    assert_eq!(
        fs::read(root.path().join(BACKUP).join("desktop-preferences.json")).unwrap(),
        old
    );
}

#[test]
fn connectivity_failure_defers_the_switch_but_not_the_install() {
    let root = tempdir().unwrap();
    let target = root.path().join("connection.json");
    let old = br#"{"url":"https://5.16.20.122"}"#;
    fs::write(&target, old).unwrap();
    let outcome = install_batch(
        [root.path()],
        || Err(Error::Unverified),
        |deferred| {
            assert!(deferred);
            assert_eq!(fs::read(&target).unwrap(), old);
            Ok(true)
        },
    );
    assert_eq!(outcome, Ok(0));
    assert!(!root.path().join(BACKUP).exists());
}

#[test]
fn per_server_api_signal_and_update_urls_follow_the_same_rules() {
    let root = tempdir().unwrap();
    let profile = root.path().join("servers.json");
    let fixture = json!([
        {"url":"http://5.16.20.122", "preferredOrigin":"5.16.20.122:443",
         "apiBase":"https://5.16.20.122/api/", "wsUrl":"ws://5.16.20.122/signal",
         "websocketUrl":"wss://5.16.20.122:443/signal",
         "updateBaseUrl":"https://5.16.20.122/updates/v17/",
         "eventsUrl":"http://5.16.20.122/api/events", "sseUrl":"http://5.16.20.122/stream",
         "name":"5.16.20.122", "auth":{"apiBase":"http://5.16.20.122"}},
        {"url":"https://host.example", "apiUrl":"https://host.example/5.16.20.122",
         "websocketUrl":"ws://5.16.20.122:8080","updateUrl":"https://5.16.20.122:8888/updates/"},
    ]);
    let body = serde_json::to_vec(&fixture).unwrap();
    fs::write(&profile, &body).unwrap();
    assert_eq!(transaction(root.path(), false, good), Ok(1));
    let after: Value = serde_json::from_slice(&fs::read(&profile).unwrap()).unwrap();
    let main = &after[0];
    assert_eq!(main["url"], OFFICIAL);
    assert_eq!(main["preferredOrigin"], OFFICIAL);
    assert_eq!(main["apiBase"], "https://veynelo.ru/api/");
    assert_eq!(main["updateBaseUrl"], "https://veynelo.ru/updates/v17/");
    assert_eq!(main["eventsUrl"], "https://veynelo.ru/api/events");
    assert_eq!(main["sseUrl"], "https://veynelo.ru/stream");
    assert_eq!(main["wsUrl"], "wss://veynelo.ru/signal");
    assert_eq!(main["websocketUrl"], main["wsUrl"]);
    assert_eq!(main["name"], LEGACY);
    assert_eq!(main["auth"], fixture[0]["auth"]);
    assert_eq!(after[1], fixture[1]);
    assert_eq!(restore(root.path()), Ok(1));
    assert_eq!(fs::read(&profile).unwrap(), body);
}
