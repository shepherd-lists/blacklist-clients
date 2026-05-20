# Erlang example clients

A rebar3 **umbrella project** holding two sibling apps:

- [`apps/shepherd_blacklist/`](apps/shepherd_blacklist) — the library
  (`gen_server` + pure modules).
- [`apps/example/`](apps/example) — a minimal escript that uses it.

## Build and run the example

```sh
rebar3 escriptize
_build/default/bin/example
```

## Tests

```sh
rebar3 eunit   # pure-function unit tests
rebar3 ct      # live integration tests against HashUrl::TEST (requires network)
```

## Requirements

- Erlang/OTP 25+ (for `base64:decode/2` urlsafe mode and `public_key:cacerts_get/0`)
- rebar3
