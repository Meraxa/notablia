-- store access tokens and sources from agents
-- docs/architecture/mcp-server.md (MCP-4, MCP-10, MCP-16 to MCP-18),
-- hosted-sources.md (HOST-4, HOST-6, HOST-17, HOST-20) and data-model.md
-- (DATA-1, DATA-3, DATA-10)
--
-- Together, because the MCP server needs all of it at once:
-- - a hosted feed knows whether a file or an agent created it,
-- - an agent's new source is a waiting subscription, without an accepted
--   version, which only store_feed_version creates and the limit counts,
-- - store_feed_version takes the origin and the version a write started from,
-- - users create access tokens with create_access_token, read them without
--   their hashes and delete them; the source function finds a token's owner,
-- - and the source function limits agents' writes and discards waiting
--   sources.

-- feeds.origin: file or agent for a hosted feed (HOST-6), null for a feed
-- with an address. Every hosted feed so far came from a file.
alter table public.feeds add column origin text;

update public.feeds set origin = 'file' where owner_id is not null;

alter table public.feeds
  add constraint feeds_origin_check check (
    (origin is null) = (owner_id is null) and (origin is null or origin in ('file', 'agent'))
  );

-- subscriptions: an agent's new source waits without an accepted version
-- until the user adds it (HOST-17). The foreign key to the version skips a
-- null one, as foreign keys do.
alter table public.subscriptions alter column accepted_version_id drop not null;

-- check_waiting_subscription: a user never inserts a waiting subscription,
-- and nobody empties an accepted version (DATA-3). Only store_feed_version
-- creates a waiting one, as service_role. It runs with the caller's rights,
-- unlike check_subscription, so it sees who inserts.
create function public.check_waiting_subscription()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.accepted_version_id is null then
    if tg_op = 'UPDATE' then
      raise exception 'a subscription''s accepted version is never emptied' using errcode = '23502';
    end if;
    if current_user <> 'service_role' then
      raise exception 'only store_feed_version creates a waiting subscription' using errcode = '42501';
    end if;
  end if;
  return new;
end;
$$;

revoke execute on function public.check_waiting_subscription() from public, anon, authenticated;

create trigger subscriptions_check_waiting
  before insert or update of accepted_version_id on public.subscriptions
  for each row execute function public.check_waiting_subscription();

-- check_subscription: the limit of 50 counts every subscription to a feed the
-- user owns, so the waiting ones too (HOST-4); only its message names agents
-- now. It is otherwise unchanged, and create or replace keeps its grants.
create or replace function public.check_subscription()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_feed_owner text;
  v_hosted     boolean;
begin
  select f.owner_id, f.url is null into v_feed_owner, v_hosted
    from public.feeds f where f.id = new.feed_id;
  if not coalesce(v_hosted, false) then
    return new;
  end if;
  if v_feed_owner is distinct from new.owner_id then
    raise exception 'only its owner subscribes to a hosted feed' using errcode = '42501';
  end if;
  if new.auto_update then
    raise exception 'a hosted feed has no Update automatically' using errcode = '23514';
  end if;
  if tg_op = 'INSERT' then
    perform pg_catalog.pg_advisory_xact_lock(
      pg_catalog.hashtextextended('hosted_subscriptions:' || new.owner_id, 0)
    );
    if (
      select count(*)
        from public.subscriptions s
        join public.feeds f on f.id = s.feed_id
        where s.owner_id = new.owner_id and f.owner_id = new.owner_id
    ) >= 50 then
      raise exception 'a user has at most 50 sources from files and agents' using errcode = '23514';
    end if;
  end if;
  return new;
end;
$$;

-- hosted_sources: the waiting sources too, with a null accepted version and
-- content hash, since they count towards the 50 (HOST-4). It is otherwise
-- unchanged, and create or replace keeps its grants (DATA-1).
create or replace function public.hosted_sources(p_owner text)
returns table (subscription_id uuid, feed_id uuid, accepted_version_id uuid, content_hash text)
language sql
stable
set search_path = ''
as $$
  select s.id, s.feed_id, s.accepted_version_id, v.content_hash
    from public.subscriptions s
    join public.feeds f on f.id = s.feed_id
    left join public.feed_versions v on v.id = s.accepted_version_id
    where s.owner_id = p_owner and f.owner_id = p_owner
    order by s.created_at, s.id;
