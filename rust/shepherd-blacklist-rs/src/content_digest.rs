use base64::Engine;
use base64::engine::general_purpose::STANDARD;
use regex::Regex;
use reqwest::header::HeaderMap;
use sha2::{Digest, Sha256};
use std::sync::OnceLock;

use crate::{BlacklistError, core::ENTRY_BYTES};

fn sha256_digest_re() -> &'static Regex {
    static RE: OnceLock<Regex> = OnceLock::new();
    RE.get_or_init(|| Regex::new(r"sha-256=:([A-Za-z0-9+/=]+):").unwrap())
}

/// Read the Content-Digest from response headers (preferring the standard header,
/// falling back to ario gateway's `x-arweave-tag-content-digest`). When `body`
/// is supplied, also validate its shape (non-empty, multiple of 32 bytes) and
/// verify sha256(body) matches the digest's sha-256 component.
///
/// Returns the normalized digest string. Errors on missing header, malformed
/// digest, bad blob shape, or hash mismatch.
pub fn verify_blob_response(headers: &HeaderMap, body: Option<&[u8]>) -> Result<String, BlacklistError> {
    let digest = headers
        .get("content-digest")
        .or_else(|| headers.get("x-arweave-tag-content-digest"))
        .and_then(|v| v.to_str().ok())
        .map(|s| s.trim().to_string())
        .filter(|s| !s.is_empty())
        .ok_or(BlacklistError::DigestHeaderMissing)?;

    if let Some(body) = body {
        if body.is_empty() {
            return Err(BlacklistError::EmptyBlob);
        }
        if body.len() % ENTRY_BYTES != 0 {
            return Err(BlacklistError::BadBlobLength { len: body.len(), entry: ENTRY_BYTES });
        }
        let caps = sha256_digest_re()
            .captures(&digest)
            .ok_or_else(|| BlacklistError::DigestSha256Missing(digest.clone()))?;
        let expected = caps.get(1).unwrap().as_str().to_string();
        let mut hasher = Sha256::new();
        hasher.update(body);
        let actual = STANDARD.encode(hasher.finalize());
        if expected != actual {
            return Err(BlacklistError::DigestMismatch { expected, actual });
        }
    }

    Ok(digest)
}
