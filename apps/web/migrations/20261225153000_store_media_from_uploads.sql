-- store media from uploads
-- docs/architecture/uploads.md (UP-6 to UP-11), media.md (MEDIA-3, MEDIA-4,
-- MEDIA-8, MEDIA-13) and data-model.md (DATA-1, DATA-3, DATA-7)
--
-- Together, because an upload needs all of it at once:
-- - which files notablia has, who uploaded them, and which revisions use them,
-- - store_feed_version links revisions to their files, and stores a hosted
--   version only when its owner has each of them,
-- - store_upload stores a repository's version and accepts it,
-- - and unused files are claimed, deleted from the bucket and forgotten.
--
-- The files themselves are in the media bucket, which a transaction can't
-- cover. So a row in media exists before its file does (stored_at is null
-- until the file is there) and after it is gone (deleting_at), and nobody
-- counts on a file in either state.

-- media: every file notablia has, once, by its SHA-256. Only service_role
-- reaches these three tables: no grant to anon or authenticated, no policy.
create table public.media (
  sha256      text primary key check (sha256 ~ '^[0-9a-f]{64}$'),
  type        text not null,
  bytes       integer not null check (bytes > 0),
  stored_at   timestamptz,
  deleting_at timestamptz
);

alter table public.media enable row level security;

-- item_revision_media: the files each revision uses. sha256 is no reference:
-- an address's feed names files before notablia has them (MEDIA-6).
create table public.item_revision_media (
  revision text not null references public.item_revisions (revision) on delete cascade,
  sha256   text not null check (sha256 ~ '^[0-9a-f]{64}$'),
  primary key (revision, sha256)
);

create index item_revision_media_sha256_idx on public.item_revision_media (sha256);

alter table public.item_revision_media enable row level security;

-- media_uploads: who sent which file, until a source of theirs uses it or a
-- day has passed (UP-6, UP-7).
create table public.media_uploads (
  owner_id    text not null references auth."user" (id) on delete cascade,
  sha256      text not null references public.media (sha256) on delete cascade,
  uploaded_at timestamptz not null default now(),
  primary key (owner_id, sha256)
);

create index media_uploads_sha256_idx on public.media_uploads (sha256);

alter table public.media_uploads enable row level security;

-- Uploading a file and storing a version hold the lock 'media' shared,
-- claiming unused files holds it alone. So a file is never claimed while a
-- version that uses it is being stored.

-- user_media: those of the given files the user has, with their sizes: files
-- they uploaded, and files their hosted feeds use. A feed with an address
-- doesn't count, since anyone can name a file's hash in one (UP-6). One JSON
-- object, because the Data API returns at most 1,000 rows.
create function public.user_media(p_owner text, p_hashes text[])
returns jsonb
language sql
stable
set search_path = ''
as $$
  with own as materialized (
    select u.sha256 from public.media_uploads u where u.owner_id = p_owner
    union
    select r.sha256
      from public.feeds f
      join public.feed_versions v on v.feed_id = f.id
      join public.feed_version_items i on i.version_id = v.id
      join public.item_revision_media r on r.revision = i.revision
      where f.owner_id = p_owner
  )
  select coalesce(pg_catalog.jsonb_object_agg(m.sha256, m.bytes), '{}'::jsonb)
    from own
    join public.media m on m.sha256 = own.sha256
    where own.sha256 in (select pg_catalog.unnest(p_hashes))
      and m.stored_at is not null
      and m.deleting_at is null;
$$;

revoke execute on function public.user_media(text, text[]) from public, anon, authenticated;
grant execute on function public.user_media(text, text[]) to service_role;

-- begin_media_upload: records that the user sent a file, before it is put
-- into the bucket. Returns `send` when the bucket still needs it, `stored`
-- when it has it, `full` when the user's files that no source uses yet would
-- pass p_limit bytes (UP-7), and `busy` while the file is being deleted.
create function public.begin_media_upload(
  p_owner text, p_sha256 text, p_type text, p_bytes integer, p_limit bigint
) returns text
language plpgsql
set search_path = ''
as $$
declare
  v_media public.media;
begin
  perform pg_catalog.pg_advisory_xact_lock_shared(pg_catalog.hashtextextended('media', 0));
  -- One after another for each user, so parallel uploads can't pass the limit.
  perform pg_catalog.pg_advisory_xact_lock(
    pg_catalog.hashtextextended('media_uploads:' || p_owner, 0)
  );
  if (
    select coalesce(sum(m.bytes), 0) + p_bytes
      from public.media_uploads u
      join public.media m on m.sha256 = u.sha256
      where u.owner_id = p_owner and u.sha256 <> p_sha256
  ) > p_limit then
    return 'full';
  end if;
  insert into public.media (sha256, type, bytes) values (p_sha256, p_type, p_bytes)
    on conflict (sha256) do nothing;
  select * into v_media from public.media m where m.sha256 = p_sha256;
  if v_media.deleting_at is not null then
    return 'busy';
  end if;
  insert into public.media_uploads (owner_id, sha256) values (p_owner, p_sha256)
    on conflict (owner_id, sha256) do update set uploaded_at = now();
  return case when v_media.stored_at is null then 'send' else 'stored' end;
