# client-hashes-examples

Example clients for consuming Shepherd's **hashed blacklist** — the sorted
SHA-256 digest blob published to the permaweb under the `hashes` ArNS
undername.

- **Production:** `ar://hashes_shepherd`
- **Testing:** `ar://test-hashes_shepherd`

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
sha-256=:<base64>:` tag (RFC 9530). Gateways may surface this on HTTP
responses as either `Content-Digest` or `X-Arweave-Tag-Content-Digest` — the
TypeScript client checks both. Clients should verify the response body
against this digest before trusting the blob.

## Languages

### Typescript/Javascript

- [typescript/shepherd-hashed-blacklist/](typescript/shepherd-hashed-blacklist/) —
  publishable npm package; pure functions plus a `createHashedBlacklist`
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
