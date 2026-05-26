# blacklist-clients

Example clients for consuming Shepherd's **hashed blacklist** — the sorted
SHA-256 digest blob published to the permaweb as Arweave data-items tagged
with `App-Name: shepherd` / `List-Name: hashes` (production) or
`App-Name: shepherd-test` / `List-Name: test-hashes` (testing). The
TypeScript client discovers the latest data-item via GraphQL; the Rust and
Erlang clients still take an explicit URL.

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
sha-256=:<base64>:` Arweave tag (RFC 9530). The TypeScript client reads this
tag from the GraphQL response and verifies `sha256(body)` against it after
downloading from the gateway. Other clients should do the same — verify the
body against the tag, not against HTTP response headers, which gateways may
not surface reliably when fetching by raw txid.

## Discovery and gateways

The TypeScript client discovers the latest data-item txid by querying
`https://arweave.net/graphql` (configurable) for the most recent transaction
tagged with the right `App-Name` + `List-Name`, then fetches
`${gatewayBase}/${txid}` (default `https://arweave.net/<txid>`). Both the
GraphQL endpoint and the gateway base are configurable so you can point at
your own infrastructure.

```ts
// typescript — default production list, custom gateway
await fetchHashedBlacklist({ gatewayBase: 'https://my-gateway.example' })

// typescript — test list, custom GraphQL endpoint
await fetchHashedBlacklist({
  listProfile: 'test',
  gqlUrl: 'https://my-gateway.example/graphql',
})
```

The Rust and Erlang clients still accept an explicit URL (the legacy ArNS
flow). When self-hosting their data source you'll need to either run an ar.io
gateway with ArNS enabled, or resolve the current data-item txid out of band
and point the client at `https://my-gateway.example/<txid>` directly.

```rust
// rust
fetch_hashed_blacklist(FetchHashedBlacklistOptions {
    url: "https://my-gateway.example/<txid>".to_string(),
    ..Default::default()
}).await?;
```
```erlang
%% erlang
shepherd_blacklist:start_link(#{url => "https://my-gateway.example/<txid>"}).
```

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
