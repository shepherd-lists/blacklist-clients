# shepherd-blacklist-rs

Rust client for Shepherd's hashed-blacklist blob. Fetches the sorted SHA-256
digest list from the permaweb, keeps it in memory, and exposes binary search
lookup. Uses `reqwest` (rustls) and `tokio`.

## Add to your project

```toml
[dependencies]
shepherd-blacklist-rs = { path = "path/to/shepherd-blacklist-rs" }
tokio = { version = "1", features = ["rt-multi-thread", "macros"] }
```

## Quick start

```rust
use shepherd_blacklist_rs::{FetchHashedBlacklistOptions, fetch_hashed_blacklist};

#[tokio::main]
async fn main() -> Result<(), Box<dyn std::error::Error>> {
    let list = fetch_hashed_blacklist(FetchHashedBlacklistOptions::default()).await?;

    let txid = "BNttzDav3jHVnNiV7nYbQv-GY0HQ-4XXsdkE5K9ylHQ";
     if list.contains(txid).await? {
        println!("block this txid: {txid}");
    } else {
        println!("dont block this txid: {txid}");
    }

    list.stop(); // stops the auto-refresh task
    Ok(())
}
```

## API

### `fetch_hashed_blacklist(options) -> Result<Arc<HashedBlacklist>, BlacklistError>`

Async. Resolves once the blob has been fetched, structurally validated
(`len % 32 == 0`), and verified against the response's `Content-Digest`
header.

```rust
pub struct FetchHashedBlacklistOptions {
    pub url: String,                   // default: HashUrl::ARIO
    pub refresh_interval: Duration,    // default 5 min; Duration::ZERO disables
}

impl HashedBlacklist {
    pub async fn refresh(&self) -> Result<bool, BlacklistError>;   // HEAD first; GET only if Content-Digest changed
    pub async fn contains(&self, txid: &str) -> Result<bool, BlacklistError>;
    pub async fn blob(&self) -> Bytes;                             // 32-byte records concatenated, sorted
    pub async fn count(&self) -> usize;                            // blob.len() / 32
    pub fn url(&self) -> &str;
    pub fn stop(&self);                                            // aborts the refresh task
}
```

Dropping the handle also stops the refresh task.

### Constants

| Item | Value |
|---|---|
| `ENTRY_BYTES` | `32` |
| `HashUrl::ARIO` | `https://hashes_shepherd.ar.io` (production) |
| `HashUrl::ARWEAVE` | `https://hashes_shepherd.arweave.net` |
| `HashUrl::TEST` | `https://test-hashes_shepherd.ar.io` (testing only) |

`HashUrl` is a namespace of `&'static str` presets, not an enum — `url`
accepts any `String`. See
[Using your own gateway](../../README.md#using-your-own-gateway) for the
ArNS / `Content-Digest` caveats when pointing at a self-hosted gateway.

### Lower-level exports (rarely needed)

- `binary_search(sorted: &[u8], needle: &[u8]) -> Result<bool, BlacklistError>` —
  search a sorted 32-byte-record blob you obtained out-of-band.
- `txid_to_digest(txid: &str) -> Result<[u8; 32], BlacklistError>` — base64url
  decode and SHA-256 once.
- `verify_blob_response(headers: &HeaderMap, body: Option<&[u8]>) -> Result<String, BlacklistError>` —
  reads `Content-Digest` (with `x-arweave-tag-content-digest` fallback); when
  `body` is supplied, validates shape and that `sha256(body)` matches the
  digest's `sha-256` component.

## Refresh flow

1. `HEAD` the URL; read the response's `Content-Digest`.
2. If equal to the cached digest, return `false` (no body fetch).
3. Otherwise `GET`, validate shape, verify `Content-Digest`, and replace the
   in-memory blob.

## Format contract

See [../../README.md](../../README.md). In short: concatenated 32-byte
SHA-256 records, sorted ascending. Lookup is `SHA-256(base64url_decode(txid))`
then binary search.

## Tests

```sh
cargo test
```

Unit tests in `src/core.rs` cover the pure functions. `tests/live.rs` hits
`HashUrl::TEST` and requires network.
