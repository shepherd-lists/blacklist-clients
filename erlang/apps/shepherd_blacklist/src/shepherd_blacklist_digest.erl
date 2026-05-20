%%% Content-Digest header verification (RFC 9530 sha-256=:<base64>:).
-module(shepherd_blacklist_digest).

-include("shepherd_blacklist.hrl").

-export([verify_blob_response/1, verify_blob_response/2]).

-define(SHA256_RE, "sha-256=:([A-Za-z0-9+/=]+):").

-type headers() :: [{string(), string()}].
-type result()  :: {ok, binary()} | {error, term()}.

%% HEAD path: read digest header only.
-spec verify_blob_response(headers()) -> result().
verify_blob_response(Headers) ->
    verify_blob_response(Headers, undefined).

%% GET path: also verify body shape + sha256 match.
-spec verify_blob_response(headers(), binary() | undefined) -> result().
verify_blob_response(Headers, Body) ->
    case read_digest(Headers) of
        {error, _} = E -> E;
        {ok, Digest} when Body =:= undefined -> {ok, Digest};
        {ok, Digest} -> verify_body(Digest, Body)
    end.

%% httpc lowercases header names, so we can look them up directly.
read_digest(Headers) ->
    Raw = case proplists:get_value("content-digest", Headers) of
              undefined -> proplists:get_value("x-arweave-tag-content-digest", Headers);
              V -> V
          end,
    case Raw of
        undefined -> {error, digest_header_missing};
        _ ->
            case string:trim(Raw) of
                ""      -> {error, digest_header_missing};
                Trimmed -> {ok, list_to_binary(Trimmed)}
            end
    end.

verify_body(_Digest, <<>>) ->
    {error, empty_blob};
verify_body(_Digest, Body) when byte_size(Body) rem ?ENTRY_BYTES =/= 0 ->
    {error, {bad_blob_length, byte_size(Body), {entry, ?ENTRY_BYTES}}};
verify_body(Digest, Body) ->
    case re:run(Digest, ?SHA256_RE, [{capture, all_but_first, binary}]) of
        nomatch -> {error, {digest_sha256_missing, Digest}};
        {match, [Expected]} ->
            Actual = base64:encode(crypto:hash(sha256, Body)),
            case Expected =:= Actual of
                true  -> {ok, Digest};
                false -> {error, {digest_mismatch, {expected, Expected}, {actual, Actual}}}
            end
    end.