end;
$$;

revoke execute on function public.begin_media_upload(text, text, text, integer, bigint)
  from public, anon, authenticated;
grant execute on function public.begin_media_upload(text, text, text, integer, bigint)
  to service_role;

-- finish_media_upload: the file is in the bucket now.
create function public.finish_media_upload(p_sha256 text)
returns void
language sql
set search_path = ''
as $$
  update public.media set stored_at = now() where sha256 = p_sha256 and stored_at is null;
$$;

revoke execute on function public.finish_media_upload(text) from public, anon, authenticated;
grant execute on function public.finish_media_upload(text) to service_role;

-- claim_unused_media: marks up to p_limit files that nobody uses (MEDIA-8)
-- nor uploaded in the last day (UP-7) as being deleted, and returns them. The
-- source function deletes them from the bucket and then calls forget_media.
-- One it never got to is claimed again after 10 minutes, long after the
-- function's 30 seconds ended.
create function public.claim_unused_media(p_limit integer)
returns text[]
language plpgsql
set search_path = ''
as $$
declare
  v_claimed text[];
begin
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('media', 0));
  delete from public.media_uploads u where u.uploaded_at < now() - interval '1 day';
  with unused as (
    select m.sha256
      from public.media m
      where (m.deleting_at is null or m.deleting_at < now() - interval '10 minutes')
        and not exists (select 1 from public.media_uploads u where u.sha256 = m.sha256)
        and not exists (select 1 from public.item_revision_media r where r.sha256 = m.sha256)
      limit p_limit
  ), claimed as (
    update public.media m set deleting_at = now()
      from unused where m.sha256 = unused.sha256
      returning m.sha256
  )
  select coalesce(pg_catalog.array_agg(c.sha256), '{}') into v_claimed from claimed c;
  return v_claimed;
end;
$$;

revoke execute on function public.claim_unused_media(integer) from public, anon, authenticated;
grant execute on function public.claim_unused_media(integer) to service_role;

create function public.forget_media(p_hashes text[])
returns void
language sql
set search_path = ''
as $$
  delete from public.media m where m.sha256 = any (p_hashes) and m.deleting_at is not null;
$$;

revoke execute on function public.forget_media(text[]) from public, anon, authenticated;
grant execute on function public.forget_media(text[]) to service_role;

-- feeds.origin: also repository, from a source's first upload on (UP-9).
alter table public.feeds drop constraint feeds_origin_check;
alter table public.feeds
  add constraint feeds_origin_check check (
    (origin is null) = (owner_id is null)
    and (origin is null or origin in ('file', 'agent', 'repository'))
  );

-- check_subscription: a source from a repository has Update automatically
-- (DATA-3, UP-11). It is otherwise unchanged, and create or replace keeps its
-- grants.
create or replace function public.check_subscription()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_feed_owner text;
  v_hosted     boolean;
  v_origin     text;
begin
  select f.owner_id, f.url is null, f.origin into v_feed_owner, v_hosted, v_origin
    from public.feeds f where f.id = new.feed_id;
  if not coalesce(v_hosted, false) then
    return new;
  end if;
  if v_feed_owner is distinct from new.owner_id then
    raise exception 'only its owner subscribes to a hosted feed' using errcode = '42501';
  end if;
  if new.auto_update and v_origin <> 'repository' then
    raise exception 'only a hosted feed from a repository has Update automatically' using errcode = '23514';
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
      raise exception 'a user has at most 50 sources from files, agents and repositories' using errcode = '23514';
    end if;
  end if;
  return new;
end;
$$;

