-- store sources from files
-- docs/architecture/hosted-sources.md (HOST-4, HOST-9, HOST-10, HOST-13 to
-- HOST-15) and data-model.md (DATA-3, DATA-7, DATA-9)
--
-- Together, because they change the same tables and functions:
-- - a feed has a URL or an owner, and a hosted feed has an owner,
-- - only its owner subscribes to a hosted feed, never with Update
--   automatically, and to at most 50 of them,
-- - store_feed_version stores a hosted feed for its owner, or a new version
--   of one,
-- - the cleanup keeps only the accepted and the newest version of a
--   subscribed hosted feed, and update checks don't fetch hosted feeds,
-- - save_learning_events skips events of feeds that no longer exist,
-- - and users remove a source from a file with remove_hosted_source.

-- feeds: a hosted feed has an owner and no URL (HOST-15). Deleting the user
-- deletes their hosted feeds, as it deletes their subscriptions and events.
alter table public.feeds
  alter column url drop not null,
  add column owner_id text references auth."user" (id) on delete cascade,
  add constraint feeds_url_or_owner_check check ((url is null) <> (owner_id is null));

create index feeds_owner_idx on public.feeds (owner_id);

-- check_subscription: what the subscriptions' policies can't see, since they
-- read feeds only through the caller's own subscriptions (DATA-2). Only its
-- owner subscribes to a hosted feed (DATA-3, HOST-15), never with Update
-- automatically (HOST-10), and to at most 50 hosted feeds (HOST-4). The
-- count runs under a lock per user, so two subscriptions at once can't pass
-- the limit. It runs with its owner's rights to read every feed and
-- subscription it counts.
create function public.check_subscription()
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
      raise exception 'a user has at most 50 sources from files' using errcode = '23514';
    end if;
  end if;
  return new;
end;
$$;

revoke execute on function public.check_subscription() from public, anon, authenticated;

create trigger subscriptions_check
  before insert or update of feed_id, owner_id, auto_update on public.subscriptions
  for each row execute function public.check_subscription();

-- store_feed_version: with p_owner and no URL, it stores a new hosted feed
-- for its owner (HOST-2); with p_feed_id too, a new version of that owner's
-- hosted feed (HOST-7), which becomes its newest version. A hosted feed has
-- no fetches, so its validators and failures stay empty. The new parameters
-- come last with defaults, so the source function's calls with a URL keep
-- working. The signature changes: drop and create it again, with its grants
-- (DATA-1).
drop function public.store_feed_version(text, text, integer, integer, text, text, text, text, integer, jsonb, text, text, text, text, jsonb);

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
  p_feed_id       uuid default null
) returns table (feed_id uuid, version_id uuid)
language plpgsql
set search_path = ''
as $$
declare
  v_feed    uuid;
  v_version uuid;
begin
  if p_url is not null then
    if p_owner is not null or p_feed_id is not null then
      raise exception 'a feed has a URL or an owner, never both' using errcode = '22023';
    end if;
    insert into public.feeds (url) values (p_url) on conflict (url) do nothing;
    select f.id into v_feed from public.feeds f where f.url = p_url;
  elsif p_owner is null then
    raise exception 'store_feed_version needs a URL or an owner' using errcode = '22023';
  elsif p_feed_id is null then
    insert into public.feeds (owner_id) values (p_owner) returning id into v_feed;
  else
    -- Two files for the same source at once are stored one after the other.
    select f.id into v_feed
      from public.feeds f
      where f.id = p_feed_id and f.owner_id = p_owner
      for update;
    if v_feed is null then
      raise exception 'the owner has no hosted feed %', p_feed_id using errcode = 'P0002';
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

  return query select v_feed, v_version;
end;
$$;

revoke execute on function public.store_feed_version(text, text, integer, integer, text, text, text, text, integer, jsonb, text, text, text, text, jsonb, text, uuid)
  from public, anon, authenticated;
grant execute on function public.store_feed_version(text, text, integer, integer, text, text, text, text, integer, jsonb, text, text, text, text, jsonb, text, uuid)
  to service_role;

