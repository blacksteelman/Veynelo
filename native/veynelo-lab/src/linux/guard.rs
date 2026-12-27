//! Optional, local-only HTTP adapter. Pass all ordinary bodies through as
//! streams. Only explicit operation requests and their small ACKs are buffered.
use super::{
    emit,
    receipts::{self, Decision, Operation, Receipts},
    transport::{Backend, local},
};
use axum::{
    Router,
    body::{Body, to_bytes},
    extract::{Request, State},
    http::{HeaderMap, Method, StatusCode, header},
    response::{IntoResponse, Response},
};
use hyper::server::conn::http1;
use hyper_util::{
    rt::{TokioIo, TokioTimer},
    service::TowerToHyperService,
};
use serde_json::json;
use std::{sync::Arc, time::Duration};
use tokio::{
    net::TcpListener,
    sync::{Semaphore, watch},
    task::{JoinHandle, JoinSet},
    time::timeout,
};

const HEADER: &str = "x-veynelo-operation";
const CONNECTIONS: usize = 256;
const BUFFERED: usize = 16;
const MAX_SEND: usize = 6 * 1024 * 1024;
const MAX_ACK: usize = 1024 * 1024;
type Reply = Result<Response, StatusCode>;

struct Proxy {
    backend: Backend,
    authority: String,
    origin: String,
    stop: watch::Receiver<bool>,
    slots: Arc<Semaphore>,
    receipts: Receipts,
}

pub(super) struct Server {
    task: JoinHandle<()>,
    stop: watch::Sender<bool>,
    proxy: Arc<Proxy>,
}

impl Server {
    pub fn start(listener: TcpListener, backend: Backend, port: u16) -> Self {
        let (stop, rx) = watch::channel(false);
        let authority = local(port).to_string();
        let proxy = Arc::new(Proxy {
            backend,
            origin: format!("http://{authority}"),
            authority,
            stop: rx.clone(),
            slots: Arc::new(Semaphore::new(BUFFERED)),
            receipts: Receipts::default(),
        });
        let router = Router::new().fallback(dispatch).with_state(proxy.clone());
        let task = tokio::spawn(accept(listener, router, rx));
        Self { task, stop, proxy }
    }

    pub fn check(&self) -> super::Result<()> {
        self.proxy.receipts.expire_idle();
        super::require(!self.task.is_finished(), "listener_stopped")
    }

    pub async fn drain(self) -> bool {
        self.stop.send_replace(true);
        let _ = self.task.await;
        // Detached sends may outlive the client connection that initiated them.
        let drained = timeout(
            Duration::from_secs(2),
            self.proxy.slots.clone().acquire_many_owned(BUFFERED as u32),
        )
        .await
        .is_ok_and(|locked| locked.is_ok());
        emit(
            "guard_totals",
            json!({"operations":self.proxy.receipts.counts(), "drained":drained}),
        );
        drained
    }
}

async fn accept(listener: TcpListener, router: Router, mut stop: watch::Receiver<bool>) {
    let mut clients = JoinSet::new();
    loop {
        tokio::select! {
            biased;
            _ = stop.changed() => break,
            _ = clients.join_next(), if !clients.is_empty() => {},
            incoming = listener.accept(), if clients.len() < CONNECTIONS => {
                let (stream, _) = match incoming {
                    Ok(pair) => pair,
                    Err(e) if matches!(e.kind(), std::io::ErrorKind::Interrupted |
                        std::io::ErrorKind::ConnectionAborted | std::io::ErrorKind::ConnectionReset) => continue,
                    Err(_) => break,
                };
                let service = TowerToHyperService::new(router.clone());
                let mut end = stop.clone();
                clients.spawn(async move {
                    let _ = stream.set_nodelay(true);
                    // A peer FIN must release both sides of an idle SSE stream.
                    // Only the bounded operation task may outlive a client.
                    let mut builder = http1::Builder::new();
                    let connection = builder.timer(TokioTimer::new())
                        .header_read_timeout(Duration::from_secs(10))
                        .max_buf_size(64 * 1024)
                        .serve_connection(TokioIo::new(stream), service);
                    tokio::pin!(connection);
                    tokio::select! {
                        _ = &mut connection => {}
                        _ = end.changed() => {
                            connection.as_mut().graceful_shutdown();
                            let _ = connection.await;
                        }
                    }
                });
            }
        }
    }
    drop(listener);
    // A live SSE stream must not indefinitely delay SIGTERM to the database.
    let _ = timeout(Duration::from_millis(750), async {
        while clients.join_next().await.is_some() {}
    })
    .await;
    clients.shutdown().await;
}

fn local_json(status: StatusCode, body: String) -> Response {
    (
        status,
        [
            ("content-type", "application/json; charset=utf-8"),
            ("cache-control", "no-store"),
            ("x-content-type-options", "nosniff"),
            ("referrer-policy", "no-referrer"),
            (
                "content-security-policy",
                "default-src 'none'; frame-ancestors 'none'",
            ),
        ],
        body,
    )
        .into_response()
}

