-- store large feeds in parts
-- docs/architecture/data-model.md, "feed_upload_parts" and "Functions"
-- (DATA-1, DATA-7, DATA-11)
--
-- The Data API takes at most 1 MiB in a signed request, but the items of a
-- feed of 5 MB need more (FEED-3). The source function sends such items as
-- text in parts, and the last request puts them together and stores the
-- version, in one transaction as before.

-- feed_upload_parts: the parts of the feeds being stored right now. Only
-- service_role reaches it: no grant to anon or authenticated, and no policy.
create table public.feed_upload_parts (
  upload_id   uuid not null,
  part        integer not null check (part >= 0),
  content     text not null,
  uploaded_at timestamptz not null default now(),
  primary key (upload_id, part)
);

alter table public.feed_upload_parts enable row level security;

create function public.store_feed_part(p_upload uuid, p_part integer, p_content text)
returns void
language sql
set search_path = ''
as $$
  insert into public.feed_upload_parts (upload_id, part, content)
    values (p_upload, p_part, p_content);
$$;

revoke execute on function public.store_feed_part(uuid, integer, text)
  from public, anon, authenticated;
grant execute on function public.store_feed_part(uuid, integer, text) to service_role;

-- store_feed_version_from_parts: calls store_feed_version with the arguments
-- in p_version and the items the parts hold, which it deletes. It stores
-- nothing unless all p_parts of them are there.
create function public.store_feed_version_from_parts(
  p_upload  uuid,
  p_parts   integer,
  p_version jsonb
) returns table (feed_id uuid, version_id uuid)
language plpgsql
set search_path = ''
as $$
declare
  v_found integer;
  v_items text;
begin
  with taken as (
    delete from public.feed_upload_parts p where p.upload_id = p_upload
      returning p.part, p.content
  )
  select count(*), string_agg(t.content, '' order by t.part) into v_found, v_items from taken t;
  if v_found <> p_parts then
    raise exception 'upload % has % of % parts', p_upload, v_found, p_parts using errcode = 'P0002';
  end if;

  return query select s.feed_id, s.version_id from public.store_feed_version(
    p_url           => p_version ->> 'p_url',
    p_content_hash  => p_version ->> 'p_content_hash',
    p_reader        => (p_version ->> 'p_reader')::integer,
    p_format        => (p_version ->> 'p_format')::integer,
    p_title         => p_version ->> 'p_title',
    p_author        => p_version ->> 'p_author',
    p_homepage      => p_version ->> 'p_homepage',
    p_language      => p_version ->> 'p_language',
    p_skipped_count => (p_version ->> 'p_skipped_count')::integer,
    p_items         => v_items::jsonb,
    p_etag          => p_version ->> 'p_etag',
    p_last_modified => p_version ->> 'p_last_modified',
    p_description   => p_version ->> 'p_description',
    p_license       => p_version ->> 'p_license',
    -- JSON's null isn't SQL's.
    p_credits       => nullif(p_version -> 'p_credits', 'null'::jsonb),
    p_owner         => p_version ->> 'p_owner',
    p_feed_id       => (p_version ->> 'p_feed_id')::uuid,
    p_origin        => p_version ->> 'p_origin',
    p_base_version  => (p_version ->> 'p_base_version')::uuid
  ) as s;
end;
$$;

revoke execute on function public.store_feed_version_from_parts(uuid, integer, jsonb)
  from public, anon, authenticated;
grant execute on function public.store_feed_version_from_parts(uuid, integer, jsonb)
  to service_role;

-- delete_unused_feed_data: also deletes the parts of an upload that was never
-- finished, after an hour (DATA-7). It is otherwise unchanged, and create or
-- replace keeps its grants (DATA-1).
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

  delete from public.feed_upload_parts p where p.uploaded_at < now() - interval '1 hour';

  return query select v_versions, v_feeds, v_revisions;
end;
$$;