$$;

-- store_feed_version: a new hosted feed takes its origin, a file's when none
-- is given, so the source function's calls for files work unchanged (HOST-6).
-- An agent's new feed gets the waiting subscription in the same transaction,
-- which the limit of 50 may refuse (HOST-4, HOST-17). A new version of a
-- hosted feed may name the version the write started from, and then stores
-- nothing and returns no row if the feed's newest version is another one by
-- then (MCP-17); the source function reads it again and retries. The
-- signature changes: drop and create it again, with its grants (DATA-1).
drop function public.store_feed_version(text, text, integer, integer, text, text, text, text, integer, jsonb, text, text, text, text, jsonb, text, uuid);

create function public.store_feed_version(
  p_url           text,
  p_content_hash  text,
  p_reader        integer,
  p_format        integer,
  p_title         text,
  p_author        text,
  p_homepage      text,
  p_language      text,
  p_skipped_count integer,
  p_items         jsonb,
  p_etag          text default null,
  p_last_modified text default null,
  p_description   text default null,
  p_license       text default null,
  p_credits       jsonb default null,
  p_owner         text default null,
  p_feed_id       uuid default null,
  p_origin        text default null,
  p_base_version  uuid default null
) returns table (feed_id uuid, version_id uuid)
language plpgsql
set search_path = ''
as $$
declare
  v_feed    uuid;
  v_newest  uuid;
  v_origin  text;
  v_version uuid;
begin
  if p_url is not null then
    if p_owner is not null or p_feed_id is not null or p_origin is not null or p_base_version is not null then
      raise exception 'a feed has a URL or an owner, never both' using errcode = '22023';
    end if;
    insert into public.feeds (url) values (p_url) on conflict (url) do nothing;
    select f.id into v_feed from public.feeds f where f.url = p_url;
  elsif p_owner is null then
    raise exception 'store_feed_version needs a URL or an owner' using errcode = '22023';
  elsif p_feed_id is null then
    if p_base_version is not null then
      raise exception 'a new hosted feed has no version to start from' using errcode = '22023';
    end if;
    v_origin := coalesce(p_origin, 'file');
    insert into public.feeds (owner_id, origin) values (p_owner, v_origin) returning id into v_feed;
  else
    if p_origin is not null then
      raise exception 'only a new hosted feed takes an origin' using errcode = '22023';
    end if;
    -- Two writes to the same source at once are stored one after the other.
    select f.id, f.newest_version_id into v_feed, v_newest
      from public.feeds f
      where f.id = p_feed_id and f.owner_id = p_owner
      for update;
    if v_feed is null then
      raise exception 'the owner has no hosted feed %', p_feed_id using errcode = 'P0002';
    end if;
    if p_base_version is not null and v_newest is distinct from p_base_version then
      return;
    end if;
  end if;

  select v.id into v_version
    from public.feed_versions v
    where v.feed_id = v_feed and v.content_hash = p_content_hash and v.reader = p_reader;

  if v_version is null then
    insert into public.item_revisions (revision, kind, content)
      select i ->> 'revision', i ->> 'kind', i -> 'content'
        from jsonb_array_elements(p_items) as i
      on conflict (revision) do nothing;

    insert into public.feed_versions
        (feed_id, content_hash, reader, format, title, author, homepage, language,
         description, license, credits, item_count, skipped_count)
      values
        (v_feed, p_content_hash, p_reader, p_format, p_title, p_author, p_homepage, p_language,
         p_description, p_license, p_credits, jsonb_array_length(p_items), p_skipped_count)
      on conflict on constraint feed_versions_feed_id_content_hash_reader_key do nothing
      returning id into v_version;

    if v_version is null then
      -- Another preview stored the same version at the same time.
      select v.id into v_version
        from public.feed_versions v
        where v.feed_id = v_feed and v.content_hash = p_content_hash and v.reader = p_reader;
    else
      insert into public.feed_version_items (version_id, item_id, position, revision, policy, url)
        select v_version, i ->> 'item_id', (i ->> 'position')::integer, i ->> 'revision',
               i ->> 'policy', i ->> 'url'
          from jsonb_array_elements(p_items) as i;
    end if;
  end if;

  update public.feed_versions set read_at = now() where id = v_version;
  if p_url is null then
    update public.feeds set newest_version_id = v_version where id = v_feed;
  else
    update public.feeds
      set newest_version_id = v_version,
          etag = p_etag,
          last_modified = p_last_modified,
          fetched_at = now(),
          fetch_error = null,
          failing_since = null
      where id = v_feed;
  end if;

  if v_origin = 'agent' then
    insert into public.subscriptions (owner_id, feed_id, accepted_version_id)
      values (p_owner, v_feed, null);
  end if;

  return query select v_feed, v_version;
