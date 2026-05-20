%%% gen_server holding the in-memory blob and its Content-Digest.
%%% Performs initial GET in init/1 and schedules HEAD-based refreshes.
-module(shepherd_blacklist_srv).
-behaviour(gen_server).

-export([start_link/1]).
-export([init/1, handle_call/3, handle_cast/2, handle_info/2, terminate/2, code_change/3]).

-record(state, {
    url            :: string(),
    blob           :: binary(),
    content_digest :: binary(),
    interval_ms    :: non_neg_integer(),
    timer_ref      :: reference() | undefined
}).

start_link(Opts) when is_map(Opts) ->
    gen_server:start_link(?MODULE, Opts, []).

init(Opts) ->
    ok = ensure_started(),
    Url = maps:get(url, Opts, shepherd_blacklist_core:hash_url(ario)),
    Interval = maps:get(refresh_interval_ms, Opts, 5 * 60 * 1000),
    case download(Url) of
        {ok, Blob, Digest} ->
            State0 = #state{url = Url, blob = Blob, content_digest = Digest, interval_ms = Interval},
            {ok, schedule(State0)};
        {error, Reason} ->
            {stop, Reason}
    end.

handle_call(blob, _From, S)  -> {reply, S#state.blob, S};
handle_call(count, _From, S) -> {reply, byte_size(S#state.blob) div shepherd_blacklist_core:entry_bytes(), S};
handle_call(url, _From, S)   -> {reply, S#state.url, S};
handle_call({contains, Txid}, _From, S) ->
    Needle = shepherd_blacklist_core:txid_to_digest(Txid),
    {reply, shepherd_blacklist_core:binary_search(S#state.blob, Needle), S};
handle_call(refresh, _From, S) ->
    case do_refresh(S) of
        {ok, Changed, S1} -> {reply, {ok, Changed}, S1};
        {error, Reason}   -> {reply, {error, Reason}, S}
    end;
handle_call(_Req, _From, S) ->
    {reply, {error, unknown_call}, S}.

handle_cast(_Msg, S) -> {noreply, S}.

handle_info(refresh_tick, S) ->
    S1 = case do_refresh(S) of
             {ok, _Changed, S2} -> S2;
             {error, Reason} ->
                 error_logger:warning_msg("shepherd_blacklist refresh failed: ~p~n", [Reason]),
                 S
         end,
    {noreply, schedule(S1)};
handle_info(_Info, S) -> {noreply, S}.

terminate(_Reason, S) ->
    cancel_timer(S#state.timer_ref),
    ok.

code_change(_OldVsn, S, _Extra) -> {ok, S}.

%%% Internal

schedule(#state{interval_ms = 0} = S) -> S;
schedule(#state{interval_ms = Ms} = S) ->
    cancel_timer(S#state.timer_ref),
    Ref = erlang:send_after(Ms, self(), refresh_tick),
    S#state{timer_ref = Ref}.

cancel_timer(undefined) -> ok;
cancel_timer(Ref) -> erlang:cancel_timer(Ref), ok.

do_refresh(#state{url = Url, content_digest = Cached} = S) ->
    case http_head(Url) of
        {ok, Headers} ->
            HeadDigest = shepherd_blacklist_digest:verify_blob_response(Headers),
            case HeadDigest =:= Cached of
                true -> {ok, unchanged, S};
                false ->
                    case download(Url) of
                        {ok, Blob, Digest} ->
                            {ok, changed, S#state{blob = Blob, content_digest = Digest}};
                        {error, _} = E -> E
                    end
            end;
        {error, _} = E -> E
    end.

download(Url) ->
    case http_get(Url) of
        {ok, Headers, Body} ->
            try
                Digest = shepherd_blacklist_digest:verify_blob_response(Headers, Body),
                {ok, Body, Digest}
            catch
                error:Reason -> {error, Reason}
            end;
        {error, _} = E -> E
    end.

http_get(Url) ->
    case httpc:request(get, {Url, []}, http_opts(), [{body_format, binary}]) of
        {ok, {{_, 200, _}, Headers, Body}} -> {ok, Headers, Body};
        {ok, {{_, Status, Reason}, _, _}} -> {error, {http_status, get, Url, Status, Reason}};
        {error, Reason} -> {error, {http_error, get, Url, Reason}}
    end.

http_head(Url) ->
    case httpc:request(head, {Url, []}, http_opts(), []) of
        {ok, {{_, 200, _}, Headers, _}} -> {ok, Headers};
        {ok, {{_, Status, Reason}, _, _}} -> {error, {http_status, head, Url, Status, Reason}};
        {error, Reason} -> {error, {http_error, head, Url, Reason}}
    end.

http_opts() ->
    [{ssl, [
        {verify, verify_peer},
        {cacerts, public_key:cacerts_get()},
        {customize_hostname_check, [{match_fun, public_key:pkix_verify_hostname_match_fun(https)}]}
    ]}].

ensure_started() ->
    {ok, _} = application:ensure_all_started(inets),
    {ok, _} = application:ensure_all_started(ssl),
    ok.
