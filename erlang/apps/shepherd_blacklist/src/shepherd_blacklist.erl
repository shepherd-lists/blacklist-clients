%%% Public API for the Shepherd hashed-blacklist client.
-module(shepherd_blacklist).

-export([
    start_link/0, start_link/1,
    contains/2, refresh/1, blob/1, count/1, url/1, stop/1,
    hash_url/1
]).

start_link() -> start_link(#{}).

%% Opts: #{url => string(), refresh_interval_ms => non_neg_integer()}.
%% Defaults: url => hash_url(arweave), refresh_interval_ms => 300_000.
%% Returns once the initial GET has been fetched and verified.
start_link(Opts) when is_map(Opts) ->
    shepherd_blacklist_srv:start_link(Opts).

contains(Pid, Txid) -> gen_server:call(Pid, {contains, Txid}).

refresh(Pid) -> gen_server:call(Pid, refresh, 60_000).

blob(Pid)  -> gen_server:call(Pid, blob).
count(Pid) -> gen_server:call(Pid, count).
url(Pid)   -> gen_server:call(Pid, url).

stop(Pid) -> gen_server:stop(Pid).

hash_url(Which) -> shepherd_blacklist_core:hash_url(Which).