-- feeds_to_check: hosted feeds get their versions only from files, so update
-- checks never fetch them (HOST-10). It is otherwise unchanged, and create or
-- replace keeps its grants (DATA-1).
create or replace function public.feeds_to_check(p_owner text, p_reader integer, p_limit integer)
returns table (feed_id uuid, url text, etag text, last_modified text)
language sql
set search_path = ''
as $$
  with due as (
    select f.id
      from public.feeds f
      left join public.feed_versions v on v.id = f.newest_version_id
      where f.id in (select s.feed_id from public.subscriptions s where s.owner_id = p_owner)
        and f.url is not null
        and (
          f.fetched_at is null
          or f.fetched_at <= now() - interval '1 hour'
          or ((v.id is null or v.reader < p_reader) and f.fetched_at <= now() - interval '1 minute')
        )
      order by f.fetched_at nulls first, f.id
      limit p_limit
      for update of f skip locked
  )
  update public.feeds f
    set fetched_at = now()
    from due
    where f.id = due.id
    returning f.id, f.url, f.etag, f.last_modified;
$$;

-- delete_unused_feed_data: a subscribed hosted feed also loses at once every
-- version that is neither accepted nor its newest, so a newer file replaces
-- a waiting update (HOST-9). It is otherwise unchanged, and create or replace
-- keeps its grants (DATA-1).
create or replace function public.delete_unused_feed_data()
returns table (versions integer, feeds integer, revisions integer)
language plpgsql
set search_path = ''
as $$
declare
  v_versions  integer;
  v_feeds     integer;
  v_revisions integer;
begin
  delete from public.feed_versions v
    where not exists (select 1 from public.subscriptions s where s.accepted_version_id = v.id)
      and (
        (
          v.read_at < now() - interval '1 day'
          and not exists (
            select 1 from public.feeds f
              where f.newest_version_id = v.id
                and exists (select 1 from public.subscriptions s where s.feed_id = f.id)
          )
        )
        or exists (
          select 1 from public.feeds f
            where f.id = v.feed_id
              and f.owner_id is not null
              and f.newest_version_id is distinct from v.id
              and exists (select 1 from public.subscriptions s where s.feed_id = f.id)
        )
      );
  get diagnostics v_versions = row_count;

  delete from public.feeds f
    where not exists (select 1 from public.subscriptions s where s.feed_id = f.id)
      and not exists (select 1 from public.feed_versions v where v.feed_id = f.id)
      -- The skill IDs that start with `<feed ID>/`, as a range the
      -- text_pattern_ops index serves: '0' follows '/' byte by byte.
      and not exists (
        select 1 from public.learning_events e
          where e.skill_id operator(pg_catalog.~>=~) (f.id::text || '/')
            and e.skill_id operator(pg_catalog.~<~) (f.id::text || '0')
      );
  get diagnostics v_feeds = row_count;

  delete from public.item_revisions r
    where not exists (select 1 from public.feed_version_items i where i.revision = r.revision)
      and not exists (select 1 from public.learning_events e where e.revision = r.revision);
  get diagnostics v_revisions = row_count;

  return query select v_versions, v_feeds, v_revisions;
end;
$$;

-- save_learning_events skips events whose skill names a feed that no longer
-- exists, such as a removed source from a file, as it skips events it already
-- has (SYNC-2, HOST-14). It checks under the user's lock, which
-- remove_hosted_source takes too, so an upload can't slip in between a
-- removal's deletes. It is otherwise unchanged, and create or replace keeps
-- its grants (DATA-9).
create or replace function public.save_learning_events(p_events jsonb)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_owner   text := auth.uid();
  v_event   jsonb;
  v_highest bigint;
  v_stored  integer;
