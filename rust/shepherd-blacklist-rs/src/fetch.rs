use bytes::Bytes;
use std::sync::Arc;
use std::time::Duration;
use tokio::sync::RwLock;
use tokio::task::JoinHandle;

use crate::content_digest::verify_blob_response;
use crate::core::{ENTRY_BYTES, HashUrl, binary_search, txid_to_digest};
use crate::BlacklistError;

pub struct FetchHashedBlacklistOptions {
    pub url: String,
    pub refresh_interval: Duration,
}

impl Default for FetchHashedBlacklistOptions {
    fn default() -> Self {
        Self {
            url: HashUrl::ARWEAVE.to_string(),
            refresh_interval: Duration::from_secs(5 * 60),
        }
    }
}

struct Inner {
    blob: Bytes,
    content_digest: String,
}

pub struct HashedBlacklist {
    url: String,
    inner: Arc<RwLock<Inner>>,
    client: reqwest::Client,
    refresh_task: std::sync::Mutex<Option<JoinHandle<()>>>,
}

impl HashedBlacklist {
    pub fn url(&self) -> &str {
        &self.url
    }

    /// Number of 32-byte records currently in the blob.
    pub async fn count(&self) -> usize {
        self.inner.read().await.blob.len() / ENTRY_BYTES
    }

    /// Snapshot of the current blob.
    pub async fn blob(&self) -> Bytes {
        self.inner.read().await.blob.clone()
    }

    pub async fn contains(&self, txid: &str) -> Result<bool, BlacklistError> {
        let needle = txid_to_digest(txid)?;
        let guard = self.inner.read().await;
        binary_search(&guard.blob, &needle)
    }

    /// HEAD the source; if its digest matches the cached one, return false.
    /// Otherwise download the new body and return true.
    pub async fn refresh(&self) -> Result<bool, BlacklistError> {
        let head = self.client.head(&self.url).send().await?;
        if !head.status().is_success() {
            return Err(BlacklistError::HttpStatus { method: "HEAD", url: self.url.clone(), status: head.status() });
        }
        let head_digest = verify_blob_response(head.headers(), None)?;
        {
            let guard = self.inner.read().await;
            if head_digest == guard.content_digest {
                return Ok(false);
            }
        }
        download_and_store(&self.client, &self.url, &self.inner).await?;
        Ok(true)
    }

    /// Cancel the background refresh task, if one is running.
    pub fn stop(&self) {
        if let Some(handle) = self.refresh_task.lock().unwrap().take() {
            handle.abort();
        }
    }
}

impl Drop for HashedBlacklist {
    fn drop(&mut self) {
        self.stop();
    }
}

async fn download_and_store(
    client: &reqwest::Client,
    url: &str,
    inner: &Arc<RwLock<Inner>>,
) -> Result<(), BlacklistError> {
    let res = client.get(url).send().await?;
    if !res.status().is_success() {
        return Err(BlacklistError::HttpStatus { method: "GET", url: url.to_string(), status: res.status() });
    }
    let headers = res.headers().clone();
    let body = res.bytes().await?;
    let digest = verify_blob_response(&headers, Some(&body))?;
    let mut guard = inner.write().await;
    guard.blob = body;
    guard.content_digest = digest;
    Ok(())
}

/// Fetch the sorted SHA-256 digest blob and return a ready-to-use handle.
/// The blob is in memory by the time this returns, so `contains` is fast.
/// If `refresh_interval` is non-zero, a background task re-checks the source
/// on that interval until `stop()` is called (or the handle is dropped).
pub async fn fetch_hashed_blacklist(
    options: FetchHashedBlacklistOptions,
) -> Result<Arc<HashedBlacklist>, BlacklistError> {
    let client = reqwest::Client::new();
    let inner = Arc::new(RwLock::new(Inner { blob: Bytes::new(), content_digest: String::new() }));

    download_and_store(&client, &options.url, &inner).await?;

    let handle = Arc::new(HashedBlacklist {
        url: options.url.clone(),
        inner: inner.clone(),
        client: client.clone(),
        refresh_task: std::sync::Mutex::new(None),
    });

    if !options.refresh_interval.is_zero() {
        let weak = Arc::downgrade(&handle);
        let task = tokio::spawn(async move {
            let mut ticker = tokio::time::interval(options.refresh_interval);
            ticker.tick().await; // discard the immediate first tick
            loop {
                ticker.tick().await;
                let Some(h) = weak.upgrade() else { break };
                if let Err(e) = h.refresh().await {
                    eprintln!("shepherd-blacklist-rs refresh failed: {e}");
                }
            }
        });
        *handle.refresh_task.lock().unwrap() = Some(task);
    }

    Ok(handle)
}
