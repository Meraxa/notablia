-- check feeds for updates, pause and remove sources
-- docs/architecture/content-updates.md (UPD-2 to UPD-4, UPD-11 to UPD-13,
-- UPD-17), sources.md (SRC-20 to SRC-24) and data-model.md (DATA-3, DATA-7)
--
-- Together, because they change the same tables and their policies:
-- - feeds learn their newest version and how their last fetch went,
-- - versions learn when a preview or a check last read them,
-- - users update and delete their own subscriptions,
-- - a reset of a skill is a learning event,
-- - the backend deletes what DATA-7 no longer keeps,
-- - and the source function gets the functions of the update check.

-- feeds: the newest version and the last fetch (UPD-2 to UPD-4).
alter table public.feeds
  add column newest_version_id uuid,
  add column etag text,
  add column last_modified text,
  add column fetched_at timestamptz,
  add column fetch_error text,
  add column failing_since timestamptz,
  -- A failure has a reason and a start, or neither.
  add constraint feeds_failure_check check ((fetch_error is null) = (failing_since is null)),
  -- The newest version belongs to the feed. Deleting it clears only the
  -- reference, not the feed's ID.
  add constraint feeds_newest_version_fkey foreign key (newest_version_id, id)
    references public.feed_versions (id, feed_id) on delete set null (newest_version_id);

create index feeds_newest_version_idx on public.feeds (newest_version_id, id);

-- feed_versions: when a preview or a check last read a version (DATA-7).
alter table public.feed_versions add column read_at timestamptz not null default now();

-- Feeds stored so far: their newest version is the one the newest reader read
-- last, and they were last fetched when that version was.
update public.feed_versions set read_at = fetched_at;
update public.feeds f
  set newest_version_id = v.id, fetched_at = v.fetched_at
  from (
    select distinct on (feed_id) id, feed_id, fetched_at
      from public.feed_versions
      order by feed_id, reader desc, fetched_at desc
  ) v
  where v.feed_id = f.id;

-- subscriptions: Update automatically, the pause and the last update
-- (UPD-13, UPD-17, SRC-20).
alter table public.subscriptions
  add column auto_update boolean not null default false,
  -- When the pause ends; 'infinity' until the user resumes; null when not paused.
  add column paused_until timestamptz,
  add column updated_at timestamptz,
  add column updated_new integer check (updated_new >= 0),
  add column updated_changed integer check (updated_changed >= 0),
  add column updated_removed integer check (updated_removed >= 0),
  -- The last update has a date and all three counts, or none of them.
  add constraint subscriptions_last_update_check check (
    (updated_at is null and updated_new is null and updated_changed is null and updated_removed is null)
    or (updated_at is not null and updated_new is not null and updated_changed is not null
        and updated_removed is not null)
  );

-- A user updates and deletes only their own subscriptions (DATA-3). Only the
-- accepted version, the switch, the pause and the last update can change: a
-- subscription never moves to another feed or another user. The accepted
-- version still has to belong to the feed (the foreign key).
create policy "subscriptions_update_own" on public.subscriptions for update
  to authenticated
  using ((select auth.uid()) = owner_id)
  with check ((select auth.uid()) = owner_id);
create policy "subscriptions_delete_own" on public.subscriptions for delete
  to authenticated using ((select auth.uid()) = owner_id);

grant update (accepted_version_id, auto_update, paused_until, updated_at, updated_new,
              updated_changed, updated_removed)
  on public.subscriptions to authenticated;
grant delete on public.subscriptions to authenticated;

-- learning_events: a reset of a skill (UPD-11) has neither a rating nor a
-- feedback.
alter table public.learning_events
  drop constraint learning_events_kind_check,
  drop constraint learning_events_check,
  add constraint learning_events_kind_check check (kind in ('review', 'resurface', 'reset')),
  add constraint learning_events_check check (
    (kind = 'review' and rating is not null and feedback is null)
    or (kind = 'resurface' and feedback is not null and rating is null)
    or (kind = 'reset' and rating is null and feedback is null)
  );

-- DATA-7 keeps the revisions and the feeds that events name.
create index learning_events_revision_idx on public.learning_events (revision);
create index learning_events_skill_idx on public.learning_events (skill_id text_pattern_ops);

-- save_learning_events takes resets too; it is otherwise unchanged, and its
-- grants stay (DATA-9).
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
       or coalesce(v_event ->> 'skill_id', '') = ''
       or coalesce(v_event ->> 'revision', '') = ''
       or not coalesce(
         (v_event ->> 'kind' = 'review'
           and jsonb_typeof(v_event -> 'rating') = 'number'
           and (v_event ->> 'rating') in ('1', '2', '3', '4')
           and v_event ->> 'feedback' is null)
         or (v_event ->> 'kind' = 'resurface'
           and (v_event ->> 'feedback') in ('less', 'fine', 'more')
           and v_event ->> 'rating' is null)
         or (v_event ->> 'kind' = 'reset'
           and v_event ->> 'rating' is null
           and v_event ->> 'feedback' is null),
         false)
    then
      raise exception 'an event can''t be read: %', v_event using errcode = '22023';
    end if;
  end loop;

  perform pg_advisory_xact_lock(hashtextextended('learning_events:' || v_owner, 0));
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
  );
  get diagnostics v_stored = row_count;

  return v_stored;
