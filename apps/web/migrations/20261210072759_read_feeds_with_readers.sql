-- read feeds with readers
-- docs/architecture/data-model.md, "feed_versions" (DATA-5)
--
-- A version is identified by its feed, its content hash and the reader that
-- read it: READER of @notablia/feed, which goes up whenever the backend learns
-- a new kind or policy. Reading the same file with a newer reader stores a new
-- version, so items the old reader skipped (FEED-5) reach subscribers.
-- Versions stored so far were read by reader 1, which learned concepts only.
alter table public.feed_versions add column reader integer not null default 1;
alter table public.feed_versions alter column reader drop default;

alter table public.feed_versions drop constraint feed_versions_feed_id_content_hash_key;
alter table public.feed_versions
  add constraint feed_versions_feed_id_content_hash_reader_key unique (feed_id, content_hash, reader);

-- store_feed_version gains the reader, so its signature changes: drop and
-- create it again, with its grants (DATA-1).
drop function public.store_feed_version(text, text, integer, text, text, text, text, integer, jsonb);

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

  return query select v_feed, v_version;
end;
$$;

revoke execute on function public.store_feed_version(text, text, integer, integer, text, text, text, text, integer, jsonb)
  from public, anon, authenticated;
grant execute on function public.store_feed_version(text, text, integer, integer, text, text, text, text, integer, jsonb)
  to service_role;
