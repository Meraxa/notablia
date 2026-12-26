-- store source descriptions, licenses and credits
-- docs/architecture/feed-format.md (FEED-14, FEED-15) and data-model.md,
-- "feed_versions" and "Functions" (DATA-1)

-- feed_versions keeps a source's description, license and credits from its
-- feed. authenticated reads them through the table's existing grant and
-- policy, like the title (DATA-2).
alter table public.feed_versions
  add column description text,
  add column license     text,
  add column credits     jsonb;

-- store_feed_version stores them too. They come last with defaults, so the
-- source function's calls without them keep working until it sends them.
-- The signature changes: drop and create it again, with its grants (DATA-1).
drop function public.store_feed_version(text, text, integer, integer, text, text, text, text, integer, jsonb, text, text);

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
  p_credits       jsonb default null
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

revoke execute on function public.store_feed_version(text, text, integer, integer, text, text, text, text, integer, jsonb, text, text, text, text, jsonb)
  from public, anon, authenticated;
grant execute on function public.store_feed_version(text, text, integer, integer, text, text, text, text, integer, jsonb, text, text, text, text, jsonb)
  to service_role;
