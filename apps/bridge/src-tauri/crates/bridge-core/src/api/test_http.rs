use std::sync::Arc;

use tokio::io::{AsyncReadExt, AsyncWriteExt};
use tokio::net::TcpListener;

type Handler = Arc<dyn Fn(&str, &str) -> TestReply + Send + Sync>;

pub struct TestReply {
    pub status: u16,
    pub location: Option<String>,
    pub body: String,
}

pub async fn spawn(handler: impl Fn(&str, &str) -> TestReply + Send + Sync + 'static) -> String {
    let listener = TcpListener::bind("127.0.0.1:0").await.expect("bind");
    let port = listener.local_addr().expect("addr").port();
    let origin = format!("http://127.0.0.1:{port}");
    let handler: Handler = Arc::new(handler);
    tokio::spawn(async move {
        loop {
            let Ok((stream, _)) = listener.accept().await else {
                break;
            };
            let handler = Arc::clone(&handler);
            tokio::spawn(async move {
                if let Err(error) = answer(stream, handler).await {
                    log::warn!("test http: {error}");
                }
            });
        }
    });
    origin
}

async fn answer(mut stream: tokio::net::TcpStream, handler: Handler) -> std::io::Result<()> {
    let mut bytes = Vec::new();
    let mut chunk = [0_u8; 2048];
    loop {
        let count = stream.read(&mut chunk).await?;
        if count == 0 {
            break;
        }
        bytes.extend_from_slice(&chunk[..count]);
        if bytes.windows(4).any(|window| window == b"\r\n\r\n") || bytes.len() > 16_384 {
            break;
        }
    }
    let raw = String::from_utf8_lossy(&bytes);
    let path = raw.split_whitespace().nth(1).unwrap_or("/");
    let reply = handler(path, &raw);
    let reason = match reply.status {
        200 => "OK",
        204 => "No Content",
        308 => "Permanent Redirect",
        404 => "Not Found",
        426 => "Upgrade Required",
        _ => "Error",
    };
    let mut head = format!(
        "HTTP/1.1 {} {reason}\r\ncontent-length: {}\r\nconnection: close\r\n",
        reply.status,
        reply.body.len()
    );
    if let Some(location) = &reply.location {
        head.push_str("location: ");
        head.push_str(location);
        head.push_str("\r\n");
    }
    if !reply.body.is_empty() {
        head.push_str("content-type: application/json\r\n");
    }
    head.push_str("\r\n");
    stream.write_all(head.as_bytes()).await?;
    stream.write_all(reply.body.as_bytes()).await?;
    Ok(())
}
