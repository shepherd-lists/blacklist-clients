# blacklist-clients

Example clients for consuming Shepherd's **hashed blacklist** — the sorted
SHA-256 digest blob published to the permaweb.

- **Production:** `https://hashes_shepherd.arweave.net`
- **Testing:** `https://test-hashes_shepherd.arweave.net`

## Overview

Shepherd maintains a list of Arweave transaction ids that nodes should not
store or serve. Instead of publishing those ids in the clear, the publisher
emits a **hashed** form: each txid is base64url-decoded to its raw 32 bytes,
then SHA-256'd once. The result is the same size as the raw id (also 32 bytes)
— hashing is for **obscurity**, not compression. The published blob is those
digests concatenated and sorted, so a client can check membership without
exposing a readable inventory of blocked ids.

A client library typically:

1. **Fetches** the blob over HTTPS from the URL above.
2. **Verifies** it against the response `Content-Digest` header.
3. **Keeps** it in memory and answers `contains(txid)` with a binary search
   (decode → SHA-256 → search).
4. **Refreshes** periodically via `HEAD` (re-download only when the digest
   changes).

Wire-format details follow; skip to [Languages](#languages) for a ready-made
client in your stack.

> **Note!**
> You don't really need to concern yourself with the following description,
> it's all encapsulated within your language's client library 
> Feel free to skip to the [example usage in your desired language](#languages) below.

## Format contract

The list is a single binary blob with no header and no trailer:

- Fixed **32-byte records**, no separators.
- Each record is `SHA-256(base64url_decode(txid))` — the publisher decodes the
  Arweave transaction id and hashes the raw 32 bytes once.
- Records are sorted ascending by lexicographic byte order
  (`Buffer.compare` / `memcmp`).

## Lookup recipe

Given a base64url Arweave txid string:

1. **Decode** the base64url to its raw 32 bytes.
2. **SHA-256** those bytes (once) — the result is the 32-byte needle.
3. **Binary search** the sorted blob for the needle.

Never hash the base64url string itself. See language's example folder for usage.

## Integrity

The publisher signs each data-item with a `Content-Digest:
sha-256=:<base64>:` tag (RFC 9530). Gateways should surface this on HTTP
responses as a `Content-Digest` header. Clients should verify the response
body against this digest before trusting the blob.

## Languages

### Typescript/Javascript

- [typescript/shepherd-blacklist-js/](typescript/shepherd-blacklist-js/) —
  publishable npm package; pure functions plus a `fetchHashedBlacklist`
  factory with HEAD-based refresh.
- [typescript/example/](typescript/example/) — minimal load + lookup
  script consuming the library via `file:` dependency.

### Rust

- [rust/shepherd-blacklist-rs/](rust/shepherd-blacklist-rs/) — cargo lib
  crate; pure functions plus a `fetch_hashed_blacklist` async factory with
  HEAD-based refresh.
- [rust/example/](rust/example/) — minimal load + lookup binary consuming
  the lib via a path dependency.

### Erlang

A rebar3 [umbrella project](erlang/) with two sibling apps:

- [erlang/apps/shepherd_blacklist/](erlang/apps/shepherd_blacklist/) —
  the library: pure modules plus a `gen_server` holding the in-memory
  blob with HEAD-based refresh. Zero external deps (stdlib `httpc` /
  `crypto`).
- [erlang/apps/example/](erlang/apps/example/) — minimal escript that
  uses the library.
