use crate::api::client::KDriveClient;
use crate::api::models::UploadSession;
use crate::error::AppError;
use crate::DRIVE_ID;
use bytes::Bytes;
use futures_util::StreamExt;
use serde::Serialize;
use std::collections::HashMap;
use std::path::{Path, PathBuf};
use std::sync::atomic::{AtomicBool, AtomicU32, AtomicU64, Ordering};
use std::sync::{Arc, Mutex};
use tokio::io::{AsyncReadExt, AsyncWriteExt};
use tokio::sync::Semaphore;
use tokio_util::sync::CancellationToken;
use walkdir::WalkDir;

pub const DIRECT_UPLOAD_THRESHOLD: u64 = 95 * 1024 * 1024;
pub const CHUNK_MIN_SIZE: u64 = 1024 * 1024;
pub const CHUNK_MAX_SIZE: u64 = 50 * 1024 * 1024;
const OPTIMAL_CHUNK_COUNT: u64 = 200;
const MAX_TOTAL_CHUNKS: u64 = 10_000;
const CHUNK_MAX_ATTEMPTS: u32 = 3;
const MAX_CONCURRENT_FILES: usize = 3;
const MIN_CONCURRENT_CHUNKS: usize = 2;
const MAX_CONCURRENT_CHUNKS: usize = 8;
const INITIAL_CONCURRENT_CHUNKS: usize = 4;
const CHUNKS_PER_STEP_UP: u32 = 12;
const PROGRESS_EMIT_INTERVAL_MS: u64 = 60;
const DIRECT_UPLOAD_ATTEMPTS: u32 = 2;
const MAX_BATCH_SESSION_STARTS: usize = 20;
const DOWNLOAD_MAX_ATTEMPTS: u32 = 4;
const PARALLEL_DOWNLOAD_THRESHOLD: u64 = 32 * 1024 * 1024;
const PARALLEL_DOWNLOAD_PARTS: u64 = 4;
const MIN_PART_SIZE: u64 = 8 * 1024 * 1024;
const COPY_BUFFER: usize = 1024 * 1024;

/// Picks a chunk size inside the bounds the API accepts (1 MiB to 50 MiB) while
/// targeting ~200 chunks per file and never exceeding `chunk_number`'s documented
/// maximum of 10 000, so `total_chunks` announced at session start always fits.
pub fn upload_chunk_size(total_size: u64) -> usize {
    if total_size == 0 {
        return CHUNK_MIN_SIZE as usize;
    }
    let ideal = total_size.div_ceil(OPTIMAL_CHUNK_COUNT);
    let floor_for_chunk_limit = total_size.div_ceil(MAX_TOTAL_CHUNKS);
    ideal
        .max(floor_for_chunk_limit)
        .clamp(CHUNK_MIN_SIZE, CHUNK_MAX_SIZE) as usize
}

fn file_last_modified_secs(path: &Path) -> i64 {
    std::fs::metadata(path)
        .and_then(|m| m.modified())
        .ok()
        .and_then(|t| t.duration_since(std::time::UNIX_EPOCH).ok())
        .map(|d| d.as_secs() as i64)
        .unwrap_or_else(|| {
            std::time::SystemTime::now()
                .duration_since(std::time::UNIX_EPOCH)
                .map(|d| d.as_secs() as i64)
                .unwrap_or(0)
        })
}

fn is_transient_upload_err(err: &AppError) -> bool {
    match err {
        AppError::Network(_) => true,
        AppError::Api { status, .. } => *status == 0 || *status == 408 || *status == 429 || *status >= 500,
        _ => false,
    }
}

#[derive(Debug, Clone, Serialize)]
#[serde(tag = "event", content = "data")]
pub enum TransferEvent {
    Started {
        id: String,
        name: String,
        kind: String,
        total: u64,
        #[serde(skip_serializing_if = "Option::is_none")]
        local_path: Option<String>,
    },
    Progress {
        id: String,
        name: String,
        kind: String,
        loaded: u64,
        total: u64,
    },
    Completed {
        id: String,
        saved_path: Option<String>,
    },
    Failed {
        id: String,
        error: String,
    },
    Cancelled {
        id: String,
    },
}

#[derive(Debug, Clone, PartialEq, Eq)]
pub enum PlannedEntry {
    Dir {
        rel_path: PathBuf,
    },
    File {
        abs_path: PathBuf,
        rel_parent: PathBuf,
        name: String,
        size: u64,
    },
}

pub fn plan_local_tree(roots: &[PathBuf]) -> Result<Vec<PlannedEntry>, AppError> {
    let mut dirs: Vec<(usize, PathBuf)> = Vec::new();
    let mut files: Vec<PlannedEntry> = Vec::new();

    for root in roots {
        let meta = std::fs::metadata(root)?;
        if meta.is_file() {
            let name = root
                .file_name()
                .and_then(|s| s.to_str())
                .unwrap_or("file")
                .to_string();
            files.push(PlannedEntry::File {
                abs_path: root.clone(),
                rel_parent: PathBuf::new(),
                name,
                size: meta.len(),
            });
            continue;
        }

        let base_parent = root.parent().unwrap_or_else(|| Path::new(""));
        for entry in WalkDir::new(root).into_iter().filter_map(|e| e.ok()) {
            let rel = entry
                .path()
                .strip_prefix(base_parent)
                .unwrap_or(entry.path())
                .to_path_buf();
            if entry.file_type().is_dir() {
                dirs.push((entry.depth(), rel));
            } else if entry.file_type().is_file() {
                let sz = entry.metadata().map(|m| m.len()).unwrap_or(0);
                let name = entry.file_name().to_string_lossy().to_string();
                let rel_parent = rel.parent().unwrap_or_else(|| Path::new("")).to_path_buf();
                files.push(PlannedEntry::File {
                    abs_path: entry.path().to_path_buf(),
                    rel_parent,
                    name,
                    size: sz,
                });
            }
        }
    }

    dirs.sort_by_key(|(d, p)| (*d, p.clone()));
    let mut plan: Vec<PlannedEntry> = dirs
        .into_iter()
        .map(|(_, rel_path)| PlannedEntry::Dir { rel_path })
        .collect();
    plan.extend(files);
    Ok(plan)
}

pub fn should_use_session_upload(size: u64) -> bool {
    size > DIRECT_UPLOAD_THRESHOLD
}