begin
  if v_owner is null then
    raise exception 'save_learning_events needs a signed-in user' using errcode = '42501';
  end if;
  if jsonb_typeof(p_events) is distinct from 'array' then
    raise exception 'save_learning_events takes an array of events' using errcode = '22023';
  end if;
  if jsonb_array_length(p_events) > 500 then
    raise exception 'save_learning_events takes at most 500 events' using errcode = '22023';
  end if;

  -- Every event is read first, also the ones already stored, so any event
  -- that can't be read refuses the call (SYNC-2). The casts fail on IDs,
  -- times and numbers that aren't ones.
  for v_event in select e from jsonb_array_elements(p_events) as e loop
    if (v_event ->> 'id')::uuid is null
       or (v_event ->> 'shown_at')::timestamptz is null
       or (v_event ->> 'answered_at')::timestamptz is null
       or (v_event ->> 'utc_offset')::smallint not between -720 and 840
       -- KIND-7: <feed ID>/<item ID>/<skill>, the item ID as FEED-2 allows.
       or coalesce(v_event ->> 'skill_id', '') !~
         '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/[a-z0-9][a-z0-9._/-]{0,127}/[a-z][a-z0-9-]{0,31}$'
       -- FEED-6
       or coalesce(v_event ->> 'revision', '') !~ '^sha256:[0-9a-f]{64}$'
       or not coalesce(
         (v_event ->> 'kind' = 'review'
           and jsonb_typeof(v_event -> 'rating') = 'number'
           and (v_event ->> 'rating') in ('1', '2', '3', '4')
           and v_event ->> 'feedback' is null)
         or (v_event ->> 'kind' = 'resurface'
           and (v_event ->> 'feedback') in ('less', 'fine', 'more')
           and v_event ->> 'rating' is null)
         or (v_event ->> 'kind' in ('reset', 'study')
           and v_event ->> 'rating' is null
           and v_event ->> 'feedback' is null),
         false)
    then
      raise exception 'an event can''t be read: %', left(v_event::text, 500) using errcode = '22023';
    end if;
  end loop;

  perform pg_catalog.pg_advisory_xact_lock(
    pg_catalog.hashtextextended('learning_events:' || v_owner, 0)
  );
  select coalesce(max(e.number), 0) into v_highest
    from public.learning_events e where e.owner_id = v_owner;

  with incoming as (
    select distinct on (e ->> 'id')
      (e ->> 'id')::uuid as id,
      e ->> 'kind' as kind,
      e ->> 'skill_id' as skill_id,
      e ->> 'revision' as revision,
      (e ->> 'rating')::smallint as rating,
      e ->> 'feedback' as feedback,
      least((e ->> 'shown_at')::timestamptz, now()) as shown_at,
      least((e ->> 'answered_at')::timestamptz, now()) as answered_at,
      (e ->> 'utc_offset')::smallint as utc_offset
    from jsonb_array_elements(p_events) as e
    order by e ->> 'id'
  )
  insert into public.learning_events
    (owner_id, number, id, kind, skill_id, revision, rating, feedback, shown_at, answered_at, utc_offset)
  select
    v_owner, v_highest + row_number() over (order by i.answered_at, i.id),
    i.id, i.kind, i.skill_id, i.revision, i.rating, i.feedback, i.shown_at, i.answered_at, i.utc_offset
  from incoming i
  where not exists (
      select 1 from public.learning_events e where e.owner_id = v_owner and e.id = i.id
    )
    -- The skill ID starts with its feed's ID (KIND-7), checked above.
    and exists (
      select 1 from public.feeds f where f.id = pg_catalog.split_part(i.skill_id, '/', 1)::uuid
    );
  get diagnostics v_stored = row_count;

  return v_stored;
end;
$$;

-- remove_hosted_source: removes a source from a file for good (HOST-13). If
-- the caller owns the hosted feed, it deletes, in one transaction, their
-- learning events that name one of its skills, their subscription, and the
-- feed, which takes its versions and their items with it. The cleanup then
-- deletes the item revisions nobody uses (DATA-7). Returns whether it removed
-- the feed. It runs with its owner's rights, because users can't delete
-- events or feeds otherwise (DATA-1, DATA-9), and acts only on the caller's
-- rows. It takes the lock save_learning_events takes, so an upload of the
-- same user waits and then finds the feed gone (HOST-14).
create function public.remove_hosted_source(p_feed uuid)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_owner text := auth.uid();
begin
  if v_owner is null then
    raise exception 'remove_hosted_source needs a signed-in user' using errcode = '42501';
  end if;
  perform pg_catalog.pg_advisory_xact_lock(
    pg_catalog.hashtextextended('learning_events:' || v_owner, 0)
  );
  if not exists (select 1 from public.feeds f where f.id = p_feed and f.owner_id = v_owner) then
    return false;
  end if;
  delete from public.learning_events e
    where e.owner_id = v_owner
      and e.skill_id operator(pg_catalog.~>=~) (p_feed::text || '/')
      and e.skill_id operator(pg_catalog.~<~) (p_feed::text || '0');
  delete from public.subscriptions s where s.feed_id = p_feed and s.owner_id = v_owner;
  delete from public.feeds f where f.id = p_feed;
  return true;
end;
$$;

revoke execute on function public.remove_hosted_source(uuid) from public, anon;
grant execute on function public.remove_hosted_source(uuid) to authenticated;
