use crate::api::client::KDriveClient;
use crate::error::AppError;
use crate::DRIVE_ID;
use axum::body::Body;
use axum::extract::{Path, Query, State};
use axum::http::{HeaderMap, HeaderValue, Method, StatusCode};
use axum::response::{IntoResponse, Response};
use axum::routing::get;
use axum::Router;
use rand::Rng;
use serde::Deserialize;
use std::collections::HashMap;
use std::sync::{Arc, Mutex};
use std::time::{Duration, Instant};
use tokio::net::TcpListener;

const SIGNED_URL_TTL: Duration = Duration::from_secs(600);

#[derive(Clone)]
struct ProxyState {
    client: Arc<KDriveClient>,
    nonce: String,
}

fn allowed_cors_origin(headers: &HeaderMap) -> Option<HeaderValue> {
    let origin = headers.get("origin")?.to_str().ok()?;
    let allowed = matches!(
        origin,
        "http://tauri.localhost" | "https://tauri.localhost" | "tauri://localhost"
    ) || {
        #[cfg(debug_assertions)]
        {
            matches!(origin, "http://localhost:5173" | "http://127.0.0.1:5173")
        }
        #[cfg(not(debug_assertions))]
        {
            false
        }
    };
    allowed.then(|| HeaderValue::from_str(origin).ok()).flatten()
}

fn with_security_and_cors(
    mut builder: axum::http::response::Builder,
    headers: &HeaderMap,
) -> axum::http::response::Builder {
    builder = builder
        .header("x-content-type-options", "nosniff")
        .header("referrer-policy", "no-referrer");
    if let Some(origin) = allowed_cors_origin(headers) {
        builder = builder
            .header("access-control-allow-origin", origin)
            .header("vary", "Origin");
    }
    builder
}

fn sanitize_media_content_type(raw: Option<&HeaderValue>) -> (String, bool) {
    let ct = raw
        .and_then(|v| v.to_str().ok())
        .map(|s| s.trim())
        .filter(|s| !s.is_empty())
        .unwrap_or("application/octet-stream");
    let mime = ct
        .split(';')
        .next()
        .unwrap_or("")
        .trim()
        .to_ascii_lowercase();
    let is_active = matches!(
        mime.as_str(),
        "text/html"
            | "application/xhtml+xml"
            | "image/svg+xml"
            | "application/javascript"
            | "text/javascript"
            | "application/x-javascript"
            | "text/xml"
            | "application/xml"
    );
    if is_active {
        return ("application/octet-stream".to_string(), true);
    }
    let needs_sandbox = !(mime.starts_with("video/")
        || mime.starts_with("audio/")
        || mime.starts_with("image/")
        || mime == "application/pdf");
    (ct.to_string(), needs_sandbox)
}

#[derive(Deserialize)]
struct MediaQuery {
    nonce: Option<String>,
    mode: Option<String>,
}

#[derive(Debug, Clone, serde::Serialize, serde::Deserialize, PartialEq)]
pub struct VideoMeta {
    pub duration_secs: Option<f64>,
    pub width: Option<u32>,
    pub height: Option<u32>,
}

pub struct MediaProxy {
    port: u16,
    nonce: String,
    client: Arc<KDriveClient>,
    signed_urls: Mutex<HashMap<(u64, String), (Instant, String)>>,
}

impl MediaProxy {
    pub async fn start(client: Arc<KDriveClient>) -> Result<Self, AppError> {
        let mut bytes = [0u8; 16];
        rand::rng().fill(&mut bytes);
        let nonce: String = bytes.iter().map(|b| format!("{b:02x}")).collect();

        let listener = TcpListener::bind("127.0.0.1:0")
            .await
            .map_err(|e| AppError::Io(e.to_string()))?;
        let port = listener
            .local_addr()
            .map_err(|e| AppError::Io(e.to_string()))?
            .port();

        let state = ProxyState {
            client: client.clone(),
            nonce: nonce.clone(),
        };

        let app = Router::new()
            .route("/media/{file_id}", get(handle_media).head(handle_media))
            .with_state(state);

        tokio::spawn(async move {
            let _ = axum::serve(listener, app).await;
        });

        Ok(Self {
            port,
            nonce,
            client,
            signed_urls: Mutex::new(HashMap::new()),
        })
    }

    /// Drops every cached signed URL, e.g. after a token change.
    pub fn clear_signed_urls(&self) {
        if let Ok(mut guard) = self.signed_urls.lock() {
            guard.clear();
        }
    }

    pub fn url_for_file(&self, file_id: u64, mode: &str) -> String {
        #[cfg(target_os = "ios")]
        {
            let _ = (&self.port, &self.nonce);
            format!("kdrive-media://localhost/{file_id}?mode={mode}")
        }
        #[cfg(not(target_os = "ios"))]
        {
            format!(
                "http://127.0.0.1:{}/media/{}?nonce={}&mode={}",
                self.port, file_id, self.nonce, mode
            )
        }
    }