pub fn sanitize_filename(name: &str) -> String {
    let base = Path::new(name)
        .file_name()
        .and_then(|s| s.to_str())
        .unwrap_or("download");
    let cleaned: String = base
        .chars()
        .map(|c| {
            if matches!(c, '<' | '>' | ':' | '"' | '/' | '\\' | '|' | '?' | '*') || c.is_control() {
                '_'
            } else {
                c
            }
        })
        .collect();
    let trimmed = cleaned.trim().trim_end_matches('.');
    if trimmed.is_empty() {
        return "download".to_string();
    }
    let stem = trimmed.split('.').next().unwrap_or("").to_ascii_uppercase();
    let is_reserved = matches!(
        stem.as_str(),
        "CON"
            | "PRN"
            | "AUX"
            | "NUL"
            | "COM1"
            | "COM2"
            | "COM3"
            | "COM4"
            | "COM5"
            | "COM6"
            | "COM7"
            | "COM8"
            | "COM9"
            | "LPT1"
            | "LPT2"
            | "LPT3"
            | "LPT4"
            | "LPT5"
            | "LPT6"
            | "LPT7"
            | "LPT8"
            | "LPT9"
    );
    if is_reserved {
        format!("_{trimmed}")
    } else {
        trimmed.to_string()
    }
}

async fn reserve_download_path(dest_dir: &Path, out_name: &str) -> Result<PathBuf, AppError> {
    let stem = Path::new(out_name)
        .file_stem()
        .and_then(|s| s.to_str())
        .unwrap_or("file");
    let ext = Path::new(out_name).extension().and_then(|s| s.to_str());
    for n in 0..1000u32 {
        let candidate = if n == 0 {
            dest_dir.join(out_name)
        } else {
            match ext {
                Some(e) => dest_dir.join(format!("{stem} ({n}).{e}")),
                None => dest_dir.join(format!("{stem} ({n})")),
            }
        };
        match tokio::fs::OpenOptions::new()
            .write(true)
            .create_new(true)
            .open(&candidate)
            .await
        {
            Ok(_) => return Ok(candidate),
            Err(e) if e.kind() == std::io::ErrorKind::AlreadyExists => continue,
            Err(e) => return Err(AppError::from(e)),
        }
    }
    Ok(dest_dir.join(out_name))
}

pub struct TransferManager {
    client: Arc<KDriveClient>,
    active: Arc<Mutex<HashMap<String, CancellationToken>>>,
}

impl TransferManager {
    pub fn new(client: Arc<KDriveClient>) -> Self {
        Self {
            client,
            active: Arc::new(Mutex::new(HashMap::new())),
        }
    }

    fn register(&self, id: &str) -> CancellationToken {
        let tok = CancellationToken::new();
        self.active
            .lock()
            .unwrap_or_else(|e| e.into_inner())
            .insert(id.to_string(), tok.clone());
        tok
    }

    fn unregister(&self, id: &str) {
        self.active
            .lock()
            .unwrap_or_else(|e| e.into_inner())
            .remove(id);
    }

    pub fn cancel(&self, transfer_id: &str) -> bool {
        if let Some(tok) = self
            .active
            .lock()
            .unwrap_or_else(|e| e.into_inner())
            .get(transfer_id)
        {
            tok.cancel();
            true
        } else {
            false
        }
    }

    pub async fn upload_paths<F>(
        &self,
        transfer_id: String,
        paths: Vec<PathBuf>,
        dest_dir_id: u64,
        conflict: String,
        emit: F,
    ) -> Result<(), AppError>
    where
        F: Fn(TransferEvent) + Send + Sync + 'static,
    {
        let cancel = self.register(&transfer_id);
        let emit = Arc::new(emit);
        let per_file_emitted = Arc::new(AtomicBool::new(false));
        let res = self
            .upload_paths_inner(
                &transfer_id,
                paths,
                dest_dir_id,
                &conflict,
                &cancel,
                &emit,
                &per_file_emitted,
            )
            .await;
        self.unregister(&transfer_id);
        if !per_file_emitted.load(Ordering::Relaxed) {
            let emit_event = |ev| (emit.as_ref())(ev);
            match &res {
                Ok(()) => emit_event(TransferEvent::Completed {
                    id: transfer_id,
                    saved_path: None,
                }),
                Err(AppError::Cancelled) => {
                    emit_event(TransferEvent::Cancelled { id: transfer_id })
                }
                Err(e) => emit_event(TransferEvent::Failed {
                    id: transfer_id,
                    error: e.to_string(),
                }),
            }
        }
        res
    }

