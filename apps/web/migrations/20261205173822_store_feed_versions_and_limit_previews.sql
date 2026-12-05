-- store feed versions and limit previews
-- docs/architecture/data-model.md, "source_previews" and "Functions" (DATA-1)

-- source_previews: one row per preview, for the limit of SRC-5. Only
-- service_role reaches it: no grant to anon or authenticated, and no policy.
create table public.source_previews (
  id           bigint generated always as identity primary key,
  owner_id     text not null references auth."user" (id) on delete cascade,
  requested_at timestamptz not null default now()
);

create index source_previews_owner_idx on public.source_previews (owner_id, requested_at);

alter table public.source_previews enable row level security;

-- Stores a feed's URL and, if its content hash is new, the version with its
-- item revisions and items, in one transaction. p_items holds one object per
-- learnable item: { item_id, position, revision, kind, content, policy, url }.
create function public.store_feed_version(
  p_url           text,
  p_content_hash  text,
  p_format        integer,
  p_title         text,
  p_author        text,
  p_homepage      text,
  p_language      text,
  p_skipped_count integer,
  p_items         jsonb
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
    where v.feed_id = v_feed and v.content_hash = p_content_hash;

  if v_version is null then
    insert into public.item_revisions (revision, kind, content)
      select i ->> 'revision', i ->> 'kind', i -> 'content'
        from jsonb_array_elements(p_items) as i
      on conflict (revision) do nothing;

    insert into public.feed_versions
        (feed_id, content_hash, format, title, author, homepage, language, item_count, skipped_count)
      values
        (v_feed, p_content_hash, p_format, p_title, p_author, p_homepage, p_language,
         jsonb_array_length(p_items), p_skipped_count)
      on conflict on constraint feed_versions_feed_id_content_hash_key do nothing
      returning id into v_version;

    if v_version is null then
      -- Another preview stored the same version at the same time.
      select v.id into v_version
        from public.feed_versions v
        where v.feed_id = v_feed and v.content_hash = p_content_hash;
    else
      insert into public.feed_version_items (version_id, item_id, position, revision, policy, url)
        select v_version, i ->> 'item_id', (i ->> 'position')::integer, i ->> 'revision',
               i ->> 'policy', i ->> 'url'
          from jsonb_array_elements(p_items) as i;
    end if;
  end if;

  return query select v_feed, v_version;
end;
$$;

-- Deletes the user's previews older than an hour, and records a new one
-- unless the user already has p_limit. Returns whether it recorded one.
create function public.record_source_preview(p_owner text, p_limit integer)
returns boolean
language plpgsql
set search_path = ''
as $$
declare
  v_count integer;
begin
  delete from public.source_previews p
    where p.owner_id = p_owner and p.requested_at < now() - interval '1 hour';
  select count(*) into v_count from public.source_previews p where p.owner_id = p_owner;
  if v_count >= p_limit then
    return false;
  end if;
  insert into public.source_previews (owner_id) values (p_owner);
  return true;
end;
$$;

-- Only service_role executes them (DATA-1). Postgres grants execute to
-- public by default, so take it back first.
revoke execute on function public.store_feed_version(text, text, integer, text, text, text, text, integer, jsonb)
  from public, anon, authenticated;
revoke execute on function public.record_source_preview(text, integer) from public, anon, authenticated;
grant execute on function public.store_feed_version(text, text, integer, text, text, text, text, integer, jsonb)
  to service_role;
grant execute on function public.record_source_preview(text, integer) to service_role;
