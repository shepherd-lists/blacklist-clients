use base64::Engine;
use base64::engine::general_purpose::URL_SAFE_NO_PAD;
use sha2::{Digest, Sha256};

use crate::BlacklistError;

pub const ENTRY_BYTES: usize = 32;

pub struct HashUrl;
impl HashUrl {
    pub const ARIO: &'static str = "https://hashes_shepherd.ar.io";
    pub const ARWEAVE: &'static str = "https://hashes_shepherd.arweave.net";
    pub const TEST: &'static str = "https://test-hashes_shepherd.ar.io";
}

/// Lookup-side hash: base64url txid → decoded 32 bytes → SHA-256 once → 32-byte needle.
/// Mirrors the publisher's per-line transformation exactly.
pub fn txid_to_digest(txid: &str) -> Result<[u8; ENTRY_BYTES], BlacklistError> {
    let raw = URL_SAFE_NO_PAD
        .decode(txid.as_bytes())
        .map_err(|_| BlacklistError::InvalidTxid { txid: txid.to_string(), got: 0, expected: ENTRY_BYTES })?;
    if raw.len() != ENTRY_BYTES {
        return Err(BlacklistError::InvalidTxid { txid: txid.to_string(), got: raw.len(), expected: ENTRY_BYTES });
    }
    let mut hasher = Sha256::new();
    hasher.update(&raw);
    Ok(hasher.finalize().into())
}

/// Binary search of a 32-byte-record sorted blob. `needle` must be 32 bytes.
pub fn binary_search(sorted: &[u8], needle: &[u8]) -> Result<bool, BlacklistError> {
    if needle.len() != ENTRY_BYTES {
        return Err(BlacklistError::BadNeedleLength { got: needle.len(), expected: ENTRY_BYTES });
    }
    let mut lo = 0usize;
    let mut hi = sorted.len() / ENTRY_BYTES;
    while lo < hi {
        let mid = (lo + hi) >> 1;
        let start = mid * ENTRY_BYTES;
        let record = &sorted[start..start + ENTRY_BYTES];
        match record.cmp(needle) {
            std::cmp::Ordering::Equal => return Ok(true),
            std::cmp::Ordering::Less => lo = mid + 1,
            std::cmp::Ordering::Greater => hi = mid,
        }
    }
    Ok(false)
}
