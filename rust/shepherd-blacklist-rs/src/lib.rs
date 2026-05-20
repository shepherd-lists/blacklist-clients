mod core;
mod content_digest;
mod fetch;

pub use core::{ENTRY_BYTES, HashUrl, binary_search, txid_to_digest};
pub use content_digest::verify_blob_response;
pub use fetch::{FetchHashedBlacklistOptions, HashedBlacklist, fetch_hashed_blacklist};

#[derive(Debug, thiserror::Error)]
pub enum BlacklistError {
    #[error("invalid base64url txid (decoded {got} bytes, expected {expected}): {txid:?}")]
    InvalidTxid { txid: String, got: usize, expected: usize },
    #[error("needle must be {expected} bytes (got {got})")]
    BadNeedleLength { got: usize, expected: usize },
    #[error("Content-Digest header missing from response")]
    DigestHeaderMissing,
    #[error("Content-Digest header missing sha-256 component: {0}")]
    DigestSha256Missing(String),
    #[error("blob is empty")]
    EmptyBlob,
    #[error("blob length {len} is not a multiple of {entry}")]
    BadBlobLength { len: usize, entry: usize },
    #[error("Content-Digest mismatch: expected sha-256={expected} but body hashes to {actual}")]
    DigestMismatch { expected: String, actual: String },
    #[error("HTTP request failed: {0}")]
    Http(#[from] reqwest::Error),
    #[error("{method} {url} failed {status}")]
    HttpStatus { method: &'static str, url: String, status: reqwest::StatusCode },
}
