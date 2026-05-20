# shepherd-blacklist-js

TypeScript client for Shepherd's hashed-blacklist blob. Fetches the sorted
SHA-256 digest list from the permaweb, keeps it in memory, and exposes binary
search lookup. Zero runtime dependencies; Node 24+ (built-in `fetch`).

## Install

```sh
npm i shepherd-blacklist-js
```

## Quick start

```ts
import { fetchHashedBlacklist } from 'shepherd-blacklist-js'

const list = await fetchHashedBlacklist() // downloads, validates, and (by default) auto-refreshes every 5 min
console.log(`loaded ${list.count} digests`)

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

Returns a `Promise<HashedBlacklist>`. The promise resolves once the blob has
been fetched, structurally validated (`length % 32 === 0`), and verified
against the response's `Content-Digest` header. Internal state lives in a
closure — no classes, no `this`.

```ts
interface FetchHashedBlacklistOptions {
  url?: string                 // default: HashUrl.ario
  refreshIntervalMs?: number   // default 5*60_000; pass 0 to disable
  fetchImpl?: typeof fetch     // for tests / custom transports
}

interface HashedBlacklist {
  refresh(): Promise<boolean>      // HEAD first; GET only if Content-Digest changed; true if blob replaced
  contains(txid: string): boolean  // base64url txid → sha256 → binarySearch
  readonly blob: Buffer            // 32-byte records concatenated, sorted
  readonly count: number           // blob.length / 32
  stop(): void                     // clears the refresh interval, if any
}
```

### Constants

| Export | Value |
|--------|-------|
| `ENTRY_BYTES` | `32` |
| `HashUrl.ario` | `https://hashes_shepherd.ar.io` (production) |
| `HashUrl.arweave` | `https://hashes_shepherd.arweave.net` |
| `HashUrl.test` | `https://test-hashes_shepherd.ar.io` (testing only) |

`HashUrl` is a convenience map of presets, not a closed set — `url` accepts
any string. See [Using your own gateway](../../README.md#using-your-own-gateway)
for the ArNS / `Content-Digest` caveats when pointing at a self-hosted gateway.

### Lower-level exports (rarely needed)

- `binarySearch(sorted: Buffer, needle: Buffer): boolean` — search a sorted
  32-byte-record blob you obtained out-of-band.
- `verifyBlobResponse(headers: Headers, body?: Buffer): string` — reads the
  `Content-Digest` from a Response (prefers the standard header, falls back
  to `x-arweave-tag-content-digest`); when `body` is supplied, also validates
  shape (non-empty, multiple of 32) and that `sha256(body)` matches the
  digest's `sha-256` component. Returns the normalized digest string.

## Refresh flow

1. `HEAD` the URL; read the response's `Content-Digest`.
2. If equal to the cached digest, return `false` (no body fetch).
3. Otherwise `GET`, validate shape, verify `Content-Digest`, and replace the
   in-memory blob.
4. `refresh()` throws if either HEAD or GET omits `Content-Digest`.

## Format contract

See [../../README.md](../../README.md). In short: concatenated 32-byte
SHA-256 records, sorted ascending. Lookup is `SHA-256(base64url_decode(txid))`
then binary search.

## Tests

```sh
npm test
```

Runs the `node:test` suite via `tsx`. Offline tests mock `fetch`;
`tests/live.spec.ts` hits `HashUrl.test` and requires network.

## Build

```sh
npm run build
```

Emits `dist/` via `tsc`. `npm publish` triggers the build automatically.
