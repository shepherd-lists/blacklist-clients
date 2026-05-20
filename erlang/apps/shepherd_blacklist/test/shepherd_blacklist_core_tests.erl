%%% Eunit tests for the pure functions in shepherd_blacklist_core.
-module(shepherd_blacklist_core_tests).
-include_lib("eunit/include/eunit.hrl").

-define(TXIDS, [
    <<"BNttzDav3jHVnNiV7nYbQv-GY0HQ-4XXsdkE5K9ylHQ">>,
    <<"AaZqu_uG0YsBe11rxnFhWZjxZmJ8zVqYxZCgmO5XbgQ">>,
    <<"_FmIo3rRr4WyaUSP_w1d9YMHrPJxAghw5gmcXdKrW8U">>
]).

txid_to_digest_roundtrip_test() ->
    lists:foreach(fun(Txid) ->
        Raw = base64:decode(Txid, #{mode => urlsafe, padding => false}),
        Expected = crypto:hash(sha256, Raw),
        ?assertEqual(Expected, shepherd_blacklist_core:txid_to_digest(Txid))
    end, ?TXIDS).

binary_search_hit_and_miss_test() ->
    Digests = [shepherd_blacklist_core:txid_to_digest(T) || T <- ?TXIDS],
    Blob = iolist_to_binary(lists:sort(Digests)),
    lists:foreach(fun(Txid) ->
        ?assert(shepherd_blacklist_core:binary_search(Blob, shepherd_blacklist_core:txid_to_digest(Txid)))
    end, ?TXIDS),
    Absent = shepherd_blacklist_core:txid_to_digest(<<"AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA">>),
    ?assertNot(shepherd_blacklist_core:binary_search(Blob, Absent)).
