use crate::error::AppError;
use std::path::PathBuf;
use std::sync::OnceLock;

const SERVICE: &str = "liko-kdrive";
const ACCOUNT: &str = "api-token";

static FALLBACK_DIR: OnceLock<PathBuf> = OnceLock::new();

pub fn set_fallback_dir(dir: PathBuf) {
    let _ = FALLBACK_DIR.set(dir);
}

fn fallback_path() -> Option<PathBuf> {
    FALLBACK_DIR.get().map(|d| d.join(".liko_token"))
}

fn validate_token(token: &str) -> Result<String, AppError> {
    let trimmed = token.trim();
    if trimmed.is_empty() {
        return Err(AppError::InvalidInput("Token cannot be empty".into()));
    }
    if trimmed.bytes().any(|b| b <= 0x1f || b == 0x7f) {
        return Err(AppError::InvalidInput(
            "Token contains invalid control characters".into(),
        ));
    }
    Ok(trimmed.to_string())
}

#[cfg(any(target_os = "windows", target_os = "ios", target_os = "macos"))]
fn entry() -> Result<keyring::Entry, AppError> {
    keyring::Entry::new(SERVICE, ACCOUNT).map_err(|e| AppError::Io(e.to_string()))
}

pub fn get_token() -> Result<Option<String>, AppError> {
    #[cfg(any(target_os = "windows", target_os = "ios", target_os = "macos"))]
    {
        match entry()?.get_password() {
            Ok(tok) => {
                let trimmed = tok.trim();
                if !trimmed.is_empty() {
                    return Ok(Some(trimmed.to_string()));
                }
            }
            Err(keyring::Error::NoEntry) => {}
            Err(_) => {}
        }
    }
    if let Some(p) = fallback_path() {
        if let Ok(raw) = std::fs::read_to_string(p) {
            let trimmed = raw.trim();
            if !trimmed.is_empty() {
                return Ok(Some(trimmed.to_string()));
            }
        }
    }
    Ok(None)
}

pub fn set_token(token: &str) -> Result<(), AppError> {
    let trimmed = validate_token(token)?;
    #[cfg(any(target_os = "windows", target_os = "ios", target_os = "macos"))]
    {
        if entry()?.set_password(&trimmed).is_ok() {
            return Ok(());
        }
    }
    if let Some(p) = fallback_path() {
        std::fs::write(p, trimmed)?;
        return Ok(());
    }
    Err(AppError::Io("Unable to store API token".into()))
}

pub fn delete_token() -> Result<(), AppError> {
    #[cfg(any(target_os = "windows", target_os = "ios", target_os = "macos"))]
    {
        let _ = entry().and_then(|e| {
            e.delete_credential()
                .or_else(|err| match err {
                    keyring::Error::NoEntry => Ok(()),
                    other => Err(other),
                })
                .map_err(|err| AppError::Io(err.to_string()))
        });
    }
    if let Some(p) = fallback_path() {
        let _ = std::fs::remove_file(p);
    }
    Ok(())
}
