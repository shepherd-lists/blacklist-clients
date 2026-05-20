# shepherd_blacklist

Erlang/OTP client for Shepherd's hashed-blacklist blob. Fetches the sorted
SHA-256 digest list from the permaweb, keeps it in memory as a `gen_server`,
and exposes binary search lookup. Zero external dependencies — uses
stdlib `crypto`, `inets`/`httpc`, `ssl`, and `public_key`.

Requires OTP 25+ (for `base64:decode/2` with `urlsafe` mode and
`public_key:cacerts_get/0`).

## Add to your project

`rebar.config`:

```erlang
{deps, [{shepherd_blacklist, {git, "...", {branch, "main"}}}]}.
```

In this repo it's consumed directly as a sibling app in a rebar3 umbrella
project — see [`../../`](../..) for the top-level `rebar.config` and
[`../example/`](../example) for usage.

## Quick start

```erlang
{ok, List} = shepherd_blacklist:start_link(), % defaults: ario url, 5-min refresh
io:format("loaded ~p digests~n", [shepherd_blacklist:count(List)]),

Txid = <<"BNttzDav3jHVnNiV7nYbQv-GY0HQ-4XXsdkE5K9ylHQ">>,
io:format("~s~n", [case shepherd_blacklist:contains(List, Txid) of
    true  -> "blocked";
    false -> "not blocked"
end]),

shepherd_blacklist:stop(List).
```

## API

### `shepherd_blacklist:start_link(Opts) -> {ok, Pid} | {error, Reason}`

Starts a `gen_server` that performs the initial fetch synchronously
(structurally validates `byte_size(Blob) rem 32 =:= 0` and verifies the
response `Content-Digest`). Returns only once the blob is loaded.

```erlang
Opts :: #{
    url => string(),               % default: shepherd_blacklist:hash_url(ario)
    refresh_interval_ms => non_neg_integer()  % default 300_000; 0 disables
}.
```

| Function | Returns |
|---|---|
| `contains(Pid, Txid)` | `boolean()` — base64url txid → sha256 → binary search |
| `refresh(Pid)` | `{ok, changed \| unchanged} \| {error, term()}` — HEAD first; GET only if Content-Digest changed |
| `blob(Pid)` | `binary()` — 32-byte records concatenated, sorted |
| `count(Pid)` | `non_neg_integer()` — `byte_size(blob) div 32` |
| `url(Pid)` | `string()` |
| `stop(Pid)` | `ok` — stops the gen_server and cancels the refresh timer |

### URL constants

`shepherd_blacklist:hash_url(ario | arweave | test)` returns the
corresponding URL string.

| Atom | URL |
|---|---|
| `ario` | `https://hashes_shepherd.ar.io` (production) |
| `arweave` | `https://hashes_shepherd.arweave.net` |
| `test` | `https://test-hashes_shepherd.ar.io` (testing only) |

`hash_url/1` is a convenience lookup over three known presets — the `url` opt
accepts any `string()`. See
[Using your own gateway](../../../README.md#using-your-own-gateway) for the
ArNS / `Content-Digest` caveats when pointing at a self-hosted gateway.

### Lower-level modules (rarely needed)

- `shepherd_blacklist_core:txid_to_digest/1` — base64url decode + SHA-256 once.
- `shepherd_blacklist_core:binary_search/2` — search a sorted 32-byte-record
  blob you obtained out-of-band.
- `shepherd_blacklist_digest:verify_blob_response/1,2` — read `Content-Digest`
  (with `x-arweave-tag-content-digest` fallback); with body, validates shape
  and that `sha256(body)` matches the digest's `sha-256` component.

## Format contract

See [../../README.md](../../README.md). In short: concatenated 32-byte
SHA-256 records, sorted ascending. Lookup is `SHA-256(base64url_decode(txid))`
then binary search.

## Tests

From the umbrella root (`erlang/`):

```sh
rebar3 eunit   # pure-function unit tests in shepherd_blacklist_core_tests
rebar3 ct      # live integration tests against HashUrl::TEST (requires network)
```