    async fn upload_paths_inner<F>(
        &self,
        transfer_id: &str,
        paths: Vec<PathBuf>,
        dest_dir_id: u64,
        conflict: &str,
        cancel: &CancellationToken,
        emit: &Arc<F>,
        per_file_emitted: &Arc<AtomicBool>,
    ) -> Result<(), AppError>
    where
        F: Fn(TransferEvent) + Send + Sync + 'static,
    {
        let paths_for_plan = paths.clone();
        let plan = tokio::task::spawn_blocking(move || plan_local_tree(&paths_for_plan))
            .await
            .map_err(|e| AppError::Io(format!("Planification d'envoi interrompue: {e}")))??;
        let mut dir_map: HashMap<PathBuf, u64> = HashMap::new();
        dir_map.insert(PathBuf::new(), dest_dir_id);
        let mut planned_files = Vec::new();

        for entry in plan {
            if cancel.is_cancelled() {
                return Err(AppError::Cancelled);
            }
            match entry {
                PlannedEntry::Dir { rel_path } => {
                    let parent_rel = rel_path.parent().unwrap_or_else(|| Path::new("")).to_path_buf();
                    let parent_id = *dir_map.get(&parent_rel).unwrap_or(&dest_dir_id);
                    let name = rel_path
                        .file_name()
                        .and_then(|s| s.to_str())
                        .unwrap_or("Dossier");
                    let created = tokio::select! {
                        _ = cancel.cancelled() => return Err(AppError::Cancelled),
                        r = self.client.create_directory(parent_id, name, None) => r?,
                    };
                    dir_map.insert(rel_path, created.id);
                }
                PlannedEntry::File {
                    abs_path,
                    rel_parent,
                    name,
                    size,
                } => {
                    let parent_id = *dir_map.get(&rel_parent).unwrap_or(&dest_dir_id);
                    planned_files.push((abs_path, parent_id, name, size));
                }
            }
        }

        if planned_files.is_empty() {
            let label = paths
                .first()
                .and_then(|p| p.file_name())
                .and_then(|s| s.to_str())
                .unwrap_or("Import")
                .to_string();
            (emit.as_ref())(TransferEvent::Started {
                id: transfer_id.into(),
                name: label,
                kind: "upload".into(),
                total: 0,
                local_path: None,
            });
            return Ok(());
        }

        let file_count = planned_files.len();
        let file_sem = Arc::new(Semaphore::new(MAX_CONCURRENT_FILES));
        let mut file_tasks = tokio::task::JoinSet::new();

        let planned_sessions: Vec<(u64, String, u64, u32, i64)> = planned_files
            .iter()
            .filter(|(_, _, _, size)| should_use_session_upload(*size))
            .take(MAX_BATCH_SESSION_STARTS)
            .map(|(abs_path, parent_id, name, size)| {
                (
                    *parent_id,
                    name.clone(),
                    *size,
                    (*size)
                        .div_ceil(upload_chunk_size(*size) as u64)
                        .max(1) as u32,
                    file_last_modified_secs(abs_path),
                )
            })
            .collect();
        let mut prestarted: HashMap<(u64, String), (UploadSession, u64)> = HashMap::new();
        if planned_sessions.len() > 1 {
            let mut announced: Vec<(u64, String, u64, u32, i64)> = Vec::new();
            for (parent_id, name, size, chunks, mtime) in &planned_sessions {
                announced.push((*parent_id, name.clone(), *size, *chunks, *mtime));
            }
            if let Ok(sessions) = self.client.start_upload_sessions_batch(&announced).await {
                let sizes: HashMap<(u64, String), u64> = planned_sessions
                    .iter()
                    .map(|(parent, name, size, _, _)| ((*parent, name.clone()), *size))
                    .collect();
                for session in sessions {
                    if session.result == Some(false) || session.resolved_token().is_none() {
                        continue;
                    }
                    let key = match (session.directory_id, session.file_name.clone()) {
                        (Some(parent), Some(name)) => (parent, name),
                        _ => continue,
                    };
                    if let Some(size) = sizes.get(&key).copied() {
                        prestarted.insert(key, (session, size));
                    }
                }
            }
        }
        let prestarted = Arc::new(Mutex::new(prestarted));

        for (idx, (abs_path, parent_id, name, size)) in planned_files.into_iter().enumerate() {
            let client = self.client.clone();
            let active_map = self.active.clone();
            let batch_cancel = cancel.clone();
            let file_cancel = cancel.child_token();
            let emit = emit.clone();
            let per_file_emitted = per_file_emitted.clone();
            let file_sem = file_sem.clone();
            let prestarted = prestarted.clone();
            let file_tx_id = if file_count > 1 {
                format!("{transfer_id}#{idx}")
            } else {
                transfer_id.to_string()
            };
            let conflict = conflict.to_string();

            file_tasks.spawn(async move {
                let _permit = tokio::select! {
                    biased;
                    _ = batch_cancel.cancelled() => return Err(AppError::Cancelled),
                    p = file_sem.acquire_owned() => p.map_err(|e| AppError::Network(e.to_string()))?,
                };
                if file_cancel.is_cancelled() {
                    return Err(AppError::Cancelled);
                }

                active_map
                    .lock()
                    .unwrap_or_else(|e| e.into_inner())
                    .insert(file_tx_id.clone(), file_cancel.clone());
                per_file_emitted.store(true, Ordering::Relaxed);
                (emit.as_ref())(TransferEvent::Started {
                    id: file_tx_id.clone(),
                    name: name.clone(),
                    kind: "upload".into(),
                    total: size,
                    local_path: Some(abs_path.to_string_lossy().to_string()),
                });

                let file_loaded = Arc::new(AtomicU64::new(0));
                let upload_outcome: Result<(), AppError> = async {
                    let meta_path = abs_path.clone();
                    let last_modified_at =
                        tokio::task::spawn_blocking(move || file_last_modified_secs(&meta_path))
                            .await
                            .unwrap_or(0);
                    let mut use_session = should_use_session_upload(size);

                    if !use_session {
                        let progress_emit = emit.clone();
                        let progress_id = file_tx_id.clone();
                        let progress_name = name.clone();
                        let loaded_ref = file_loaded.clone();
                        let last_sent = Arc::new(AtomicU64::new(0));
                        let start_instant = std::time::Instant::now();
                        let last_emit_ms = Arc::new(AtomicU64::new(0));
                        let on_sent = Arc::new(move |sent: u64| {
                            let prev = last_sent.swap(sent, Ordering::Relaxed);
                            let delta = sent.saturating_sub(prev);
                            let cur = loaded_ref.fetch_add(delta, Ordering::Relaxed) + delta;
                            let elapsed_ms = start_instant.elapsed().as_millis() as u64;
                            let prev_emit = last_emit_ms.load(Ordering::Relaxed);
                            if elapsed_ms.saturating_sub(prev_emit) >= PROGRESS_EMIT_INTERVAL_MS
                                && last_emit_ms
                                    .compare_exchange(
                                        prev_emit,
                                        elapsed_ms,
                                        Ordering::Relaxed,
                                        Ordering::Relaxed,
                                    )
                                    .is_ok()
                            {
                                (progress_emit.as_ref())(TransferEvent::Progress {
                                    id: progress_id.clone(),
                                    name: progress_name.clone(),
                                    kind: "upload".into(),
                                    loaded: cur.min(size.saturating_sub(1)),
                                    total: size,
                                });
                            }
                        });
                        let mut direct_err: Option<AppError> = None;
                        for attempt in 1..=DIRECT_UPLOAD_ATTEMPTS {
                            let progress_hook = on_sent.clone();
                            let direct_res = tokio::select! {
                                _ = file_cancel.cancelled() => return Err(AppError::Cancelled),
                                r = client.upload_direct_stream(
                                    parent_id,
                                    &name,
                                    &conflict,
                                    last_modified_at,
                                    &abs_path,
                                    size,
                                    move |sent| (*progress_hook)(sent),
                                ) => r,
                            };
                            match direct_res {
                                Ok(_) => {
                                    (emit.as_ref())(TransferEvent::Progress {
                                        id: file_tx_id.clone(),
                                        name: name.clone(),
                                        kind: "upload".into(),
                                        loaded: size,
                                        total: size,
                                    });
                                    return Ok(());
                                }
                                Err(AppError::Api { status: 413, .. }) => {
                                    file_loaded.store(0, Ordering::Relaxed);
                                    use_session = true;
                                    break;
                                }
                                Err(e)
                                    if attempt < DIRECT_UPLOAD_ATTEMPTS
                                        && is_transient_upload_err(&e) =>
                                {
                                    file_loaded.store(0, Ordering::Relaxed);
                                    direct_err = Some(e);
                                    tokio::time::sleep(std::time::Duration::from_millis(
                                        600 * u64::from(attempt),
                                    ))
                                    .await;
                                }
                                Err(e) => return Err(e),
                            }
                        }
                        if !use_session {
                            return Err(direct_err.unwrap_or_else(|| {
                                AppError::Network("envoi direct interrompu".into())
                            }));
                        }
                    }

                    if use_session {
                        let mut file = tokio::fs::File::open(&abs_path).await?;
                        let actual_size = file.metadata().await.map(|m| m.len()).unwrap_or(size);
                        let chunk_size = upload_chunk_size(actual_size);
                        let total_chunks = actual_size.div_ceil(chunk_size as u64).max(1) as u32;
                        let planned = prestarted
                            .lock()
                            .unwrap_or_else(|e| e.into_inner())
                            .remove(&(parent_id, name.clone()));
                        let session = match planned {
                            Some((session, announced)) if announced == actual_size => session,
                            other => {
                                if let Some((stale, _)) = other {
                                    if let Some(stale_token) = stale.resolved_token() {
                                        let _ = client
                                            .cancel_upload_session(
                                                stale.upload_origin().as_deref(),
                                                &stale_token,
                                            )
                                            .await;
                                    }
                                }
                                tokio::select! {
                                    biased;
                                    _ = file_cancel.cancelled() => return Err(AppError::Cancelled),
                                    r = client.start_upload_session(
                                        parent_id,
                                        &name,
                                        actual_size,
                                        total_chunks,
                                        &conflict,
                                        last_modified_at,
                                    ) => r?,
                                }
                            }
                        };
                        if session.result == Some(false) {
                            return Err(AppError::Api {
                                code: "upload_session_rejected".into(),
                                description: session.message.unwrap_or_else(|| "Upload session rejected".into()),
                                status: 409,
                            });
                        }
                        let session_token = session.resolved_token().ok_or_else(|| AppError::Api {
                            code: "upload_session_rejected".into(),
                            description: session.message.clone().unwrap_or_else(|| "Missing upload session token".into()),
                            status: 409,
                        })?;
                        let upload_origin = session.upload_origin();

                        let chunk_sem = Arc::new(Semaphore::new(INITIAL_CONCURRENT_CHUNKS));
                        let chunk_permits =
                            Arc::new(AtomicU32::new(INITIAL_CONCURRENT_CHUNKS as u32));
                        let chunk_streak = Arc::new(AtomicU32::new(0));
                        let mut chunk_tasks = tokio::task::JoinSet::new();
                        let session_cancel = file_cancel.child_token();
                        let mut chunk_num = 1u32;

                        let upload_res: Result<(), AppError> = async {
                            loop {
                                if session_cancel.is_cancelled() {
                                    return Err(AppError::Cancelled);
                                }
                                // Fail-fast on any completed chunk error while acquiring the next permit.
                                let permit = loop {
                                    tokio::select! {
                                        biased;
                                        _ = session_cancel.cancelled() => return Err(AppError::Cancelled),
                                        Some(joined) = chunk_tasks.join_next(), if !chunk_tasks.is_empty() => {
                                            match joined {
                                                Ok(Ok(())) => continue,
                                                Ok(Err(e)) => {
                                                    session_cancel.cancel();
                                                    chunk_tasks.abort_all();
                                                    return Err(e);
                                                }
                                                Err(e) => {
                                                    session_cancel.cancel();
                                                    chunk_tasks.abort_all();
                                                    return Err(AppError::Network(e.to_string()));
                                                }
                                            }
                                        }
                                        p = chunk_sem.clone().acquire_owned() => {
                                            break p.map_err(|e| AppError::Network(e.to_string()))?;
                                        }
                                    }
                                };
                                let mut buf = vec![0u8; chunk_size];
                                let mut filled = 0usize;
                                while filled < chunk_size {
                                    let n = file.read(&mut buf[filled..]).await?;
                                    if n == 0 {
                                        break;
                                    }
                                    filled += n;
                                }
                                if filled == 0 {
                                    drop(permit);
                                    break;
                                }
                                buf.truncate(filled);
                                // Bytes::from is zero-copy; cloning Bytes on retry only bumps refcount.
                                let chunk_bytes = Bytes::from(buf);
                                let c_num = chunk_num;
                                chunk_num += 1;

                                let client = client.clone();
                                let cancel = session_cancel.clone();
                                let chunk_sem_task = Arc::clone(&chunk_sem);
                                let chunk_permits_task = Arc::clone(&chunk_permits);
                                let chunk_streak_task = Arc::clone(&chunk_streak);
                                let emit = emit.clone();
                                let loaded = file_loaded.clone();
                                let upload_origin = upload_origin.clone();
                                let session_token = session_token.clone();
                                let progress_id = file_tx_id.clone();
                                let progress_name = name.clone();

                                chunk_tasks.spawn(async move {
                                    let _permit = permit;
                                    let mut attempt = 1u32;
                                    loop {
                                        let res = tokio::select! {
                                            biased;
                                            _ = cancel.cancelled() => return Err(AppError::Cancelled),
                                            r = client.upload_session_chunk(upload_origin.as_deref(), &session_token, c_num, chunk_bytes.clone()) => r,
                                        };
                                        match res {
                                            Ok(()) => {
                                                let streak = chunk_streak_task
                                                    .fetch_add(1, Ordering::Relaxed)
                                                    + 1;
                                                if streak % CHUNKS_PER_STEP_UP == 0 {
                                                    let current = chunk_permits_task
                                                        .load(Ordering::Relaxed)
                                                        as usize;
                                                    if current < MAX_CONCURRENT_CHUNKS
                                                        && chunk_permits_task
                                                            .compare_exchange(
                                                                current as u32,
                                                                current as u32 + 1,
                                                                Ordering::AcqRel,
                                                                Ordering::Relaxed,
                                                            )
                                                            .is_ok()
                                                    {
                                                        chunk_sem_task.add_permits(1);
                                                    }
                                                }
                                                let cur = loaded.fetch_add(filled as u64, Ordering::Relaxed) + filled as u64;
                                                (emit.as_ref())(TransferEvent::Progress {
                                                    id: progress_id,
                                                    name: progress_name,
                                                    kind: "upload".into(),
                                                    loaded: cur.min(actual_size.saturating_sub(1)),
                                                    total: actual_size,
                                                });
                                                return Ok(());
                                            }
                                            Err(e) if attempt < CHUNK_MAX_ATTEMPTS && is_transient_upload_err(&e) => {
                                                chunk_streak_task.store(0, Ordering::Relaxed);
                                                let current = chunk_permits_task
                                                    .load(Ordering::Relaxed)
                                                    as usize;
                                                if current > MIN_CONCURRENT_CHUNKS
                                                    && chunk_permits_task
                                                        .compare_exchange(
                                                            current as u32,
                                                            current as u32 - 1,
                                                            Ordering::AcqRel,
                                                            Ordering::Relaxed,
                                                        )
                                                        .is_ok()
                                                {
                                                    if let Ok(extra) =
                                                        chunk_sem_task.clone().try_acquire_owned()
                                                    {
                                                        extra.forget();
                                                    }
                                                }
                                                let delay = std::time::Duration::from_millis(700 * u64::from(attempt));
                                                attempt += 1;
                                                tokio::select! {
                                                    biased;
                                                    _ = cancel.cancelled() => return Err(AppError::Cancelled),
                                                    _ = tokio::time::sleep(delay) => {}
                                                }
                                            }
                                            Err(e) => return Err(e),
                                        }
                                    }
                                });
                            }

                            while let Some(joined) = chunk_tasks.join_next().await {
                                match joined {
                                    Ok(Ok(())) => {}
                                    Ok(Err(e)) => {
                                        session_cancel.cancel();
                                        chunk_tasks.abort_all();
                                        return Err(e);
                                    }
                                    Err(e) => {
                                        session_cancel.cancel();
                                        chunk_tasks.abort_all();
                                        return Err(AppError::Network(e.to_string()));
                                    }
                                }
                            }
                            Ok(())
                        }
                        .await;

                        if let Err(e) = upload_res {
                            let _ = client
                                .cancel_upload_session(upload_origin.as_deref(), &session_token)
                                .await;
                            return Err(e);
                        }

                        tokio::select! {
                            biased;
                            _ = file_cancel.cancelled() => {
                                let _ = client
                                    .cancel_upload_session(upload_origin.as_deref(), &session_token)
                                    .await;
                                return Err(AppError::Cancelled);
                            }
                            r = client.finish_upload_session(upload_origin.as_deref(), &session_token, last_modified_at) => { r?; }
                        }
                        (emit.as_ref())(TransferEvent::Progress {
                            id: file_tx_id.clone(),
                            name: name.clone(),
                            kind: "upload".into(),
                            loaded: actual_size,
                            total: actual_size,
                        });
                    }
                    Ok(())
                }
                .await;

                active_map
                    .lock()
                    .unwrap_or_else(|e| e.into_inner())
                    .remove(&file_tx_id);
                match upload_outcome {
                    Ok(()) => {
                        (emit.as_ref())(TransferEvent::Completed {
                            id: file_tx_id,
                            saved_path: None,
                        });
                        Ok(())
                    }
                    Err(AppError::Cancelled) => {
                        (emit.as_ref())(TransferEvent::Cancelled { id: file_tx_id });
                        if batch_cancel.is_cancelled() || file_count == 1 {
                            Err(AppError::Cancelled)
                        } else {
                            Ok(())
                        }
                    }
                    Err(e) => {
                        (emit.as_ref())(TransferEvent::Failed {
                            id: file_tx_id,
                            error: e.to_string(),
                        });
                        Err(e)
                    }
                }
            });
        }

        let mut first_err: Option<AppError> = None;
        while let Some(joined) = file_tasks.join_next().await {
            match joined {
                Ok(Ok(())) => {}
                Ok(Err(e)) => {
                    cancel.cancel();
                    if first_err.is_none() || matches!(e, AppError::AuthRequired) {
                        first_err = Some(e);
                    }
                }
                Err(e) => {
                    cancel.cancel();
                    if first_err.is_none() {
                        first_err = Some(AppError::Network(e.to_string()));
                    }
                }
            }
        }
        let leftovers: Vec<UploadSession> = {
            let mut guard = prestarted.lock().unwrap_or_else(|e| e.into_inner());
            guard.drain().map(|(_, (session, _))| session).collect()
        };
        for session in leftovers {
            if let Some(token) = session.resolved_token() {
                let _ = self
                    .client
                    .cancel_upload_session(session.upload_origin().as_deref(), &token)
                    .await;
            }
        }

        if let Some(e) = first_err {
            return Err(e);
        }
        Ok(())
    }

