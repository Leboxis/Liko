use crate::state::AppState;
use liko_core::api::client::KDriveClient;
use liko_core::api::models::{FileItem, StorageAnalytics, StorageCategoryStats};
use liko_core::cache::db::CacheDb;
use liko_core::error::AppError;
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::Arc;
use tauri::{AppHandle, Emitter, State};

use super::handle_auth_err;

const STORAGE_ANALYTICS_TTL: std::time::Duration = std::time::Duration::from_secs(60);

fn storage_analytics_cache(
) -> &'static std::sync::Mutex<Option<(std::time::Instant, StorageAnalytics)>> {
    static CACHE: std::sync::OnceLock<
        std::sync::Mutex<Option<(std::time::Instant, StorageAnalytics)>>,
    > = std::sync::OnceLock::new();
    CACHE.get_or_init(|| std::sync::Mutex::new(None))
}

fn storage_refresh_inflight() -> &'static AtomicBool {
    static INFLIGHT: AtomicBool = AtomicBool::new(false);
    &INFLIGHT
}

pub(super) fn invalidate_storage_analytics_cache() {
    if let Ok(mut guard) = storage_analytics_cache().lock() {
        *guard = None;
    }
}

fn classify_storage_bucket(item: &FileItem) -> &'static str {
    if let Some(ext_type) = item.extension_type.as_deref() {
        match ext_type {
            "video" => return "video",
            "image" => return "image",
            "audio" => return "audio",
            "archive" => return "archive",
            "pdf" | "text" | "spreadsheet" | "presentation" | "code" | "diagram" | "ebook" => {
                return "documents";
            }
            _ => {}
        }
    }
    if let Some(mime) = item.mime_type.as_deref() {
        if mime.starts_with("video/") {
            return "video";
        }
        if mime.starts_with("image/") {
            return "image";
        }
        if mime.starts_with("audio/") {
            return "audio";
        }
        if mime == "application/pdf"
            || mime.starts_with("text/")
            || mime.contains("word")
            || mime.contains("excel")
            || mime.contains("spreadsheet")
            || mime.contains("presentation")
            || mime.contains("document")
        {
            return "documents";
        }
        if mime.contains("zip")
            || mime.contains("tar")
            || mime.contains("rar")
            || mime.contains("7z")
            || mime.contains("gzip")
            || mime.contains("compressed")
        {
            return "archive";
        }
    }
    let ext = item
        .name
        .rsplit('.')
        .next()
        .unwrap_or("")
        .to_ascii_lowercase();
    match ext.as_str() {
        "mp4" | "mov" | "mkv" | "webm" | "avi" | "m4v" | "wmv" | "flv" | "mpeg" | "mpg" | "ts" => {
            "video"
        }
        "jpg" | "jpeg" | "png" | "gif" | "webp" | "avif" | "bmp" | "svg" | "heic" | "tiff"
        | "raw" | "cr2" | "nef" | "psd" => "image",
        "mp3" | "wav" | "flac" | "ogg" | "m4a" | "aac" | "opus" | "wma" => "audio",
        "zip" | "rar" | "7z" | "tar" | "gz" | "bz2" | "xz" | "iso" | "dmg" => "archive",
        "pdf" | "doc" | "docx" | "xls" | "xlsx" | "ppt" | "pptx" | "odt" | "ods" | "odp"
        | "txt" | "md" | "csv" | "json" | "xml" | "html" | "epub" | "rtf" => "documents",
        _ => "other",
    }
}

