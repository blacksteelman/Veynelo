//! One HTTP/1 exchange per local connection. No DNS, proxy environment,
//! redirect handling, retries, request-body clone or SSE collection.
use super::{Error, Result, VERSION, require};
use axum::{
    body::{Body, to_bytes},
    extract::Request,
    response::Response,
};
use hyper::client::conn::http1;
use hyper_util::rt::TokioIo;
use serde_json::Value;
use std::{
    fs,
    net::{Ipv4Addr, SocketAddrV4},
    path::PathBuf,
    time::Duration,
};
use tokio::{net::TcpStream, time::timeout};

pub(super) fn local(port: u16) -> SocketAddrV4 {
    SocketAddrV4::new(Ipv4Addr::LOCALHOST, port)
}

#[derive(Clone)]
pub(super) struct Backend {
    address: SocketAddrV4,
    descriptor: PathBuf,
    socket: PathBuf,
}

impl Backend {
    /// A free port check alone does not prove the child got the port. Pin the
    /// Linux listening socket to an open descriptor in this specific child.
    pub fn discover(pid: u32, port: u16) -> Result<Option<Self>> {
        let proc = PathBuf::from(format!("/proc/{pid}"));
        let address = format!("0100007F:{port:04X}");
        let table = fs::read_to_string(proc.join("net/tcp"))?;
        for row in table.lines().skip(1) {
            let mut fields = row.split_ascii_whitespace();
            if fields.nth(1) != Some(address.as_str()) || fields.nth(1) != Some("0A") {
                continue;
            }
            let inode = fields.nth(5).ok_or(Error("socket_record"))?;
            let socket = PathBuf::from(format!("socket:[{inode}]"));
            for fd in fs::read_dir(proc.join("fd"))? {
                let descriptor = fd?.path();
                if fs::read_link(&descriptor).is_ok_and(|target| target == socket) {
                    return Ok(Some(Self {
                        address: local(port),
                        descriptor,
                        socket,
                    }));
                }
            }
        }
        Ok(None)
    }

    async fn connect(&self) -> Result<TcpStream> {
        let stream = TcpStream::connect(self.address).await?;
        // A re-bound port must receive no headers, tokens or body, even if
        // the server died before the supervising task observed its exit.
        require(
            fs::read_link(&self.descriptor)? == self.socket,
            "child_listener_changed",
        )?;
        stream.set_nodelay(true)?;
        Ok(stream)
    }

    pub async fn send(&self, request: Request) -> Result<Response> {
        let stream = self.connect().await?;
        let (mut sender, connection) = http1::handshake(TokioIo::new(stream))
            .await
            .map_err(|_| Error("local_handshake"))?;
        tokio::spawn(async move {
            let _ = connection.await;
        });
        let response = sender
            .send_request(request)
            .await
            .map_err(|_| Error("local_response"))?;
        Ok(response.map(Body::new))
    }

    async fn read_json(&self, path: &str) -> Result<Value> {
        let request = Request::get(path)
            .header("host", self.address.to_string())
            .body(Body::empty())
            .map_err(|_| Error("probe"))?;
        let response = self.send(request).await?;
        require(response.status().is_success(), "probe_http")?;
        let bytes = to_bytes(response.into_body(), 128 * 1024)
            .await
            .map_err(|_| Error("probe_body"))?;
        serde_json::from_slice(&bytes).map_err(|_| Error("probe_json"))
    }

    pub async fn ready(&self, startup: bool) -> Result<()> {
        timeout(Duration::from_secs(2), async {
            let ready = self.read_json("/api/ready").await?;
            require(
                ready["ready"] == true && ready["version"] == VERSION,
                "not_ready",
            )?;
            if startup {
                let health = self.read_json("/api/health").await?;
                require(
                    health["ok"] == true
                        && health["clientProtocol"] == 2
                        && health["builtinTurn"] == false
                        && health["builtinStun"] == false,
                    "unsupported_configuration",
                )?;
            }
            Ok(())
        })
        .await
        .map_err(|_| Error("health_timeout"))?
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use tokio::net::TcpListener;

    #[tokio::test]
    async fn re_bound_port_does_not_receive_request_bytes() {
        let child = TcpListener::bind(local(0)).await.unwrap();
        let addr = child.local_addr().unwrap();
        let backend = Backend::discover(std::process::id(), addr.port())
            .unwrap()
            .unwrap();
        drop(child);
        let replacement = TcpListener::bind(addr).await.unwrap();
        let request = Request::get("/api/ready").body(Body::empty()).unwrap();
        assert!(backend.send(request).await.is_err());
        let (sock, _) = replacement.accept().await.unwrap();
        timeout(Duration::from_secs(2), sock.readable())
            .await
            .unwrap()
            .unwrap();
        let mut data = [0; 256];
        assert_eq!(sock.try_read(&mut data).unwrap(), 0);
    }
}