    pub async fn download_items<F>(
        &self,
        transfer_id: String,
        items: Vec<(u64, String, bool)>,
        dest_dir: PathBuf,
        emit: F,
    ) -> Result<PathBuf, AppError>
    where
        F: Fn(TransferEvent) + Send + Sync + 'static,
    {
        if items.is_empty() {
            return Err(AppError::InvalidInput("No items selected".into()));
        }
        let cancel = self.register(&transfer_id);
        let emit = Arc::new(emit);
        let res = self
            .download_items_inner(&transfer_id, items, dest_dir, &cancel, &emit)
            .await;
        self.unregister(&transfer_id);
        match &res {
            Ok(p) => (emit.as_ref())(TransferEvent::Completed {
                id: transfer_id,
                saved_path: Some(p.to_string_lossy().to_string()),
            }),
            Err(AppError::Cancelled) => {
                (emit.as_ref())(TransferEvent::Cancelled { id: transfer_id })
            }
            Err(e) => (emit.as_ref())(TransferEvent::Failed {
                id: transfer_id,
                error: e.to_string(),
            }),
        }
        res
    }

    async fn download_items_inner<F>(
        &self,
        transfer_id: &str,
        items: Vec<(u64, String, bool)>,
        dest_dir: PathBuf,
        cancel: &CancellationToken,
        emit: &Arc<F>,
    ) -> Result<PathBuf, AppError>
    where
        F: Fn(TransferEvent) + Send + Sync + 'static,
    {
        tokio::fs::create_dir_all(&dest_dir).await?;
        let (endpoint, out_name) = if items.len() == 1 && !items[0].2 {
            let (id, ref name, _) = items[0];
            (
                format!("/2/drive/{DRIVE_ID}/files/{id}/download"),
                sanitize_filename(name),
            )
        } else {
            let ids: Vec<u64> = items.iter().map(|i| i.0).collect();
            let archive = tokio::select! {
                _ = cancel.cancelled() => return Err(AppError::Cancelled),
                r = self.client.build_archive(&ids) => r?,
            };
            let zip_name = if items.len() == 1 {
                format!("{}.zip", sanitize_filename(&items[0].1))
            } else {
                let short_id: String = archive.uuid.chars().take(8).collect();
                format!("orvian-archive-{short_id}.zip")
            };
            (
                format!("/2/drive/{DRIVE_ID}/files/archives/{}", archive.uuid),
                zip_name,
            )
        };

        let is_single_file = items.len() == 1 && !items[0].2;
        let total = self.probe_download_size(&endpoint, cancel).await;
        (emit.as_ref())(TransferEvent::Started {
            id: transfer_id.into(),
            name: out_name.clone(),
            kind: "download".into(),
            total: total.unwrap_or(0),
            local_path: None,
        });

        let target_path = reserve_download_path(&dest_dir, &out_name).await?;
        let part_path = dest_dir.join(format!(".{out_name}.liko-part"));
        let _ = tokio::fs::remove_file(&part_path).await;

        let mut res = Err(AppError::Network("téléchargement non démarré".into()));
        if let Some(known_total) = total {
            if is_single_file && known_total >= PARALLEL_DOWNLOAD_THRESHOLD {
                match self
                    .download_parallel(
                        &endpoint,
                        &part_path,
                        known_total,
                        transfer_id,
                        &out_name,
                        cancel,
                        emit,
                    )
                    .await
                {
                    Ok(()) => res = Ok(()),
                    Err(AppError::Cancelled) => res = Err(AppError::Cancelled),
                    Err(_) => {
                        let _ = tokio::fs::remove_file(&part_path).await;
                    }
                }
            }
        }
        if res.is_err() && !cancel.is_cancelled() {
            res = self
                .download_sequential(&endpoint, &part_path, transfer_id, &out_name, cancel, emit)
                .await
                .map(|_| ());
        }

        match res {
            Ok(()) => {
                let _ = tokio::fs::remove_file(&target_path).await;
                tokio::fs::rename(&part_path, &target_path).await?;
                let loaded = tokio::fs::metadata(&target_path)
                    .await
                    .map(|m| m.len())
                    .unwrap_or_else(|_| total.unwrap_or(0));
                (emit.as_ref())(TransferEvent::Progress {
                    id: transfer_id.into(),
                    name: out_name,
                    kind: "download".into(),
                    loaded,
                    total: total.unwrap_or(loaded).max(loaded),
                });
                Ok(target_path)
            }
            Err(e) => {
                let _ = tokio::fs::remove_file(&part_path).await;
                Err(e)
            }
        }
    }

