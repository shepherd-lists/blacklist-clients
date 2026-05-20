%%% Pure functions: constants, txid → digest, binary search.
-module(shepherd_blacklist_core).

-export([entry_bytes/0, hash_url/1, txid_to_digest/1, binary_search/2]).

-define(ENTRY_BYTES, 32).

entry_bytes() -> ?ENTRY_BYTES.

hash_url(ario)    -> "https://hashes_shepherd.ar.io";
hash_url(arweave) -> "https://hashes_shepherd.arweave.net";
hash_url(test)    -> "https://test-hashes_shepherd.ar.io".

%% Lookup-side hash: base64url txid → decoded 32 bytes → SHA-256 once → 32-byte needle.
%% Mirrors the publisher's per-line transformation exactly.
-spec txid_to_digest(binary() | string()) -> binary().
txid_to_digest(Txid) when is_list(Txid) ->
    txid_to_digest(list_to_binary(Txid));
txid_to_digest(Txid) when is_binary(Txid) ->
    Raw = base64:decode(Txid, #{mode => urlsafe, padding => false}),
    case byte_size(Raw) of
        ?ENTRY_BYTES -> crypto:hash(sha256, Raw);
        Other -> error({invalid_txid, Txid, {decoded_bytes, Other}, {expected, ?ENTRY_BYTES}})
    end.

%% Binary search of a 32-byte-record sorted blob. Needle must be 32 bytes.
-spec binary_search(binary(), binary()) -> boolean().
binary_search(_Sorted, Needle) when byte_size(Needle) =/= ?ENTRY_BYTES ->
    error({bad_needle_length, byte_size(Needle), {expected, ?ENTRY_BYTES}});
binary_search(Sorted, Needle) ->
    bsearch(Sorted, Needle, 0, byte_size(Sorted) div ?ENTRY_BYTES).

bsearch(_Sorted, _Needle, Lo, Hi) when Lo >= Hi -> false;
bsearch(Sorted, Needle, Lo, Hi) ->
    Mid = (Lo + Hi) bsr 1,
    Record = binary:part(Sorted, Mid * ?ENTRY_BYTES, ?ENTRY_BYTES),
    if
        Record =:= Needle -> true;
        Record  <  Needle -> bsearch(Sorted, Needle, Mid + 1, Hi);
        true              -> bsearch(Sorted, Needle, Lo, Mid)
    end.
