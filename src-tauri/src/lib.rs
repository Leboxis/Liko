mod commands;
mod state;

use liko_core::api::client::KDriveClient;
use liko_core::auth;
use liko_core::cache::db::CacheDb;
use liko_core::proxy::MediaProxy;
use liko_core::thumbs::ThumbCache;
use liko_core::transfers::TransferManager;
use liko_core::INFOMANIAK_API_BASE;
use state::AppState;
use std::sync::Arc;
use tauri::Manager;

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_opener::init())
        .register_asynchronous_uri_scheme_protocol("kdrive-thumb", |ctx, req, responder| {
            let app = ctx.app_handle().clone();
            tauri::async_runtime::spawn(async move {
                let uri = req.uri().to_string();
                let parsed = url::Url::parse(&uri)
                    .or_else(|_| url::Url::parse(&format!("http://kdrive-thumb.localhost{uri}")))
                    .ok();
                let file_id = parsed
                    .as_ref()
                    .and_then(|u| u.path().trim_start_matches('/').parse::<u64>().ok());
                let (mut w, mut h, mut hd, mut trash) = (400u32, 400u32, false, false);
                if let Some(u) = &parsed {
                    for (k, v) in u.query_pairs() {
                        if k == "w" {
                            if let Ok(n) = v.parse::<u32>() {
                                w = n.clamp(32, 2048);
                            }
                        } else if k == "h" {
                            if let Ok(n) = v.parse::<u32>() {
                                h = n.clamp(32, 2048);
                            }
                        } else if k == "hd" {
                            hd = v == "1" || v == "true";
                        } else if k == "trash" {
                            trash = v == "1" || v == "true";
                        }
                    }
                }
                let Some(fid) = file_id else {
                    if let Ok(resp) = tauri::http::Response::builder().status(400).body(Vec::new()) {
                        responder.respond(resp);
                    }
                    return;
                };
                let state = app.state::<AppState>();
                if state.client.token().is_none() {
                    if let Ok(resp) = tauri::http::Response::builder().status(401).body(Vec::new()) {
                        responder.respond(resp);
                    }
                    return;
                }
                let etag = format!("\"{fid}-{w}-{h}-{hd}-{trash}\"");
                let cached_match = req
                    .headers()
                    .get("if-none-match")
                    .and_then(|v| v.to_str().ok())
                    .map(|v| v.trim() == "*" || v.contains(&etag))
                    .unwrap_or(false);
                if cached_match {
                    if let Ok(resp) = tauri::http::Response::builder()
                        .status(304)
                        .header("ETag", etag.as_str())
                        .header("Cache-Control", "public, max-age=86400")
                        .body(Vec::new())
                    {
                        responder.respond(resp);
                    }
                    return;
                }
                match state.thumbs.get_or_fetch_ex(fid, w, h, hd, trash).await {
                    Ok((bytes, ct)) => {
                        let safe_ct = if ct.bytes().all(|b| (0x20..=0x7e).contains(&b)) {
                            ct.as_str()
                        } else {
                            "application/octet-stream"
                        };
                        #[cfg(debug_assertions)]
                        let cors = "*";
                        #[cfg(not(debug_assertions))]
                        let cors = "http://tauri.localhost";
                        if let Ok(resp) = tauri::http::Response::builder()
                            .status(200)
                            .header("Content-Type", safe_ct)
                            .header("Access-Control-Allow-Origin", cors)
                            .header("ETag", etag.as_str())
                            .header("Cache-Control", "public, max-age=86400")
                            .body(bytes.to_vec())
                        {
                            responder.respond(resp);
                        }
                    }
                    Err(_) => {
                        if let Ok(resp) = tauri::http::Response::builder().status(404).body(Vec::new()) {
                            responder.respond(resp);
                        }
                    }
                }
            });
        })
        .register_asynchronous_uri_scheme_protocol("kdrive-media", |ctx, req, responder| {
            let app = ctx.app_handle().clone();
            tauri::async_runtime::spawn(async move {
                let respond = |result: Result<tauri::http::Response<Vec<u8>>, tauri::http::Error>| {
                    if let Ok(resp) = result {
                        responder.respond(resp);
                    }
                };
                let uri = req.uri().to_string();
                let parsed = url::Url::parse(&uri)
                    .or_else(|_| url::Url::parse(&format!("http://kdrive-media.localhost{uri}")))
                    .ok();
                let file_id = parsed
                    .as_ref()
                    .and_then(|u| u.path().trim_start_matches('/').parse::<u64>().ok());
                let mode = parsed
                    .as_ref()
                    .and_then(|u| {
                        u.query_pairs()
                            .find(|(k, _)| k == "mode")
                            .map(|(_, v)| v.to_string())
                    })
                    .unwrap_or_else(|| "download".to_string());
                let Some(fid) = file_id else {
                    respond(tauri::http::Response::builder().status(400).body(Vec::new()));
                    return;
                };
                let state = app.state::<AppState>();
                let Some(token) = state.client.token() else {
                    respond(tauri::http::Response::builder().status(401).body(Vec::new()));
                    return;
                };
                let endpoint = match mode.as_str() {
                    "preview" => format!(
                        "{}/2/drive/{}/files/{}/preview",
                        state.client.base_url(),
                        liko_core::DRIVE_ID,
                        fid
                    ),
                    _ => format!(
                        "{}/2/drive/{}/files/{}/download",
                        state.client.base_url(),
                        liko_core::DRIVE_ID,
                        fid
                    ),
                };
                let is_head = req.method().as_str() == "HEAD";
                let method = if is_head {
                    liko_core::reqwest::Method::HEAD
                } else {
                    liko_core::reqwest::Method::GET
                };
                let mut upstream_req = state
                    .client
                    .http()
                    .request(method, &endpoint)
                    .bearer_auth(token);
                if let Some(range) = req.headers().get("range").and_then(|v| v.to_str().ok()) {
                    upstream_req = upstream_req.header("Range", range);
                }
                let upstream = match upstream_req.send().await {
                    Ok(r) => r,
                    Err(_) => {
                        respond(tauri::http::Response::builder().status(502).body(Vec::new()));
                        return;
                    }
                };
                let status = upstream.status().as_u16();
                let raw_ct = upstream
                    .headers()
                    .get("content-type")
                    .and_then(|v| v.to_str().ok())
                    .unwrap_or("application/octet-stream");
                let mime = raw_ct
                    .split(';')
                    .next()
                    .unwrap_or("")
                    .trim()
                    .to_ascii_lowercase();
                let is_media = mime.starts_with("video/")
                    || mime.starts_with("audio/")
                    || mime.starts_with("image/")
                    || mime == "application/pdf";
                let content_type = if is_media {
                    raw_ct.to_string()
                } else {
                    "application/octet-stream".to_string()
                };
                #[cfg(debug_assertions)]
                let cors = "*";
                #[cfg(not(debug_assertions))]
                let cors = "http://tauri.localhost";
                let mut builder = tauri::http::Response::builder()
                    .status(status)
                    .header("Accept-Ranges", "bytes")
                    .header("Content-Type", content_type)
                    .header("Access-Control-Allow-Origin", cors)
                    .header("Cache-Control", "private, max-age=300");
                for hdr in ["content-length", "content-range", "etag", "last-modified"] {
                    if let Some(val) = upstream.headers().get(hdr) {
                        builder = builder.header(hdr, val.as_bytes());
                    }
                }
                if is_head {
                    respond(builder.body(Vec::new()));
                    return;
                }
                const MAX_BUFFERED_MEDIA: u64 = 256 * 1024 * 1024;
                let announced = upstream
                    .headers()
                    .get("content-length")
                    .and_then(|v| v.to_str().ok())
                    .and_then(|v| v.parse::<u64>().ok())
                    .unwrap_or(0);
                if announced > MAX_BUFFERED_MEDIA {
                    respond(
                        tauri::http::Response::builder()
                            .status(502)
                            .body(Vec::new()),
                    );
                    return;
                }
                match upstream.bytes().await {
                    Ok(bytes) => respond(builder.body(bytes.to_vec())),
                    Err(_) => {
                        respond(tauri::http::Response::builder().status(502).body(Vec::new()));
                    }
                }
            });
        })
        .setup(|app| {
            let data_dir = app
                .path()
                .app_local_data_dir()
                .unwrap_or_else(|_| std::env::temp_dir().join("Liko"));
            std::fs::create_dir_all(&data_dir)?;
            auth::set_fallback_dir(data_dir.clone());

            let db = Arc::new(
                CacheDb::open(&data_dir.join("liko.redb"))
                    .map_err(|e| format!("failed to open Liko local cache: {e}"))?,
            );
            let prefs = db.get_preferences().unwrap_or_default();
            let token = auth::get_token().ok().flatten();
            let client = Arc::new(
                KDriveClient::new(INFOMANIAK_API_BASE.to_string(), token)
                    .map_err(|e| format!("failed to build kDrive HTTP client: {e}"))?,
            );
            let thumbs = Arc::new(ThumbCache::new(
                data_dir.join("thumbs"),
                prefs.thumb_cache_mb.clamp(16, 65_536).saturating_mul(1024 * 1024),
                client.clone(),
            ));
            let thumbs_scan = thumbs.clone();
            tauri::async_runtime::spawn_blocking(move || {
                thumbs_scan.recompute_disk_bytes();
            });
            let proxy = Arc::new(
                tauri::async_runtime::block_on(MediaProxy::start(client.clone()))
                    .map_err(|e| format!("failed to start QuickLook media proxy: {e}"))?,
            );
            let transfers = Arc::new(TransferManager::new(client.clone()));
            let local_thumb_sem = Arc::new(tokio::sync::Semaphore::new(3));

            app.manage(AppState {
                client,
                db,
                thumbs,
                proxy,
                transfers,
                local_thumb_sem,
            });
            #[cfg(desktop)]
            if let Some(window) = app.get_webview_window("main") {
                let _ = window.show();
                let _ = window.unminimize();
                let _ = window.set_focus();
            }
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            commands::auth_status,
            commands::auth_save_token,
            commands::auth_clear_token,
            commands::get_profile,
            commands::get_drive_info,
            commands::list_folder,
            commands::get_cached_folder,
            commands::get_cached_special_view,
            commands::list_special_view,
            commands::list_cross_category_files,
            commands::list_trash_folder,
            commands::get_trash_count,
            commands::empty_trash,
            commands::cancel_actions,
            commands::get_video_orientations,
            commands::get_video_metadata,
            commands::save_video_metadata,
            commands::search_files,
            commands::get_view_all_items,
            commands::pick_random_media,
            commands::list_categories,
            commands::create_category,
            commands::update_category,
            commands::delete_category,
            commands::get_quicklook_info,
            commands::read_text_preview,
            commands::save_text_file,
            commands::create_folder,
            commands::set_folder_color,
            commands::rename_item,
            commands::move_items,
            commands::copy_items,
            commands::duplicate_item,
            commands::duplicate_items,
            commands::trash_items,
            commands::restore_trash_items,
            commands::permanently_delete_trash_items,
            commands::toggle_favorite,
            commands::set_items_favorite,
            commands::set_item_category,
            commands::set_items_category,
            commands::upload_local_paths,
            commands::download_items,
            commands::download_and_open,
            commands::cancel_transfer,
            commands::get_local_thumbnail,
            commands::get_preferences,
            commands::save_preferences,
            commands::get_pinned_spaces,
            commands::save_pinned_spaces,
            commands::get_cache_stats,
            commands::clear_thumb_cache,
            commands::get_storage_analytics,
        ])
        .run(tauri::generate_context!())
        .expect("error while running Liko");
}