    async fn probe_download_size(&self, endpoint: &str, cancel: &CancellationToken) -> Option<u64> {
        let req = self
            .client
            .authed(reqwest::Method::GET, endpoint)
            .ok()?
            .header("Range", "bytes=0-0")
            .header("Accept-Encoding", "identity");
        let resp = tokio::select! {
            _ = cancel.cancelled() => return None,
            r = req.send() => r.ok()?,
        };
        if let Some(total) = resp
            .headers()
            .get("content-range")
            .and_then(|v| v.to_str().ok())
            .and_then(|v| v.rsplit('/').next())
            .and_then(|v| v.trim().parse::<u64>().ok())
        {
            return Some(total);
        }
        if resp.status().as_u16() == 200 {
            return resp.content_length();
        }
        None
    }

    async fn download_sequential<F>(
        &self,
        endpoint: &str,
        part_path: &Path,
        transfer_id: &str,
        out_name: &str,
        cancel: &CancellationToken,
        emit: &Arc<F>,
    ) -> Result<u64, AppError>
    where
        F: Fn(TransferEvent) + Send + Sync + 'static,
    {
        let mut loaded = tokio::fs::metadata(part_path)
            .await
            .map(|m| m.len())
            .unwrap_or(0);
        let mut attempt = 0u32;
        loop {
            let mut req = self.client.authed(reqwest::Method::GET, endpoint)?;
            if loaded > 0 {
                req = req
                    .header("Range", format!("bytes={loaded}-"))
                    .header("Accept-Encoding", "identity");
            }
            let resp = tokio::select! {
                _ = cancel.cancelled() => return Err(AppError::Cancelled),
                r = req.send() => r?,
            };
            let status = resp.status().as_u16();
            if status == 401 {
                return Err(AppError::AuthRequired);
            }
            if status == 416 {
                return Ok(loaded);
            }
            if status == 200 && loaded > 0 {
                loaded = 0;
                let _ = tokio::fs::remove_file(part_path).await;
            }
            if !resp.status().is_success() {
                attempt += 1;
                if attempt >= DOWNLOAD_MAX_ATTEMPTS {
                    return Err(AppError::Api {
                        code: "download_error".into(),
                        description: format!("HTTP {status}"),
                        status,
                    });
                }
                tokio::time::sleep(std::time::Duration::from_millis(
                    400 * u64::from(attempt),
                ))
                .await;
                continue;
            }

            let file = tokio::fs::OpenOptions::new()
                .create(true)
                .append(true)
                .open(part_path)
                .await?;
            let mut writer = tokio::io::BufWriter::with_capacity(COPY_BUFFER, file);
            let mut last_emit = std::time::Instant::now();
            let stream_res: Result<bool, AppError> = async {
                let mut stream = resp.bytes_stream();
                loop {
                    let next = tokio::select! {
                        _ = cancel.cancelled() => return Err(AppError::Cancelled),
                        n = stream.next() => n,
                    };
                    match next {
                        None => return Ok(true),
                        Some(Ok(bytes)) => {
                            writer.write_all(&bytes).await?;
                            loaded += bytes.len() as u64;
                            if last_emit.elapsed().as_millis() as u64 >= PROGRESS_EMIT_INTERVAL_MS {
                                last_emit = std::time::Instant::now();
                                (emit.as_ref())(TransferEvent::Progress {
                                    id: transfer_id.into(),
                                    name: out_name.into(),
                                    kind: "download".into(),
                                    loaded,
                                    total: loaded,
                                });
                            }
                        }
                        Some(Err(_)) => return Ok(false),
                    }
                }
            }
            .await;
            writer.flush().await?;
            drop(writer);

            match stream_res {
                Ok(true) => return Ok(loaded),
                Ok(false) => {}
                Err(e) => return Err(e),
            }
            attempt += 1;
            if attempt >= DOWNLOAD_MAX_ATTEMPTS {
                return Err(AppError::Network(format!(
                    "Téléchargement interrompu après {attempt} tentatives"
                )));
            }
            tokio::time::sleep(std::time::Duration::from_millis(
                400 * u64::from(attempt),
            ))
            .await;
        }
    }

