//! Process-local receipts. No body, credential, operation string or upstream
//! response is kept in the registry. The original service still authorizes and
//! executes every new write. A duplicate is only a past delivery receipt.
use axum::http::{HeaderMap, StatusCode};
use serde::{Deserialize, Serialize};
use sha2::{Digest, Sha256};
use std::{
    collections::{HashMap, VecDeque},
    sync::{Arc, Mutex, MutexGuard},
    time::{Duration, Instant},
};
use tokio::sync::watch;

const TTL: Duration = Duration::from_secs(300);
const CAPACITY: usize = 4096;
type Hash = [u8; 32];
pub(super) type Outcome = Result<(), StatusCode>;

pub(super) struct Operation {
    key: Hash,
    payload: Hash,
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct Credentials {
    member_key: Option<String>,
    peer_id: Option<String>,
    token: Option<String>,
}

fn uuid_v4(raw: &[u8]) -> Option<[u8; 36]> {
    let mut id: [u8; 36] = raw.try_into().ok()?;
    id.make_ascii_lowercase();
    let well_formed = id.iter().enumerate().all(|(i, &c)| match i {
        8 | 13 | 18 | 23 => c == b'-',
        14 => c == b'4',
        19 => matches!(c, b'8' | b'9' | b'a' | b'b'),
        _ => c.is_ascii_hexdigit(),
    });
    well_formed.then_some(id)
}

pub(super) fn send_route(path: &str) -> bool {
    if path == "/api/chat/send" {
        return true;
    }
    let mut parts = path.split('/');
    matches!(
        (parts.next(), parts.next(), parts.next()),
        (Some(""), Some("api"), Some("channels" | "dm" | "group"))
    ) && parts.next().is_some_and(|id| {
        !id.is_empty()
            && id
                .bytes()
                .all(|c| c.is_ascii_alphanumeric() || matches!(c, b'_' | b'-'))
    }) && parts.next() == Some("send")
        && parts.next().is_none()
}

impl Operation {
    pub fn parse(
        route: &str,
        headers: &HeaderMap,
        id: &[u8],
        body: &[u8],
    ) -> Result<Self, StatusCode> {
        let id = uuid_v4(id).ok_or(StatusCode::BAD_REQUEST)?;
        let auth: Credentials =
            serde_json::from_slice(body).map_err(|_| StatusCode::BAD_REQUEST)?;
        let mut digest = Sha256::new();
        // Length-prefixed fields keep boundaries unambiguous even in the
        // presence of delimiters in an identifier or a header.
        let mut field = |value: &[u8]| {
            digest.update((value.len() as u64).to_be_bytes());
            digest.update(value);
        };
        field(b"veynelo-lab/op/1");
        field(route.as_bytes());
        field(&id);
        let credential =
            |s: Option<String>| s.filter(|s| !s.is_empty()).ok_or(StatusCode::UNAUTHORIZED);
        if route.split('?').next() == Some("/api/chat/send") {
            field(credential(auth.peer_id)?.as_bytes());
            field(credential(auth.token)?.as_bytes());
        } else {
            field(credential(auth.member_key)?.as_bytes());
        }
        for name in ["authorization", "cookie", "x-voxora-key"] {
            let values = headers.get_all(name);
            field(&(values.iter().count() as u64).to_be_bytes());
            for value in values {
                field(value.as_bytes());
            }
        }
        Ok(Self {
            key: digest.finalize().into(),
            payload: Sha256::digest(body).into(),
        })
    }
}

#[derive(Deserialize)]
struct SendResult {
    ok: Option<bool>,
    message: Option<Message>,
}
#[derive(Deserialize)]
struct Message {
    id: Option<String>,
}

pub(super) fn acknowledged(status: StatusCode, bytes: &[u8]) -> bool {
    status.is_success()
        && serde_json::from_slice::<SendResult>(bytes).is_ok_and(|ack| {
            ack.ok.unwrap_or_else(|| {
                ack.message
                    .and_then(|m| m.id)
                    .is_some_and(|s| !s.is_empty())
            })
        })
}

#[derive(Default, Clone, Copy, Serialize)]
pub(super) struct Counts {
    started: u64,
    confirmed: u64,
    failed: u64,
    concurrent: u64,
    repeats: u64,
    conflicts: u64,
    saturated: u64,
}

#[derive(Default)]
struct State {
    records: HashMap<Hash, Entry>,
    // Confirmations are monotonically ordered under the same short lock.
    confirmed: VecDeque<(Instant, Hash)>,
    counts: Counts,
}

impl State {
    fn expire(&mut self, now: Instant) {
        while self
            .confirmed
            .front()
            .is_some_and(|(time, _)| now.duration_since(*time) >= TTL)
        {
            if let Some((_, expired)) = self.confirmed.pop_front() {
                self.records.remove(&expired);
            }
        }
    }
}

struct Entry {
    payload: Hash,
    pending: Option<watch::Sender<Option<Outcome>>>,
}

#[derive(Default, Clone)]
pub(super) struct Receipts(Arc<Mutex<State>>);

pub(super) enum Decision {
    Start(Owner),
    Duplicate,
    Wait(watch::Receiver<Option<Outcome>>),
    Reject(StatusCode),
}

/// The owner moves into an independently spawned task before its first await.
/// If cancelled, dropping it removes the pending entry and wakes waiters.
pub(super) struct Owner {
    book: Receipts,
    key: Hash,
    done: bool,
}

impl Owner {
    pub fn finish(mut self, result: Outcome) {
        self.complete(result);
    }