end;
$$;

revoke execute on function public.store_feed_version(text, text, integer, integer, text, text, text, text, integer, jsonb, text, text, text, text, jsonb, text, uuid, text, uuid)
  from public, anon, authenticated;
grant execute on function public.store_feed_version(text, text, integer, integer, text, text, text, text, integer, jsonb, text, text, text, text, jsonb, text, uuid, text, uuid)
  to service_role;

-- discard_waiting_source: discard_source deletes a source the user hasn't
-- added yet, with its feed, which takes its versions and their items with it
-- (HOST-17). The subscription's row lock makes it wait for an Add at the same
-- time, and then find the source added. Returns whether it deleted it.
create function public.discard_waiting_source(p_owner text, p_feed uuid)
returns boolean
language plpgsql
set search_path = ''
as $$
declare
  v_subscription uuid;
begin
  select s.id into v_subscription
    from public.subscriptions s
    join public.feeds f on f.id = s.feed_id
    where s.owner_id = p_owner
      and s.feed_id = p_feed
      and f.owner_id = p_owner
      and s.accepted_version_id is null
    for update of s;
  if v_subscription is null then
    return false;
  end if;
  delete from public.subscriptions s where s.id = v_subscription;
  delete from public.feeds f where f.id = p_feed;
  return true;
end;
$$;

revoke execute on function public.discard_waiting_source(text, uuid) from public, anon, authenticated;
grant execute on function public.discard_waiting_source(text, uuid) to service_role;

-- access_tokens: a user's tokens for the MCP server, each by its SHA-256
-- (MCP-1 to MCP-8). Deleting the user deletes them.
create table public.access_tokens (
  id           uuid primary key default gen_random_uuid(),
  owner_id     text not null references auth."user" (id) on delete cascade,
  name         text not null check (char_length(name) between 1 and 60),
  token_hash   text not null unique check (token_hash ~ '^[0-9a-f]{64}$'),
  created_at   timestamptz not null default now(),
  expires_at   timestamptz not null,
  last_used_at timestamptz
);

create index access_tokens_owner_idx on public.access_tokens (owner_id);

alter table public.access_tokens enable row level security;

-- A user reads and deletes only their own tokens, and of them never the hash
-- (DATA-10). Nobody inserts or updates them but the functions below.
create policy "access_tokens_select_own" on public.access_tokens for select
  to authenticated using ((select auth.uid()) = owner_id);
create policy "access_tokens_delete_own" on public.access_tokens for delete
  to authenticated using ((select auth.uid()) = owner_id);

grant select (id, name, created_at, expires_at, last_used_at) on public.access_tokens to authenticated;
grant delete on public.access_tokens to authenticated;

-- create_access_token: a new token for the caller, which expires after 30, 90
-- or 365 days, unless they have 10 that haven't expired (MCP-2, MCP-4). The
-- token is notablia_ and 64 hexadecimal digits from two random UUIDs; only
-- its hash is stored, and this is the only time the token leaves the
-- database. The count runs under a lock per user, so two at once can't pass
-- the limit. It runs with its owner's rights, because users can't insert
-- tokens (DATA-10), and acts only for the caller.
create function public.create_access_token(p_name text, p_days integer)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_owner text := auth.uid();
  v_name  text := pg_catalog.btrim(p_name, E' \t\r\n');
  v_token text;