    async fn download_parallel<F>(
        &self,
        endpoint: &str,
        part_path: &Path,
        total: u64,
        transfer_id: &str,
        out_name: &str,
        cancel: &CancellationToken,
        emit: &Arc<F>,
    ) -> Result<(), AppError>
    where
        F: Fn(TransferEvent) + Send + Sync + 'static,
    {
        if total == 0 {
            return Err(AppError::Network("taille de téléchargement inconnue".into()));
        }
        let parts = (total / MIN_PART_SIZE).clamp(1, PARALLEL_DOWNLOAD_PARTS);
        if parts < 2 {
            return Err(AppError::Network("trop petit pour un découpage".into()));
        }
        let chunk = total.div_ceil(parts);
        let piece_path = |index: u64| part_path.with_extension(format!("liko-part{index}"));

        let piece_cancel = cancel.child_token();
        let loaded = Arc::new(AtomicU64::new(0));
        let last_emit = Arc::new(Mutex::new(std::time::Instant::now()));
        let mut tasks = tokio::task::JoinSet::new();

        for index in 0..parts {
            let start = index * chunk;
            if start >= total {
                break;
            }
            let end = (start + chunk).min(total) - 1;
            let client = self.client.clone();
            let endpoint = endpoint.to_string();
            let piece = piece_path(index);
            let cancel = piece_cancel.clone();
            let loaded = Arc::clone(&loaded);
            let emit = Arc::clone(emit);
            let last_emit = Arc::clone(&last_emit);
            let id = transfer_id.to_string();
            let name = out_name.to_string();
            tasks.spawn(async move {
                let expected = end - start + 1;
                let mut attempt = 0u32;
                loop {
                    attempt += 1;
                    let req = client
                        .authed(reqwest::Method::GET, &endpoint)?
                        .header("Range", format!("bytes={start}-{end}"))
                        .header("Accept-Encoding", "identity");
                    let resp = tokio::select! {
                        _ = cancel.cancelled() => return Err(AppError::Cancelled),
                        r = req.send() => r?,
                    };
                    let failure = if resp.status().as_u16() != 206 {
                        AppError::Network(format!(
                            "plage refusée (HTTP {})",
                            resp.status().as_u16()
                        ))
                    } else {
                        let file = tokio::fs::File::create(&piece).await?;
                        let mut writer = tokio::io::BufWriter::with_capacity(COPY_BUFFER, file);
                        let mut stream = resp.bytes_stream();
                        let stream_failure = loop {
                            let next = tokio::select! {
                                _ = cancel.cancelled() => return Err(AppError::Cancelled),
                                n = stream.next() => n,
                            };
                            match next {
                                None => break None,
                                Some(Ok(bytes)) => {
                                    if let Err(e) = writer.write_all(&bytes).await {
                                        break Some(AppError::from(e));
                                    }
                                    let done = loaded
                                        .fetch_add(bytes.len() as u64, Ordering::Relaxed)
                                        + bytes.len() as u64;
                                    let should_emit = {
                                        let mut guard =
                                            last_emit.lock().unwrap_or_else(|e| e.into_inner());
                                        if guard.elapsed().as_millis() as u64
                                            >= PROGRESS_EMIT_INTERVAL_MS
                                        {
                                            *guard = std::time::Instant::now();
                                            true
                                        } else {
                                            false
                                        }
                                    };
                                    if should_emit {
                                        (emit.as_ref())(TransferEvent::Progress {
                                            id: id.clone(),
                                            name: name.clone(),
                                            kind: "download".into(),
                                            loaded: done,
                                            total,
                                        });
                                    }
                                }
                                Some(Err(e)) => break Some(AppError::Network(e.to_string())),
                            }
                        };
                        if let Err(e) = writer.flush().await {
                            drop(writer);
                            return Err(AppError::from(e));
                        }
                        drop(writer);
                        match stream_failure {
                            Some(e) => e,
                            None => {
                                let actual = tokio::fs::metadata(&piece)
                                    .await
                                    .map(|m| m.len())
                                    .unwrap_or(0);
                                if actual == expected {
                                    return Ok(());
                                }
                                AppError::Network(format!(
                                    "plage incomplète ({actual}/{expected} octets)"
                                ))
                            }
                        }
                    };

                    if attempt >= DOWNLOAD_MAX_ATTEMPTS {
                        return Err(match failure {
                            AppError::Network(msg) => {
                                AppError::Network(format!("{msg} après {attempt} tentatives"))
                            }
                            other => other,
                        });
                    }
                    let written = tokio::fs::metadata(&piece)
                        .await
                        .map(|m| m.len())
                        .unwrap_or(0);
                    loaded.fetch_sub(written, Ordering::Relaxed);
                    tokio::time::sleep(std::time::Duration::from_millis(400 * u64::from(attempt)))
                        .await;
                }
            });
        }

        let mut failure: Option<AppError> = None;
        while let Some(joined) = tasks.join_next().await {
            match joined {
                Ok(Ok(())) => {}
                Ok(Err(AppError::Cancelled)) => {
                    piece_cancel.cancel();
                    failure = Some(AppError::Cancelled);
                }
                Ok(Err(e)) => {
                    piece_cancel.cancel();
                    if failure.is_none() {
                        failure = Some(e);
                    }
                }
                Err(e) => {
                    piece_cancel.cancel();
                    if failure.is_none() {
                        failure = Some(AppError::Network(e.to_string()));
                    }
                }
            }
        }

        if let Some(err) = failure {
            for index in 0..parts {
                let _ = tokio::fs::remove_file(piece_path(index)).await;
            }
            return Err(err);
        }

        let out = tokio::fs::File::create(part_path).await?;
        let mut writer = tokio::io::BufWriter::with_capacity(COPY_BUFFER, out);
        let mut buf = vec![0u8; COPY_BUFFER];
        for index in 0..parts {
            let piece = piece_path(index);
            let mut file = tokio::fs::File::open(&piece).await?;
            loop {
                let read = file.read(&mut buf).await?;
                if read == 0 {
                    break;
                }
                writer.write_all(&buf[..read]).await?;
            }
            writer.flush().await?;
            let _ = tokio::fs::remove_file(&piece).await;
        }
        Ok(())
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use wiremock::matchers::{method, path, query_param};
    use wiremock::{Mock, MockServer, ResponseTemplate};

    #[test]
    fn test_walk_folder_tree_includes_empty_dirs_bfs_order() {
        let dir = tempfile::tempdir().unwrap();
        let root = dir.path().join("project");
        std::fs::create_dir_all(root.join("empty_sub")).unwrap();
        std::fs::create_dir_all(root.join("sub")).unwrap();
        std::fs::write(root.join("sub").join("a.txt"), b"hello").unwrap();

        let entries = plan_local_tree(&[root]).unwrap();
        let dir_paths: Vec<String> = entries
            .iter()
            .filter_map(|e| match e {
                PlannedEntry::Dir { rel_path } => {
                    Some(rel_path.to_string_lossy().replace('\\', "/"))
                }
                _ => None,
            })
            .collect();
        assert_eq!(dir_paths[0], "project");
        assert!(dir_paths.contains(&"project/empty_sub".to_string()));
        assert!(dir_paths.contains(&"project/sub".to_string()));
        assert!(entries
            .iter()
            .any(|e| matches!(e, PlannedEntry::File { name, size: 5, .. } if name == "a.txt")));
    }

    #[test]
    fn test_upload_chunk_size_stays_within_api_bounds() {
        let chunks = |size: u64| size.div_ceil(upload_chunk_size(size) as u64);

        assert_eq!(upload_chunk_size(0), CHUNK_MIN_SIZE as usize);
        assert_eq!(upload_chunk_size(1024), CHUNK_MIN_SIZE as usize);
        assert_eq!(upload_chunk_size(5 * 1024 * 1024), CHUNK_MIN_SIZE as usize);

        let four_gib = 4 * 1024 * 1024 * 1024;
        let chunk = upload_chunk_size(four_gib);
        assert!((CHUNK_MIN_SIZE as usize..=CHUNK_MAX_SIZE as usize).contains(&chunk));
        assert!(chunks(four_gib) <= 201, "medium files target ~200 chunks");

        let hundred_gib = 100 * 1024 * 1024 * 1024;
        assert_eq!(upload_chunk_size(hundred_gib), CHUNK_MAX_SIZE as usize);
        assert!(chunks(hundred_gib) <= MAX_TOTAL_CHUNKS);

        let four_hundred_gib = 400 * 1024 * 1024 * 1024;
        assert_eq!(upload_chunk_size(four_hundred_gib), CHUNK_MAX_SIZE as usize);
        assert!(
            chunks(four_hundred_gib) <= MAX_TOTAL_CHUNKS,
            "announced total_chunks must stay under the documented 10 000 ceiling"
        );
    }

    #[tokio::test]
    async fn test_upload_selects_direct_under_10mib_and_session_over_10mib() {
        assert!(!should_use_session_upload(1024));
        assert!(!should_use_session_upload(DIRECT_UPLOAD_THRESHOLD));
        assert!(should_use_session_upload(DIRECT_UPLOAD_THRESHOLD + 1));

        let server = MockServer::start().await;
        Mock::given(method("POST"))
            .and(path("/3/drive/871043/upload"))
            .and(query_param("conflict", "rename"))
            .respond_with(ResponseTemplate::new(200).set_body_json(serde_json::json!({
                "result": "success",
                "data": { "id": 77, "name": "note.txt", "type": "file" }
            })))
            .expect(1)
            .mount(&server)
            .await;

        let dir = tempfile::tempdir().unwrap();
        let file = dir.path().join("note.txt");
        std::fs::write(&file, b"hi").unwrap();

        let client = Arc::new(KDriveClient::new(server.uri(), Some("tok".into())).unwrap());
        let mgr = TransferManager::new(client);
        mgr.upload_paths("tx-1".into(), vec![file], 1, "rename".into(), |_| {})
            .await
            .unwrap();
    }

    #[tokio::test]
    async fn test_cancel_token_aborts_active_transfer() {
        let server = MockServer::start().await;
        Mock::given(method("POST"))
            .and(path("/3/drive/871043/upload"))
            .respond_with(
                ResponseTemplate::new(200)
                    .set_delay(std::time::Duration::from_secs(5))
                    .set_body_json(serde_json::json!({
                        "result": "success",
                        "data": { "id": 78, "name": "slow.txt", "type": "file" }
                    })),
            )
            .mount(&server)
            .await;

        let dir = tempfile::tempdir().unwrap();
        let file = dir.path().join("slow.txt");
        std::fs::write(&file, b"slow").unwrap();

        let client = Arc::new(KDriveClient::new(server.uri(), Some("tok".into())).unwrap());
        let mgr = Arc::new(TransferManager::new(client));
        let mgr2 = mgr.clone();
        let handle = tokio::spawn(async move {
            mgr2.upload_paths("tx-cancel".into(), vec![file], 1, "rename".into(), |_| {})
                .await
        });
        tokio::time::sleep(std::time::Duration::from_millis(50)).await;
        assert!(mgr.cancel("tx-cancel"));
        let res = handle.await.unwrap();
        assert!(matches!(res, Err(AppError::Cancelled)));
    }

    #[test]
    fn test_sanitize_filename_windows_and_ntfs() {
        assert_eq!(sanitize_filename("CON"), "_CON");
        assert_eq!(sanitize_filename("nul.txt"), "_nul.txt");
        assert_eq!(sanitize_filename("a<b>c:d\"e|f?g*h.txt"), "a_b_c_d_e_f_g_h.txt");
        assert_eq!(sanitize_filename("trailing... "), "trailing");
        assert_eq!(sanitize_filename("../secret.pdf"), "secret.pdf");
    }

    #[tokio::test]
    async fn test_download_probes_size_then_streams_to_disk() {
        use wiremock::matchers::header;

        let server = MockServer::start().await;
        Mock::given(method("GET"))
            .and(path("/2/drive/871043/files/50/download"))
            .respond_with(ResponseTemplate::new(200).set_body_bytes(b"hello world".to_vec()))
            .mount(&server)
            .await;
        Mock::given(method("GET"))
            .and(path("/2/drive/871043/files/50/download"))
            .and(header("range", "bytes=0-0"))
            .respond_with(
                ResponseTemplate::new(206)
                    .insert_header("content-range", "bytes 0-0/11")
                    .set_body_bytes(b"h".to_vec()),
            )
            .mount(&server)
            .await;

        let client = Arc::new(KDriveClient::new(server.uri(), Some("tok".into())).unwrap());
        let mgr = TransferManager::new(client);
        let dir = tempfile::tempdir().unwrap();
        let events = Arc::new(std::sync::Mutex::new(Vec::new()));
        let sink = events.clone();
        let saved = mgr
            .download_items(
                "tx-dl".into(),
                vec![(50, "note.txt".into(), false)],
                dir.path().to_path_buf(),
                move |ev| sink.lock().unwrap().push(ev),
            )
            .await
            .unwrap();

        assert_eq!(std::fs::read(&saved).unwrap(), b"hello world");
        assert_eq!(saved.file_name().unwrap(), "note.txt");
        let started_total = events
            .lock()
            .unwrap()
            .iter()
            .find_map(|ev| match ev {
                TransferEvent::Started { total, .. } => Some(*total),
                _ => None,
            });
        assert_eq!(started_total, Some(11), "the probe must announce the size");
        assert!(!dir.path().join(".note.txt.liko-part").exists());
    }
}