async fn fetch_fresh_storage_analytics(
    app: &AppHandle,
    client: &Arc<KDriveClient>,
    db: &Arc<CacheDb>,
) -> Result<StorageAnalytics, AppError> {
    let (
        drive_res,
        largest_res,
        top_video,
        top_image,
        top_docs,
        top_archive,
        top_audio,
        history_res,
    ) = tokio::join!(
        client.get_drive_info(),
        client.list_largest_files(1000),
        client.list_largest_by_types(&["video"], 6),
        client.list_largest_by_types(&["image"], 6),
        client.list_largest_by_types(
            &[
                "pdf",
                "text",
                "spreadsheet",
                "presentation",
                "code",
                "diagram",
                "ebook"
            ],
            6
        ),
        client.list_largest_by_types(&["archive"], 6),
        client.list_largest_by_types(&["audio"], 6),
        client.get_size_statistics(30),
    );

    let drive = handle_auth_err(app, drive_res)?;
    let largest = handle_auth_err(app, largest_res)?;
    let history = history_res.unwrap_or_default();

    let meta: [(&str, &str, &str); 6] = [
        ("video", "Vidéos", "#389BFF"),
        ("image", "Images", "#FF007A"),
        ("documents", "Documents", "#10B981"),
        ("archive", "Archives", "#E85D22"),
        ("audio", "Audio", "#8B5CF6"),
        ("other", "Autres", "#6B7280"),
    ];

    let mut buckets: std::collections::HashMap<&str, (u64, u64, Vec<FileItem>)> =
        std::collections::HashMap::new();
    for (k, _, _) in &meta {
        buckets.insert(*k, (0, 0, Vec::new()));
    }

    let mut seen_ids = std::collections::HashSet::new();
    let mut analyzed_bytes = 0u64;
    let mut analyzed_files = 0u64;

    for item in largest {
        if !seen_ids.insert(item.id) {
            continue;
        }
        let sz = item.size.unwrap_or(0);
        analyzed_bytes = analyzed_bytes.saturating_add(sz);
        analyzed_files += 1;
        let bkey = classify_storage_bucket(&item);
        if let Some(entry) = buckets.get_mut(bkey) {
            entry.0 = entry.0.saturating_add(sz);
            entry.1 += 1;
            entry.2.push(item);
        }
    }

    let per_type_top: [(&str, Vec<FileItem>); 5] = [
        ("video", top_video.unwrap_or_default()),
        ("image", top_image.unwrap_or_default()),
        ("documents", top_docs.unwrap_or_default()),
        ("archive", top_archive.unwrap_or_default()),
        ("audio", top_audio.unwrap_or_default()),
    ];

    for (bkey, extra_files) in per_type_top {
        if let Some(entry) = buckets.get_mut(bkey) {
            for item in extra_files {
                let sz = item.size.unwrap_or(0);
                if seen_ids.insert(item.id) {
                    analyzed_bytes = analyzed_bytes.saturating_add(sz);
                    analyzed_files += 1;
                    entry.0 = entry.0.saturating_add(sz);
                    entry.1 += 1;
                }
                if !entry.2.iter().any(|existing| existing.id == item.id) {
                    entry.2.push(item);
                }
            }
        }
    }

    let mut categories: Vec<StorageCategoryStats> = meta
        .iter()
        .map(|(k, label, color)| {
            let (total_bytes, file_count, mut files) = buckets.remove(*k).unwrap_or_default();
            files.sort_by(|a, b| b.size.unwrap_or(0).cmp(&a.size.unwrap_or(0)));
            files.truncate(6);
            StorageCategoryStats {
                key: (*k).to_string(),
                label: (*label).to_string(),
                color: (*color).to_string(),
                total_bytes,
                file_count,
                top_files: files,
            }
        })
        .collect();

    categories.sort_by_key(|a| std::cmp::Reverse(a.total_bytes));

    let analytics = StorageAnalytics {
        drive_size: drive.size,
        used_size: drive.used_size,
        analyzed_bytes,
        analyzed_files,
        categories,
        history,
    };
    if let Ok(mut guard) = storage_analytics_cache().lock() {
        *guard = Some((std::time::Instant::now(), analytics.clone()));
    }
    let _ = db.set_storage_analytics(&analytics);
    Ok(analytics)
}

#[tauri::command]
pub async fn get_storage_analytics(
    app: AppHandle,
    state: State<'_, AppState>,
) -> Result<StorageAnalytics, AppError> {
    if let Ok(guard) = storage_analytics_cache().lock() {
        if let Some((ts, cached)) = guard.as_ref() {
            if ts.elapsed() < STORAGE_ANALYTICS_TTL {
                return Ok(cached.clone());
            }
        }
    }

    if let Ok(Some(persisted)) = state.db.get_storage_analytics() {
        if !storage_refresh_inflight().swap(true, Ordering::AcqRel) {
            let app_bg = app.clone();
            let client_bg = state.client.clone();
            let db_bg = state.db.clone();
            tokio::spawn(async move {
                struct RefreshGuard;
                impl Drop for RefreshGuard {
                    fn drop(&mut self) {
                        storage_refresh_inflight().store(false, Ordering::Release);
                    }
                }
                let _guard = RefreshGuard;
                let res = fetch_fresh_storage_analytics(&app_bg, &client_bg, &db_bg).await;
                if let Ok(fresh) = res {
                    let _ = app_bg.emit("storage-analytics-updated", fresh);
                }
            });
        }
        return Ok(persisted);
    }

    fetch_fresh_storage_analytics(&app, &state.client, &state.db).await
}
