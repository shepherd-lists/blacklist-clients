-module(example).
-export([main/1]).

main(_Args) ->
    {ok, List} = shepherd_blacklist:start_link(), % defaults: arweave.net url, 5-min refresh

    Txid = <<"AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA">>,
    case shepherd_blacklist:contains(List, Txid) of
        true  -> io:format("block this txid: ~s~n", [Txid]);
        false -> io:format("dont block this txid: ~s~n", [Txid])
    end,
    shepherd_blacklist:stop(List),

    %% done real test. now positive test on the test-hashes list
    {ok, TestList} = shepherd_blacklist:start_link(#{
        url => shepherd_blacklist:hash_url(test),
        refresh_interval_ms => 0 % 0 means no auto-refresh
    }),

    TestTxid = <<"DHaCjxGfJfx_LEmRig2MRjG91NJh49CeZq8y7IrWXew">>, % positive test txid
    case shepherd_blacklist:contains(TestList, TestTxid) of
        true  -> io:format("~s: is in the test-hashes~n", [TestTxid]);
        false -> io:format("~s: is not in the test-hashes~n", [TestTxid])
    end,
    shepherd_blacklist:stop(TestList).