fn duplicate() -> Response {
    local_json(StatusCode::OK, r#"{"ok":true,"duplicate":true}"#.to_owned())
}

fn failure(status: StatusCode) -> Response {
    let reason = match status {
        StatusCode::UNAUTHORIZED => "Требуется действующая сессия.",
        StatusCode::FORBIDDEN => "Нет доступа.",
        StatusCode::CONFLICT => {
            "Содержание сообщения изменилось. Обновите историю перед отправкой."
        }
        StatusCode::PAYLOAD_TOO_LARGE => "Размер сообщения превышает лимит.",
        StatusCode::TOO_MANY_REQUESTS | StatusCode::SERVICE_UNAVAILABLE => {
            "Повторите запрос позже."
        }
        s if s.is_client_error() => "Не удалось принять запрос.",
        _ => "Подтверждение не получено. Проверьте историю.",
    };
    local_json(status, json!({"error":reason}).to_string())
}

fn validate_request(req: &Request, authority: &str, origin: &str) -> Result<(), StatusCode> {
    let uri = req.uri();
    if uri.scheme().is_some()
        || uri.authority().is_some()
        || !uri.path().starts_with('/')
        || uri.path().starts_with("//")
        || uri.path().contains('\\')
        || matches!(*req.method(), Method::CONNECT | Method::TRACE)
    {
        return Err(StatusCode::BAD_REQUEST);
    }
    let headers = req.headers();
    for (name, expected, required) in [("host", authority, true), ("origin", origin, false)] {
        let mut values = headers.get_all(name).iter();
        if values.next().map_or(required, |actual| actual != expected) || values.next().is_some() {
            return Err(StatusCode::FORBIDDEN);
        }
    }
    if headers.contains_key(header::UPGRADE) {
        return Err(StatusCode::BAD_REQUEST);
    }
    for value in headers.get_all(header::CONNECTION) {
        let value = value.to_str().map_err(|_| StatusCode::BAD_REQUEST)?;
        for field in value.split(',') {
            if !matches!(
                field.trim().to_ascii_lowercase().as_str(),
                "close" | "keep-alive" | "te"
            ) {
                // In particular, never remove an Origin or auth field named in Connection.
                return Err(StatusCode::BAD_REQUEST);
            }
        }
    }
    Ok(())
}

fn clean(headers: &mut HeaderMap) {
    headers.retain(|name, _| {
        let name = name.as_str();
        !matches!(
            name,
            "connection"
                | "keep-alive"
                | "te"
                | "trailer"
                | "transfer-encoding"
                | "upgrade"
                | "forwarded"
                | "via"
                | "x-real-ip"
                | "x-original-url"
                | "x-rewrite-url"
                | HEADER
        ) && !name.starts_with("proxy-")
            && !name.starts_with("x-forwarded")
    });
}

fn local_location(value: &str, origin: &str) -> bool {
    let path = value.strip_prefix(origin).unwrap_or(value);
    path.starts_with('/') && !path.starts_with("//") && !path.contains('\\')
}

impl Proxy {
    async fn forward(&self, mut req: Request) -> Reply {
        clean(req.headers_mut());
        let mut res = timeout(Duration::from_secs(90), self.backend.send(req))
            .await
            .map_err(|_| StatusCode::GATEWAY_TIMEOUT)?
            .map_err(|_| StatusCode::BAD_GATEWAY)?;
        if res
            .headers()
            .get_all(header::LOCATION)
            .iter()
            .any(|h| !h.to_str().is_ok_and(|s| local_location(s, &self.origin)))
        {
            return Err(StatusCode::BAD_GATEWAY);
        }
        clean(res.headers_mut());
        Ok(res)
    }

    async fn send(&self, req: Request) -> Result<(Response, receipts::Outcome), StatusCode> {
        let (head, body) = self.forward(req).await?.into_parts();
        let bytes = to_bytes(body, MAX_ACK)
            .await
            .map_err(|_| StatusCode::BAD_GATEWAY)?;
        let ack = if receipts::acknowledged(head.status, &bytes) {
            Ok(())
        } else if head.status.is_client_error() || head.status.is_server_error() {
            Err(head.status)
        } else {
            Err(StatusCode::BAD_GATEWAY)
        };
        Ok((Response::from_parts(head, Body::from(bytes)), ack))
    }

    async fn guarded(self: Arc<Self>, req: Request) -> Reply {
        let slot = self
            .slots
            .clone()
            .try_acquire_owned()
            .map_err(|_| StatusCode::SERVICE_UNAVAILABLE)?;
        let (mut parts, body) = req.into_parts();
        if parts.headers.get_all(HEADER).iter().count() != 1
            || parts.headers.get_all(header::CONTENT_TYPE).iter().count() != 1
        {
            return Err(StatusCode::BAD_REQUEST);
        }
        let json_type = parts.headers[header::CONTENT_TYPE]
            .to_str()
            .ok()
            .and_then(|s| s.split(';').next())
            .is_some_and(|s| s.trim().eq_ignore_ascii_case("application/json"));
        if !json_type || parts.headers.contains_key(header::CONTENT_ENCODING) {
            return Err(StatusCode::UNSUPPORTED_MEDIA_TYPE);
        }
        let bytes = timeout(Duration::from_secs(20), to_bytes(body, MAX_SEND))
            .await
            .map_err(|_| StatusCode::REQUEST_TIMEOUT)?
            .map_err(|_| StatusCode::PAYLOAD_TOO_LARGE)?;
        let path = parts
            .uri
            .path_and_query()
            .ok_or(StatusCode::BAD_REQUEST)?
            .as_str();
        let operation = Operation::parse(
            path,
            &parts.headers,
            parts.headers[HEADER].as_bytes(),
            &bytes,
        )?;
        match self.receipts.begin(operation) {
            Decision::Duplicate => Ok(duplicate()),
            Decision::Reject(status) => Err(status),
            Decision::Wait(mut waiter) => {
                drop((slot, parts, bytes));
                waiter
                    .changed()
                    .await
                    .map_err(|_| StatusCode::BAD_GATEWAY)?;
                (*waiter.borrow()).ok_or(StatusCode::BAD_GATEWAY)??;
                Ok(duplicate())
            }
            Decision::Start(owner) => {
                // These sends have a bounded independent lifetime. Disconnecting
                // after transmission cannot cancel the upstream ACK reader.
                parts.headers.remove(header::ACCEPT_ENCODING);
                let request = Request::from_parts(parts, Body::from(bytes));
                tokio::spawn(async move {
                    let _slot = slot;
                    let result = timeout(Duration::from_secs(30), self.send(request))
                        .await
                        .unwrap_or(Err(StatusCode::GATEWAY_TIMEOUT));
                    match result {
                        Ok((res, ack)) => {
                            owner.finish(ack);
                            Ok(res)
                        }
                        Err(status) => {
                            owner.finish(Err(status));
                            Err(status)
                        }
                    }
                })
                .await
                .map_err(|_| StatusCode::BAD_GATEWAY)?
            }
        }
    }

    async fn handle(self: Arc<Self>, req: Request) -> Reply {
        if *self.stop.borrow() {
            return Err(StatusCode::SERVICE_UNAVAILABLE);
        }
        validate_request(&req, &self.authority, &self.origin)?;
        if req.method() == Method::POST
            && receipts::send_route(req.uri().path())
            && req.headers().contains_key(HEADER)
        {
            self.guarded(req).await
        } else {
            self.forward(req).await
        }
    }
}

async fn dispatch(State(proxy): State<Arc<Proxy>>, req: Request) -> Response {
    proxy.handle(req).await.unwrap_or_else(failure)
}

#[cfg(test)]
mod tests {
    use super::*;
    const AUTHORITY: &str = "127.0.0.1:18741";
    const ORIGIN: &str = "http://127.0.0.1:18741";

    #[test]
    fn rejects_remote_targets_and_header_substitution() {
        for (path, host, origin, connection) in [
            ("/", "other.invalid", ORIGIN, "close"),
            ("/", AUTHORITY, "null", "close"),
            ("/", AUTHORITY, "https://other.invalid", "close"),
            ("//other.invalid/", AUTHORITY, ORIGIN, "keep-alive"),
            ("https://other.invalid/", AUTHORITY, ORIGIN, "close"),
            ("/", AUTHORITY, ORIGIN, "keep-alive, origin"),
        ] {
            let req = Request::get(path)
                .header("host", host)
                .header("origin", origin)
                .header("connection", connection)
                .body(Body::empty())
                .unwrap();
            assert!(validate_request(&req, AUTHORITY, ORIGIN).is_err());
        }
        let req = Request::get("/")
            .header("host", AUTHORITY)
            .header("origin", ORIGIN)
            .header("origin", ORIGIN)
            .body(Body::empty())
            .unwrap();
        assert!(validate_request(&req, AUTHORITY, ORIGIN).is_err());
    }

    #[test]
    fn drops_forwarding_fields_preserves_origin_and_response_protection() {
        let mut req = Request::get("/")
            .header("host", AUTHORITY)
            .header("origin", ORIGIN)
            .header("x-forwarded-for", "192.0.2.1")
            .header("forwarded", "for=192.0.2.1")
            .header("x-real-ip", "192.0.2.1")
            .header("connection", "keep-alive")
            .header("content-security-policy", "default-src 'self'")
            .body(Body::empty())
            .unwrap();
        assert!(validate_request(&req, AUTHORITY, ORIGIN).is_ok());
        clean(req.headers_mut());
        assert_eq!(req.headers().len(), 3);
        assert_eq!(req.headers()["origin"], ORIGIN);
        assert_eq!(
            req.headers()["content-security-policy"],
            "default-src 'self'"
        );
        assert!(local_location("/room/test", ORIGIN));
        assert!(local_location(&format!("{ORIGIN}/room/test"), ORIGIN));
        for value in [
            "//other.invalid/",
            "/\\other.invalid/",
            "https://other.invalid/",
            "http://127.0.0.1:187412/",
        ] {
            assert!(!local_location(value, ORIGIN));
        }
    }
}
