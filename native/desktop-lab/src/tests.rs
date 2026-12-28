use super::*;
use std::io::{BufRead, BufReader, Write};
use std::net::TcpListener;
use std::thread;

#[test]
fn lab_only_allows_own_numeric_ipv4_port_and_documents() {
    let host = Local::new(18741).unwrap();
    assert!(Local::new(0).is_none());
    assert!(Local::new(1023).is_none());
    assert!(Local::new(u16::MAX).is_some());
    for tail in [
        "/",
        "/index.html",
        "/room/my-_Room1",
        "/room/42?invite=xyz#test",
        "/?forceRelay=1",
    ] {
        assert!(host.accepts(&format!("{}{tail}", host.origin())));
    }
    for bad in [
        "http://127.0.0.1:187410/",
        "http://127.0.0.1:1874/",
        "http://localhost:18741/",
        "http://127.0.0.1:18741@invalid.local/",
        "file:///",
        "http://127.0.0.1:18741.invalid/",
        "https://127.0.0.1:18741/",
        "data:text/html,",
        "about:blank",
    ] {
        assert!(!host.accepts(bad));
    }
    for tail in [
        "/room/",
        "/room/..",
        "/room/%2F",
        "/room/foo/bar",
        "/api/ready",
        "/room/abc\\def",
        "/icon.ico",
        "/index.html/",
        "//",
        "/ \r",
    ] {
        assert!(!host.accepts(&format!("{}{tail}", host.origin())));
    }
}
#[test]
fn ipc_has_no_freeform_strings_paths_or_executable_commands() {
    let host = Local::new(DEFAULT_PORT).unwrap();
    let url = format!("{}/room/lab", host.origin());
    let msg =
        r#"{"joined":true,"muted":true,"deafened":false,"ptt":true,"participants":2,"unread":1}"#;
    let room = host.message(&url, msg).unwrap();
    assert_eq!(room.participants, 2);
    assert!(room.tooltip().contains("PTT"));
    assert!(host.message("https://example.invalid/", msg).is_none());
    assert!(host.message(&url, &msg.replace("2,", "10001,")).is_none());
    assert!(host.message(&url, &msg.replace("2,", "-2,")).is_none());
    assert!(
        host.message(&url, &msg.replace("2,", r#""Alice","#))
            .is_none()
    );
    assert!(
        host.message(&url, &msg.replace("2,", "2,\"cmd\":\"leave\","))
            .is_none()
    );
    assert!(
        host.message(&url, &msg.replace("2,", "2,\"joined\":true,"))
            .is_none()
    );
    assert!(host.message(&url, &" ".repeat(193)).is_none());
    assert_eq!(
        host.message(&url, &msg.replacen("true", "false", 1)),
        Some(Room::default())
    );
}
#[test]
fn holds_and_muted_playback_block_tray_unmute() {
    for action in [
        Action::Mute,
        Action::Deafen,
        Action::Chat,
        Action::Leave,
        Action::Wake,
    ] {
        assert!(action.code(Room::default()).is_none());
    }
    let active = Room {
        joined: true,
        ..Room::default()
    };
    for ptt in [true, false] {
        for deafened in [true, false] {
            let r = Room {
                ptt,
                deafened,
                ..active
            };
            assert_eq!(Action::Mute.code(r).is_some(), !ptt && !deafened);
            assert!(Action::Deafen.code(r).is_some());
        }
    }
}
#[test]
fn bridge_scoped_to_this_port() {
    let js = Local::new(19999).unwrap().bridge();
    assert!(js.contains("http://127.0.0.1:19999"));
    assert!(!js.contains("@@ORIGIN@@"));
    assert!(!js.contains("localStorage"));
    assert!(!js.contains("setInterval"));
}
fn monitor(x: i32, y: i32, width: u32, height: u32) -> Bounds {
    Bounds {
        left: x,
        top: y,
        width,
        height,
    }
}
#[test]
fn restore_negative_monitors_and_higher_scale() {
    let primary = monitor(0, 0, 1920, 1040);
    let secondary = monitor(-2560, -100, 2560, 1400);
    let saved = Placement {
        rect: monitor(-2200, -10, 1200, 768),
        dpi: 96,
        maximized: true,
    };
    let placed = restore(Some(saved), &[(primary, 96), (secondary, 144)]).unwrap();
    assert_eq!(placed.rect, monitor(-2200, -10, 1800, 1152));
    assert!(placed.maximized);
    assert_eq!(placed.dpi, 144);
}
#[test]
fn unplug_and_small_work_area() {
    let saved = Placement {
        rect: monitor(4000, 100, 1600, 900),
        dpi: 96,
        maximized: false,
    };
    let screen = monitor(-300, 100, 1280, 700);
    let restore1 = restore(Some(saved), &[(screen, 96)]).unwrap();
    assert_eq!(restore1.rect, monitor(-272, 128, 1224, 644));
    let tiny = monitor(0, 0, 640, 360);
    assert_eq!(restore(Some(saved), &[(tiny, 192)]).unwrap().rect, tiny);
    assert!(restore(Some(saved), &[]).is_none());
}
#[test]
fn invalid_dimensions_never_overflow_or_save_unreachable_positions() {
    let invalid = Placement {
        rect: monitor(i32::MAX, i32::MIN, u32::MAX, 1),
        dpi: 0,
        maximized: true,
    };
    let screen = monitor(-1300, -1280, 3440, 1440);
    let area = [(invalid.rect, 96), (screen, 120)];
    assert_eq!(restore(Some(invalid), &area), restore(None, &area));
    for x in [-260000, -8000, -1500, 10, 2139, 260000] {
        for dpi in [48, 96, 144, 384, 960] {
            let old = Placement {
                rect: monitor(x, 100, 32768, 180),
                dpi,
                maximized: false,
            };
            let r = restore(Some(old), &area).unwrap().rect;
            assert_eq!(r.overlap(&screen), u64::from(r.width) * u64::from(r.height));
        }
    }
}

const READY: &str = r#"{"ready":true,"version":"17.0.41"}"#;
const HEALTH: &str = r#"{"ok":true,"clientProtocol":2,"builtinTurn":false,"builtinStun":false}"#;
fn fixture(responses: &[(&'static str, &'static str, u16)]) -> Result<(), Failure> {
    let listener = TcpListener::bind(("127.0.0.1", 0)).unwrap();
    let port = listener.local_addr().unwrap().port();
    let data = responses.to_vec();
    let server = thread::spawn(move || {
        for (path, body, status) in data {
            let (mut socket, addr) = listener.accept().unwrap();
            assert!(addr.ip().is_loopback());
            let mut input = BufReader::new(&socket);
            let mut request = String::new();
            input.read_line(&mut request).unwrap();
            assert_eq!(request, format!("GET {path} HTTP/1.1\r\n"));
            let mut host = false;
            for header in input.lines() {
                let header = header.unwrap();
                if header.is_empty() {
                    break;
                }
                if header.eq_ignore_ascii_case(&format!("Host: 127.0.0.1:{port}")) {
                    host = true;
                }
                assert!(!header.to_lowercase().starts_with("authorization:"));
            }
            assert!(host);
            let redirect = if status == 302 {
                "Location: /other\r\n"
            } else {
                ""
            };
            write!(socket,"HTTP/1.1 {status} Test\r\n{redirect}Connection: close\r\nContent-Length: {}\r\n\r\n{body}",body.len()).unwrap();
        }
    });
    let result = Local::new(port).unwrap().verify(Pins {
        document: &digest(b"document"),
        worker: &digest(b"worker"),
    });
    server.join().unwrap();
    result
}
#[test]
fn both_pins_and_two_live_checks_must_match() {
    let mut records = [
        ("/api/ready", READY, 200),
        ("/api/health", HEALTH, 200),
        ("/", "document", 200),
        ("/sw.js", "worker", 200),
    ];
    assert!(fixture(&records).is_ok());
    records[3].1 = "stale";
    assert_eq!(fixture(&records), Err(Failure::Assets));
    records[2].1 = "other";
    assert_eq!(fixture(&records[..3]), Err(Failure::Assets));
}
#[test]
fn health_incompatible_or_redirect_or_missing_refused() {
    assert_eq!(
        fixture(&[("/api/ready", READY, 200), ("/api/health", "{}", 200)]),
        Err(Failure::Protocol)
    );
    for (reply, status, error) in [
        ("{}", 200, Failure::Protocol),
        ("", 200, Failure::Response),
        ("", 302, Failure::Unavailable),
        ("", 404, Failure::Unavailable),
    ] {
        assert_eq!(fixture(&[("/api/ready", reply, status)]), Err(error));
    }
}
#[test]
fn debug_build_with_missing_identity_refuses_to_connect() {
    assert_eq!(
        Local::new(18741).unwrap().verify(Pins {
            document: "",
            worker: ""
        }),
        Err(Failure::NoPins)
    );
}