end;
$$;

-- store_feed_version also takes the fetch's validators, marks the version as
-- read now, makes it the feed's newest version and clears a failure (UPD-3,
-- UPD-4). The validators come last with defaults, so the source function's
-- calls without them keep working until it sends them. The signature changes:
-- drop and create it again, with its grants (DATA-1).
drop function public.store_feed_version(text, text, integer, integer, text, text, text, text, integer, jsonb);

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
  p_last_modified text default null
) returns table (feed_id uuid, version_id uuid)
language plpgsql
set search_path = ''
as $$
declare
  v_feed    uuid;
  v_version uuid;
begin
  insert into public.feeds (url) values (p_url) on conflict (url) do nothing;
  select f.id into v_feed from public.feeds f where f.url = p_url;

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
         item_count, skipped_count)
      values
        (v_feed, p_content_hash, p_reader, p_format, p_title, p_author, p_homepage, p_language,
         jsonb_array_length(p_items), p_skipped_count)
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
  update public.feeds
    set newest_version_id = v_version,
        etag = p_etag,
        last_modified = p_last_modified,
        fetched_at = now(),
        fetch_error = null,
        failing_since = null
    where id = v_feed;

  return query select v_feed, v_version;
end;
$$;

revoke execute on function public.store_feed_version(text, text, integer, integer, text, text, text, text, integer, jsonb, text, text)
  from public, anon, authenticated;
grant execute on function public.store_feed_version(text, text, integer, integer, text, text, text, text, integer, jsonb, text, text)
  to service_role;

-- feeds_to_check: the feeds of a user's subscriptions that an update check
-- fetches (UPD-2), at most p_limit, least recently fetched first. Each one is
-- marked as fetched now, so a check that runs at the same time doesn't fetch
-- it too: a feed is due an hour after its last fetch, or a minute after it
-- when its newest version has an older reader than p_reader, the reader of
-- the calling function (DATA-5). The source function calls it again for each
-- batch it fetches, so a feed it doesn't reach in time stays due.
create function public.feeds_to_check(p_owner text, p_reader integer, p_limit integer)
returns table (feed_id uuid, url text, etag text, last_modified text)
language sql
set search_path = ''
as $$
  with due as (
    select f.id
      from public.feeds f
      left join public.feed_versions v on v.id = f.newest_version_id
      where f.id in (select s.feed_id from public.subscriptions s where s.owner_id = p_owner)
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

-- record_feed_fetch: a check's fetch that stored nothing (UPD-3, UPD-4). With
-- no error, the feed answered 304 Not Modified: its newest version is read
-- now and a failure is cleared. With an error, the reason is recorded, and
-- the failures' start is kept if they had started already.
create function public.record_feed_fetch(p_feed_id uuid, p_error text)
returns void
language plpgsql
set search_path = ''
as $$
begin
  if p_error is null then
    update public.feed_versions v
      set read_at = now()
      from public.feeds f
      where f.id = p_feed_id and v.id = f.newest_version_id;
    update public.feeds
      set fetched_at = now(), fetch_error = null, failing_since = null
      where id = p_feed_id;
  else
    update public.feeds
      set fetched_at = now(), fetch_error = p_error, failing_since = coalesce(failing_since, now())
      where id = p_feed_id;
  end if;
end;
$$;

-- delete_unused_feed_data: deletes what DATA-7 no longer keeps, and returns
-- how many versions, feeds and item revisions it deleted. A version is kept
-- while a subscription accepts it, while it is the newest version of a feed
-- someone subscribes to, and for a day after it was last read. A feed is kept
-- while a subscription uses it, a version of it is kept, or an event names
-- one of its skills (`<feed ID>/<item ID>/<skill>`, KIND-7), so a removed
-- source added again gets its progress back (SRC-24). An item revision is
-- kept while a version uses it or an event names it. Media files come with
-- the media tables (MEDIA-8).
create function public.delete_unused_feed_data()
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
    where v.read_at < now() - interval '1 day'
      and not exists (select 1 from public.subscriptions s where s.accepted_version_id = v.id)
      and not exists (
        select 1 from public.feeds f
          where f.newest_version_id = v.id
            and exists (select 1 from public.subscriptions s where s.feed_id = f.id)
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

-- Only the source function executes them (DATA-1).
revoke execute on function public.feeds_to_check(text, integer, integer) from public, anon, authenticated;
grant execute on function public.feeds_to_check(text, integer, integer) to service_role;
revoke execute on function public.record_feed_fetch(uuid, text) from public, anon, authenticated;
grant execute on function public.record_feed_fetch(uuid, text) to service_role;
revoke execute on function public.delete_unused_feed_data() from public, anon, authenticated;
grant execute on function public.delete_unused_feed_data() to service_role;