begin
  if v_owner is null then
    raise exception 'create_access_token needs a signed-in user' using errcode = '42501';
  end if;
  if v_name is null or pg_catalog.char_length(v_name) not between 1 and 60 then
    raise exception 'a token''s name has 1 to 60 characters' using errcode = '22023';
  end if;
  if p_days is null or p_days not in (30, 90, 365) then
    raise exception 'a token expires after 30, 90 or 365 days' using errcode = '22023';
  end if;
  perform pg_catalog.pg_advisory_xact_lock(
    pg_catalog.hashtextextended('access_tokens:' || v_owner, 0)
  );
  if (
    select count(*) from public.access_tokens t
      where t.owner_id = v_owner and t.expires_at > now()
  ) >= 10 then
    raise exception 'a user has at most 10 access tokens' using errcode = '23514';
  end if;
  v_token := 'notablia_'
    || pg_catalog.replace(pg_catalog.gen_random_uuid()::text, '-', '')
    || pg_catalog.replace(pg_catalog.gen_random_uuid()::text, '-', '');
  insert into public.access_tokens (owner_id, name, token_hash, expires_at)
    values (
      v_owner,
      v_name,
      pg_catalog.encode(pg_catalog.sha256(pg_catalog.convert_to(v_token, 'UTF8')), 'hex'),
      now() + pg_catalog.make_interval(days => p_days)
    );
  return v_token;
end;
$$;

revoke execute on function public.create_access_token(text, integer) from public, anon;
grant execute on function public.create_access_token(text, integer) to authenticated;

-- access_token_owner: the owner of the token with this hash, if it hasn't
-- expired, or null (MCP-10). It records the use to the hour, so a busy agent
-- doesn't write the row with every request.
create function public.access_token_owner(p_hash text)
returns text
language plpgsql
set search_path = ''
as $$
declare
  v_id    uuid;
  v_owner text;
  v_used  timestamptz;
begin
  select t.id, t.owner_id, t.last_used_at into v_id, v_owner, v_used
    from public.access_tokens t
    where t.token_hash = p_hash and t.expires_at > now();
  if v_id is null then
    return null;
  end if;
  if v_used is null or v_used <= now() - interval '1 hour' then
    update public.access_tokens set last_used_at = now() where id = v_id;
  end if;
  return v_owner;
end;
$$;

revoke execute on function public.access_token_owner(text) from public, anon, authenticated;
grant execute on function public.access_token_owner(text) to service_role;

-- agent_writes: one row per write of a user's agents, for the limit of
-- MCP-18. Only service_role reaches it: no grant to anon or authenticated,
-- and no policy (DATA-1).
create table public.agent_writes (
  id         bigint generated always as identity primary key,
  owner_id   text not null references auth."user" (id) on delete cascade,
  written_at timestamptz not null default now()
);

create index agent_writes_owner_idx on public.agent_writes (owner_id, written_at);

alter table public.agent_writes enable row level security;

-- record_agent_write: deletes the user's writes older than an hour, and
-- records a new one unless the user already has p_limit (MCP-18). A user's
-- calls run one after another under a lock, so parallel writes can't pass
-- the limit, as with record_source_preview.
create function public.record_agent_write(p_owner text, p_limit integer)
returns boolean
language plpgsql
set search_path = ''
as $$
declare
  v_count integer;
begin
  perform pg_catalog.pg_advisory_xact_lock(
    pg_catalog.hashtextextended('record_agent_write:' || p_owner, 0)
  );
  delete from public.agent_writes w
    where w.owner_id = p_owner and w.written_at < now() - interval '1 hour';
  select count(*) into v_count from public.agent_writes w where w.owner_id = p_owner;
  if v_count >= p_limit then
    return false;
  end if;
  insert into public.agent_writes (owner_id) values (p_owner);
  return true;
end;
$$;

revoke execute on function public.record_agent_write(text, integer) from public, anon, authenticated;
grant execute on function public.record_agent_write(text, integer) to service_role;
