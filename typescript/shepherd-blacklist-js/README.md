# shepherd-blacklist-js

TypeScript client for Shepherd's hashed-blacklist blob. Discovers the latest
published transaction via Arweave GraphQL, downloads the sorted SHA-256 digest
blob from a configurable gateway, keeps it in memory, and exposes binary
search lookup. Zero runtime dependencies; Node 24+ (built-in `fetch`).

## Install

```sh
npm i shepherd-blacklist-js
```

## Quick start

```ts
import { fetchHashedBlacklist } from 'shepherd-blacklist-js'

const list = await fetchHashedBlacklist() // discovers via GQL, downloads, validates, auto-refreshes every 5 min
console.log(`loaded ${list.count} digests from ${list.txid}`)

const txid = 'BNttzDav3jHVnNiV7nYbQv-GY0HQ-4XXsdkE5K9ylHQ'
if(list.contains(txid)){
  console.log('block txid', txid)
}else{
  console.log('dont block', txid)
}

// when finished:
list.stop()
```

## API

### `fetchHashedBlacklist(options?)`

Returns a `Promise<HashedBlacklist>`. The promise resolves once the latest
data-item txid has been discovered via GraphQL, the blob has been fetched from
the gateway, structurally validated (`length % 32 === 0`), and verified
against the `Content-Digest` Arweave tag returned by GraphQL. Internal state
lives in a closure — no classes, no `this`.

```ts
interface FetchHashedBlacklistOptions {
  listProfile?: 'production' | 'test'  // default: 'production'
  gqlUrl?: string                      // default: https://arweave.net/graphql
  gatewayBase?: string                 // default: https://arweave.net
  refreshIntervalMs?: number           // default 5*60_000; pass 0 to disable
  fetchImpl?: typeof fetch             // for tests / custom transports
}

interface HashedBlacklist {
  refresh(): Promise<boolean>      // re-runs GQL; GETs only if Content-Digest tag changed; true if blob replaced
  contains(txid: string): boolean  // base64url txid → sha256 → binarySearch
  readonly blob: Buffer            // 32-byte records concatenated, sorted
  readonly count: number           // blob.length / 32
  stop(): void                     // clears the refresh interval, if any
  readonly url: string             // current `${gatewayBase}/${txid}`
  readonly txid: string            // current data-item txid
}
```

`listProfile` selects which published list to look up:

| Profile | `App-Name` tag | `List-Name` tag |
|---|---|---|
| `production` (default) | `shepherd` | `hashes` |
| `test` | `shepherd-test` | `test-hashes` |

### Lower-level exports (rarely needed)

- `binarySearch(sorted: Buffer, needle: Buffer): boolean` — search a sorted
  32-byte-record blob you obtained out-of-band.
- `txidToDigest(txid: string): Buffer` — base64url decode → SHA-256, produces
  the 32-byte needle used for lookup.
- `verifyBlobDigest(digestTag: string, body: Buffer): string` — validates blob
  shape (non-empty, multiple of 32) and that `sha256(body)` matches the
  `sha-256` component of an RFC 9530 digest string. Throws on mismatch.
- `ENTRY_BYTES` — `32`.

## Refresh flow

1. POST the GraphQL query for the configured profile.
2. Compare the returned `Content-Digest` tag against the cached digest.
3. If equal, return `false` (no gateway fetch).
4. Otherwise GET `${gatewayBase}/${txid}`, verify `sha256(body)` matches the
   tag, and replace the in-memory blob.

Integrity is verified against the `Content-Digest` **Arweave tag** returned by
GraphQL, not against HTTP response headers. Gateways may not surface
`Content-Digest` reliably when fetching by raw txid, so the tag is the source
of truth.

## Format contract

See [../../README.md](../../README.md). In short: concatenated 32-byte
SHA-256 records, sorted ascending. Lookup is `SHA-256(base64url_decode(txid))`
then binary search.

## Tests

```sh
npm test
```

Runs the `node:test` suite via `tsx`. Offline tests mock `fetch`;
`tests/live.spec.ts` hits `arweave.net/graphql` + gateway and requires
network.

## Build

```sh
npm run build
```

Emits `dist/` via `tsc`. `npm publish` triggers the build automatically.