    fn complete(&mut self, result: Outcome) {
        self.done = true;
        let mut state = self.book.state();
        let Some(notify) = state
            .records
            .get_mut(&self.key)
            .and_then(|entry| entry.pending.take())
        else {
            return;
        };
        if result.is_ok() {
            state.confirmed.push_back((Instant::now(), self.key));
            state.counts.confirmed += 1;
        } else {
            state.records.remove(&self.key);
            state.counts.failed += 1;
        }
        notify.send_replace(Some(result));
    }
}

impl Drop for Owner {
    fn drop(&mut self) {
        if !self.done {
            self.complete(Err(StatusCode::BAD_GATEWAY));
        }
    }
}

impl Receipts {
    fn state(&self) -> MutexGuard<'_, State> {
        self.0.lock().unwrap_or_else(|e| e.into_inner())
    }

    pub fn counts(&self) -> Counts {
        self.state().counts
    }

    pub fn expire_idle(&self) {
        self.state().expire(Instant::now());
    }

    pub fn begin(&self, op: Operation) -> Decision {
        let mut state = self.state();
        state.expire(Instant::now());
        if let Some(entry) = state.records.get(&op.key) {
            if entry.payload != op.payload {
                state.counts.conflicts += 1;
                return Decision::Reject(StatusCode::CONFLICT);
            }
            if let Some(sender) = &entry.pending {
                let receiver = sender.subscribe();
                state.counts.concurrent += 1;
                return Decision::Wait(receiver);
            }
            state.counts.repeats += 1;
            return Decision::Duplicate;
        }
        if state.records.len() == CAPACITY {
            state.counts.saturated += 1;
            return Decision::Reject(StatusCode::SERVICE_UNAVAILABLE);
        }
        let (sender, _) = watch::channel(None);
        state.records.insert(
            op.key,
            Entry {
                payload: op.payload,
                pending: Some(sender),
            },
        );
        state.counts.started += 1;
        Decision::Start(Owner {
            book: self.clone(),
            key: op.key,
            done: false,
        })
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    const ID: &[u8] = b"01234567-89ab-4cde-8fab-0123456789ab";
    const ROUTE: &str = "/api/channels/general/send";

    fn op(index: usize) -> Operation {
        Operation {
            key: Sha256::digest(index.to_le_bytes()).into(),
            payload: [1; 32],
        }
    }

    #[test]
    fn only_known_send_routes_and_version_four_operations() {
        for path in [
            ROUTE,
            "/api/chat/send",
            "/api/dm/u-45/send",
            "/api/group/g_2/send",
        ] {
            assert!(send_route(path));
        }
        for path in [
            "/api/chat/edit",
            "/api/chat/send/",
            "/api/dm/a/b/send",
            "/api/dm//send",
            "/api/dm/%2f/send",
            "/api/other/test/send",
            "/api/files/upload",
        ] {
            assert!(!send_route(path));
        }
        assert!(uuid_v4(ID).is_some());
        for i in [0, 8, 13, 14, 18, 19, 23, 35] {
            let mut bad = ID.to_owned();
            bad[i] = b'!';
            assert!(uuid_v4(&bad).is_none());
        }
        assert!(uuid_v4(b"01234567-89ab-1cde-8fab-0123456789ab").is_none());
        assert!(uuid_v4(b"01234567-89ab-4cde-1fab-0123456789ab").is_none());
    }

    #[test]
    fn binds_exact_body_to_caller_path_and_operation() {
        let key =
            |route, body: &[u8]| Operation::parse(route, &HeaderMap::new(), ID, body).unwrap();
        let bytes = br#"{"memberKey":"a","text":"hello"}"#;
        let first = key(ROUTE, bytes);
        let other = key(ROUTE, br#"{"memberKey":"a","text":"other"}"#);
        assert_eq!(first.key, other.key);
        assert_ne!(first.payload, other.payload);
        assert_ne!(first.key, key("/api/dm/a/send", bytes).key);
        assert_ne!(
            first.key,
            key(ROUTE, br#"{"memberKey":"b","text":"hello"}"#).key
        );
        let mut headers = HeaderMap::new();
        headers.insert("authorization", "another".parse().unwrap());
        assert_ne!(
            first.key,
            Operation::parse(ROUTE, &headers, ID, bytes).unwrap().key
        );
        assert!(Operation::parse("/api/chat/send", &headers, ID, bytes).is_err());
        let a = key(
            "/api/chat/send",
            br#"{"peerId":"p","token":"a","text":"x"}"#,
        );
        let b = key(
            "/api/chat/send",
            br#"{"peerId":"p","token":"b","text":"x"}"#,
        );
        assert_ne!(a.key, b.key);
    }

    #[test]
    fn accepts_only_positive_acknowledgements() {
        for body in [br#"{"ok":true}"#.as_slice(), br#"{"message":{"id":"1"}}"#] {
            assert!(acknowledged(StatusCode::OK, body));
            assert!(!acknowledged(StatusCode::FORBIDDEN, body));
        }
        for body in [
            b"{}".as_slice(),
            b"oops",
            br#"{"ok":false}"#,
            br#"{"message":{"id":""}}"#,
            br#"{"ok":false,"message":{"id":"1"}}"#,
            br#"{"ok":"true"}"#,
        ] {
            assert!(!acknowledged(StatusCode::OK, body));
        }
    }

    #[tokio::test]
    async fn joins_one_writer_and_does_not_cache_errors() {
        let book = Receipts::default();
        let Decision::Start(first) = book.begin(op(1)) else {
            panic!()
        };
        let Decision::Wait(mut other) = book.begin(op(1)) else {
            panic!()
        };
        first.finish(Err(StatusCode::FORBIDDEN));
        other.changed().await.unwrap();
        assert_eq!(*other.borrow(), Some(Err(StatusCode::FORBIDDEN)));
        let Decision::Start(cancel) = book.begin(op(1)) else {
            panic!()
        };
        let Decision::Wait(mut waiter) = book.begin(op(1)) else {
            panic!()
        };
        drop(cancel);
        waiter.changed().await.unwrap();
        assert_eq!(*waiter.borrow(), Some(Err(StatusCode::BAD_GATEWAY)));
        let Decision::Start(success) = book.begin(op(1)) else {
            panic!()
        };
        let Decision::Wait(mut receiver) = book.begin(op(1)) else {
            panic!()
        };
        success.finish(Ok(()));
        receiver.changed().await.unwrap();
        assert_eq!(*receiver.borrow(), Some(Ok(())));
        assert!(matches!(book.begin(op(1)), Decision::Duplicate));
        let changed = Operation {
            payload: [2; 32],
            ..op(1)
        };
        assert!(matches!(
            book.begin(changed),
            Decision::Reject(StatusCode::CONFLICT)
        ));
    }

    #[test]
    fn idle_expiry_preserves_an_in_flight_request() {
        let book = Receipts::default();
        let Decision::Start(first) = book.begin(op(1)) else {
            panic!()
        };
        let Decision::Start(waiting) = book.begin(op(2)) else {
            panic!()
        };
        first.finish(Ok(()));
        book.state().expire(Instant::now() + TTL);
        assert!(book.state().confirmed.is_empty());
        assert!(matches!(book.begin(op(2)), Decision::Wait(_)));
        assert!(matches!(book.begin(op(1)), Decision::Start(_)));
        waiting.finish(Ok(()));
    }

    #[test]
    fn bounded_storage_never_evicts_an_unexpired_receipt() {
        let book = Receipts::default();
        for i in 0..CAPACITY {
            let Decision::Start(owner) = book.begin(op(i)) else {
                panic!()
            };
            owner.finish(Ok(()));
        }
        assert!(matches!(
            book.begin(op(CAPACITY)),
            Decision::Reject(StatusCode::SERVICE_UNAVAILABLE)
        ));
        assert!(matches!(book.begin(op(0)), Decision::Duplicate));
        book.state().expire(Instant::now() + TTL);
        assert!(matches!(book.begin(op(0)), Decision::Start(_)));
    }
}
