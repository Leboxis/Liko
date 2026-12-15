use liko_core::api::client::KDriveClient;
use liko_core::cache::db::CacheDb;
use liko_core::proxy::MediaProxy;
use liko_core::thumbs::ThumbCache;
use liko_core::transfers::TransferManager;
use std::sync::Arc;
use tokio::sync::Semaphore;

pub struct AppState {
    pub client: Arc<KDriveClient>,
    pub db: Arc<CacheDb>,
    pub thumbs: Arc<ThumbCache>,
    pub proxy: Arc<MediaProxy>,
    pub transfers: Arc<TransferManager>,
    pub local_thumb_sem: Arc<Semaphore>,
}
