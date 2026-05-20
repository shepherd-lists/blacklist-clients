%%% Content-Digest header verification (RFC 9530 sha-256=:<base64>:).
-module(shepherd_blacklist_digest).

-export([verify_blob_response/1, verify_blob_response/2]).

-define(ENTRY_BYTES, 32).
-define(SHA256_RE, "sha-256=:([A-Za-z0-9+/=]+):").

%% HEAD path: read digest header only.
-spec verify_blob_response([{string(), string()}]) -> binary().
verify_blob_response(Headers) ->
    verify_blob_response(Headers, undefined).

%% GET path: also verify body shape + sha256 match.
-spec verify_blob_response([{string(), string()}], binary() | undefined) -> binary().
verify_blob_response(Headers, Body) ->
    Digest = case header(Headers, "content-digest") of
                 undefined -> header(Headers, "x-arweave-tag-content-digest");
                 D -> D
             end,
    case Digest of
        undefined -> error(digest_header_missing);
        _ -> ok
    end,
    Trimmed = trim(Digest),
    case Trimmed of
        <<>> -> error(digest_header_missing);
        _ -> ok
    end,
    case Body of
        undefined ->
            Trimmed;
        Body when byte_size(Body) =:= 0 ->
            error(empty_blob);
        Body when byte_size(Body) rem ?ENTRY_BYTES =/= 0 ->
            error({bad_blob_length, byte_size(Body), {entry, ?ENTRY_BYTES}});
        Body ->
            case re:run(Trimmed, ?SHA256_RE, [{capture, all_but_first, binary}]) of
                {match, [Expected]} ->
                    Actual = base64:encode(crypto:hash(sha256, Body)),
                    case Expected =:= Actual of
                        true -> Trimmed;
                        false -> error({digest_mismatch, {expected, Expected}, {actual, Actual}})
                    end;
                nomatch ->
                    error({digest_sha256_missing, Trimmed})
            end
    end.

%% Case-insensitive header lookup; httpc returns lowercased keys but be defensive.
header(Headers, Key) ->
    LKey = string:to_lower(Key),
    case lists:dropwhile(fun({K, _}) -> string:to_lower(K) =/= LKey end, Headers) of
        [{_, V} | _] -> list_to_binary(V);
        [] -> undefined
    end.

trim(B) when is_binary(B) ->
    list_to_binary(string:trim(binary_to_list(B))).
