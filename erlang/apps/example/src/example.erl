-module(example).
-export([main/1]).

main(_Args) ->
    {ok, List} = shepherd_blacklist:start_link(), % defaults: ario url, 5-min refresh
    io:format("loaded ~p digests from ~s~n",
              [shepherd_blacklist:count(List), shepherd_blacklist:url(List)]),

    Txid = <<"AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA">>,
    case shepherd_blacklist:contains(List, Txid) of
        true  -> io:format("~s: is blacklisted~n", [Txid]);
        false -> io:format("~s: is not blacklisted~n", [Txid])
    end,
    shepherd_blacklist:stop(List),

    %% done real test. now positive test on the test-hashes list
    {ok, TestList} = shepherd_blacklist:start_link(#{
        url => shepherd_blacklist:hash_url(test),
        refresh_interval_ms => 0 % 0 means no auto-refresh
    }),
    io:format("loaded ~p digests from ~s~n",
              [shepherd_blacklist:count(TestList), shepherd_blacklist:url(TestList)]),

    TestTxid = <<"DHaCjxGfJfx_LEmRig2MRjG91NJh49CeZq8y7IrWXew">>, % positive test txid
    case shepherd_blacklist:contains(TestList, TestTxid) of
        true  -> io:format("~s: is test blacklisted~n", [TestTxid]);
        false -> io:format("~s: is not test blacklisted~n", [TestTxid])
    end,
    shepherd_blacklist:stop(TestList).
