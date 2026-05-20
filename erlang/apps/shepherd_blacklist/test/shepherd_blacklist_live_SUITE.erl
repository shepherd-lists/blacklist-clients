%%% Live integration tests against HashUrl::TEST. Requires network.
-module(shepherd_blacklist_live_SUITE).
-include_lib("common_test/include/ct.hrl").
-include_lib("shepherd_blacklist/include/shepherd_blacklist.hrl").

-export([all/0, init_per_suite/1, end_per_suite/1]).
-export([live_load_test_hashes_and_validate/1, live_positive_and_negative_txid/1]).

all() -> [live_load_test_hashes_and_validate, live_positive_and_negative_txid].

init_per_suite(Config) ->
    {ok, _} = application:ensure_all_started(shepherd_blacklist),
    Config.

end_per_suite(_Config) -> ok.

live_load_test_hashes_and_validate(_Config) ->
    {ok, Pid} = shepherd_blacklist:start_link(#{
        url => shepherd_blacklist:hash_url(test),
        refresh_interval_ms => 0
    }),
    try
        Count = shepherd_blacklist:count(Pid),
        Blob  = shepherd_blacklist:blob(Pid),
        true  = Count > 0,
        0     = byte_size(Blob) rem ?ENTRY_BYTES,
        ct:pal("live ~s: ~p digests, ~p bytes", [shepherd_blacklist:url(Pid), Count, byte_size(Blob)])
    after
        shepherd_blacklist:stop(Pid)
    end.

live_positive_and_negative_txid(_Config) ->
    {ok, Pid} = shepherd_blacklist:start_link(#{
        url => shepherd_blacklist:hash_url(test),
        refresh_interval_ms => 0
    }),
    try
        true  = shepherd_blacklist:contains(Pid, <<"DHaCjxGfJfx_LEmRig2MRjG91NJh49CeZq8y7IrWXew">>),
        false = shepherd_blacklist:contains(Pid, <<"AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA">>)
    after
        shepherd_blacklist:stop(Pid)
    end.