-- store_feed_version: links the revisions to the files each item of p_items
-- names in `media`, a list of hashes. A hosted version is refused unless its
-- owner has each file (MEDIA-13); once it is stored, it shows that they do,
-- so their upload records go. It is otherwise unchanged, and create or
-- replace keeps its grants (DATA-1).
create or replace function public.store_feed_version(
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
  v_media   text[];
  v_has     jsonb;
begin
  select pg_catalog.array_agg(distinct f.sha256) into v_media
    from jsonb_array_elements(p_items) as i,
         jsonb_array_elements_text(i -> 'media') as f (sha256);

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
    if v_origin not in ('file', 'agent') then
      raise exception 'only store_upload stores a feed from a repository' using errcode = '22023';
    end if;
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

  if v_media is not null and p_owner is not null then
    perform pg_catalog.pg_advisory_xact_lock_shared(pg_catalog.hashtextextended('media', 0));
    v_has := public.user_media(p_owner, v_media);
    if not v_has operator(pg_catalog.?&) v_media then
      raise exception 'the owner lacks a file the feed names' using errcode = 'P0002';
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

    insert into public.item_revision_media (revision, sha256)
      select i ->> 'revision', f.sha256
        from jsonb_array_elements(p_items) as i,
             jsonb_array_elements_text(i -> 'media') as f (sha256)
      on conflict (revision, sha256) do nothing;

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

  if v_media is not null and p_owner is not null then
    delete from public.media_uploads u where u.owner_id = p_owner and u.sha256 = any (v_media);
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

-- count_changes: how many items a version adds, changes and removes compared
-- with another, as compareVersions of @notablia/feed counts them (UPD-5).
create function public.count_changes(p_from uuid, p_to uuid)
returns table (added integer, changed integer, removed integer)
language sql
stable
set search_path = ''
as $$
  select count(*) filter (where a.item_id is null)::integer,
         count(*) filter (where (a.revision, a.policy) <> (b.revision, b.policy))::integer,
         count(*) filter (where b.item_id is null)::integer
    from (select * from public.feed_version_items i where i.version_id = p_from) a
    full join (select * from public.feed_version_items i where i.version_id = p_to) b
      on b.item_id = a.item_id;
$$;

revoke execute on function public.count_changes(uuid, uuid) from public, anon, authenticated;
grant execute on function public.count_changes(uuid, uuid) to service_role;

-- store_upload: stores a repository's version from its parts, like
-- store_feed_version_from_parts, and in the same transaction makes the source
-- one from a repository (UP-9), adds a new one (UP-10), and accepts the
-- version while Update automatically is on, which the first upload switches
-- on (UP-11). Returns the feed's ID, what happened (`added`, `updated`,
-- `waits` for the user's review, or `unchanged`), and the counts compared
-- with the feed's newest version until now.
create function public.store_upload(p_upload uuid, p_parts integer, p_version jsonb)
returns jsonb
language plpgsql
set search_path = ''
as $$
declare
  v_owner        text := p_version ->> 'p_owner';
  v_feed         uuid := (p_version ->> 'p_feed_id')::uuid;
  v_origin       text;
  v_before       uuid;
  v_version      uuid;
  v_subscription public.subscriptions;
  v_counts       record;
  v_accepted     record;
begin
  if v_feed is not null then
    select f.origin, f.newest_version_id into v_origin, v_before
      from public.feeds f where f.id = v_feed and f.owner_id = v_owner for update;
    select * into v_subscription
      from public.subscriptions s where s.feed_id = v_feed and s.owner_id = v_owner for update;
    if v_subscription.id is null then
      raise exception 'the owner has no source %', v_feed using errcode = 'P0002';
    end if;
  end if;

  select s.feed_id, s.version_id into v_feed, v_version
    from public.store_feed_version_from_parts(p_upload, p_parts, p_version) as s;
  -- For a hosted feed, fetched_at is the last upload (UP-9).
  update public.feeds set origin = 'repository', fetched_at = now() where id = v_feed;
  select * into v_counts from public.count_changes(v_before, v_version);

  if v_subscription.id is null then
    insert into public.subscriptions (owner_id, feed_id, accepted_version_id, auto_update)
      values (v_owner, v_feed, v_version, true);
  elsif v_subscription.auto_update or v_origin <> 'repository' then
    select * into v_accepted
      from public.count_changes(v_subscription.accepted_version_id, v_version);
    if v_subscription.accepted_version_id is null
      or (v_accepted.added, v_accepted.changed, v_accepted.removed) = (0, 0, 0)
    then
      -- A source the user hadn't added yet, or nothing to tell (UPD-6).
      update public.subscriptions
        set accepted_version_id = v_version, auto_update = true
        where id = v_subscription.id;
    else
      update public.subscriptions
        set accepted_version_id = v_version,
            auto_update = true,
            updated_at = now(),
            updated_new = v_accepted.added,
            updated_changed = v_accepted.changed,
            updated_removed = v_accepted.removed
        where id = v_subscription.id;
    end if;
  end if;

  return pg_catalog.jsonb_build_object(
    'feed_id', v_feed,
    'result', case
      when v_subscription.id is null then 'added'
      when v_version = v_before then 'unchanged'
      when v_subscription.auto_update or v_origin <> 'repository' then 'updated'
      else 'waits'
    end,
    'added', v_counts.added,
    'changed', v_counts.changed,
    'removed', v_counts.removed
  );
end;
$$;

revoke execute on function public.store_upload(uuid, integer, jsonb)
  from public, anon, authenticated;
grant execute on function public.store_upload(uuid, integer, jsonb) to service_role;