    pub async fn direct_url_for_file(&self, file_id: u64, mode: &str) -> Result<String, AppError> {
        let cache_key = (file_id, mode.to_string());
        if let Ok(mut guard) = self.signed_urls.lock() {
            if let Some((at, url)) = guard.get(&cache_key) {
                if at.elapsed() < SIGNED_URL_TTL {
                    return Ok(url.clone());
                }
            }
            guard.remove(&cache_key);
        }
        let resolved = self.fetch_signed_url(file_id, mode).await?;
        if let Ok(mut guard) = self.signed_urls.lock() {
            guard.insert(cache_key, (Instant::now(), resolved.clone()));
        }
        Ok(resolved)
    }

    async fn fetch_signed_url(&self, file_id: u64, mode: &str) -> Result<String, AppError> {
        let token = self.client.token().ok_or(AppError::AuthRequired)?;
        let url = match mode {
            "preview" => format!(
                "{}/2/drive/{}/files/{}/preview",
                self.client.base_url(),
                DRIVE_ID,
                file_id
            ),
            _ => format!(
                "{}/2/drive/{}/files/{}/download",
                self.client.base_url(),
                DRIVE_ID,
                file_id
            ),
        };
        let resp = self
            .client
            .http_noredirect()
            .get(&url)
            .bearer_auth(&token)
            .header("Range", "bytes=0-0")
            .header("Accept-Encoding", "identity")
            .send()
            .await
            .map_err(AppError::from)?;
        let status = resp.status();
        let location = resp
            .headers()
            .get("location")
            .and_then(|v| v.to_str().ok())
            .map(|s| s.to_string());
        if status.is_redirection() {
            let location = location
                .ok_or_else(|| AppError::InvalidInput("redirect without location".into()))?;
            let resolved = reqwest::Url::parse(&url)
                .and_then(|u| u.join(&location))
                .map_err(|e| AppError::InvalidInput(e.to_string()))?;
            if resolved
                .host_str()
                .map(|h| !h.ends_with(".download.kdrive.infomaniakusercontent.com"))
                .unwrap_or(true)
            {
                return Err(AppError::InvalidInput(format!(
                    "unexpected signed media host: {}",
                    resolved.host_str().unwrap_or("unknown")
                )));
            }
            return Ok(resolved.to_string());
        }
        Err(AppError::InvalidInput(format!(
            "no signed URL for file {file_id} (mode {mode}, status {status})"
        )))
    }

    pub async fn probe_video_meta(&self, _file_id: u64) -> Option<VideoMeta> {
        None
    }
}

async fn handle_media(
    State(state): State<ProxyState>,
    Path(file_id): Path<u64>,
    Query(query): Query<MediaQuery>,
    method: Method,
    headers: HeaderMap,
) -> Response {
    if query.nonce.as_deref() != Some(state.nonce.as_str()) {
        return StatusCode::FORBIDDEN.into_response();
    }
    let Some(token) = state.client.token() else {
        return StatusCode::UNAUTHORIZED.into_response();
    };
    let endpoint = match query.mode.as_deref() {
        Some("preview") => format!(
            "{}/2/drive/{}/files/{}/preview",
            state.client.base_url(),
            DRIVE_ID,
            file_id
        ),
        _ => format!(
            "{}/2/drive/{}/files/{}/download",
            state.client.base_url(),
            DRIVE_ID,
            file_id
        ),
    };

    let mut req = if method == Method::HEAD {
        state.client.http().head(&endpoint)
    } else {
        state.client.http().get(&endpoint)
    };
    req = req.bearer_auth(token);
    if let Some(range) = headers.get("range").and_then(|v| v.to_str().ok()) {
        req = req.header("Range", range);
    }

    let upstream = match req.send().await {
        Ok(r) => r,
        Err(_) => return StatusCode::BAD_GATEWAY.into_response(),
    };

    let status = StatusCode::from_u16(upstream.status().as_u16()).unwrap_or(StatusCode::BAD_GATEWAY);
    let (content_type, needs_sandbox) =
        sanitize_media_content_type(upstream.headers().get("content-type"));

    let mut builder = with_security_and_cors(Response::builder().status(status), &headers)
        .header("content-type", content_type)
        .header("accept-ranges", "bytes")
        .header("cache-control", "private, max-age=300");

    if needs_sandbox {
        builder = builder.header("content-security-policy", "sandbox");
    }
    for hdr in ["content-length", "content-range", "etag", "last-modified"] {
        if let Some(val) = upstream.headers().get(hdr) {
            builder = builder.header(hdr, val);
        }
    }

    if method == Method::HEAD {
        return builder
            .body(Body::empty())
            .unwrap_or_else(|_| StatusCode::INTERNAL_SERVER_ERROR.into_response());
    }

    let stream = upstream.bytes_stream();
    builder
        .body(Body::from_stream(stream))
        .unwrap_or_else(|_| StatusCode::INTERNAL_SERVER_ERROR.into_response())
}
