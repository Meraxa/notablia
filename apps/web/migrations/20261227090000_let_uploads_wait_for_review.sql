-- let uploads wait for review
-- docs/architecture/uploads.md (UP-13)
--
-- store_upload: with p_review, which upload.mjs --review sets for content the
-- user hasn't seen, nothing is accepted. A new source waits until
-- the user adds it, like an agent's (HOST-17), and a new version of one the
-- user has waits as an update; Update automatically is off from then on. A
-- source that waits keeps waiting when it is uploaded again. `result` can also
-- be `waits-to-be-added`. It is otherwise unchanged.
--
-- The source function is deployed on its own. One that doesn't know p_review
-- yet calls this function without it, and one that knows it already is refused
-- by a database without it, so nothing is ever accepted by mistake.
drop function public.store_upload(uuid, integer, jsonb);

create function public.store_upload(
  p_upload uuid, p_parts integer, p_version jsonb, p_review boolean default false
)
returns jsonb
language plpgsql
set search_path = ''
as $$
declare
  v_owner        text := p_version ->> 'p_owner';
  v_feed         uuid := (p_version ->> 'p_feed_id')::uuid;
  v_accept       boolean;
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
  -- The first upload of a source switches Update automatically on (UP-11).
  v_accept := not p_review
    and (v_subscription.id is null or v_subscription.auto_update or v_origin <> 'repository');

  select s.feed_id, s.version_id into v_feed, v_version
    from public.store_feed_version_from_parts(p_upload, p_parts, p_version) as s;
  -- For a hosted feed, fetched_at is the last upload (UP-9).
  update public.feeds set origin = 'repository', fetched_at = now() where id = v_feed;
  select * into v_counts from public.count_changes(v_before, v_version);

  if v_subscription.id is null then
    insert into public.subscriptions (owner_id, feed_id, accepted_version_id, auto_update)
      values (v_owner, v_feed, case when v_accept then v_version end, v_accept);
  elsif v_accept then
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
  elsif p_review then
    update public.subscriptions set auto_update = false where id = v_subscription.id;
  end if;

  return pg_catalog.jsonb_build_object(
    'feed_id', v_feed,
    'result', case
      when v_subscription.id is null and v_accept then 'added'
      when v_version = v_before then 'unchanged'
      when v_accept then 'updated'
      when v_subscription.accepted_version_id is null then 'waits-to-be-added'
      else 'waits'
    end,
    'added', v_counts.added,
    'changed', v_counts.changed,
    'removed', v_counts.removed
  );
end;
$$;

revoke execute on function public.store_upload(uuid, integer, jsonb, boolean)
  from public, anon, authenticated;
grant execute on function public.store_upload(uuid, integer, jsonb, boolean) to service_role;
