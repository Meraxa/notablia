-- never reuse event numbers
-- docs/architecture/sync.md (SYNC-3) and data-model.md, "learning_event_numbers"

-- learning_event_numbers: the highest number a user's events ever had. It
-- outlives the events: remove_hosted_source deletes events (HOST-13), and
-- numbering after the highest one left gave their numbers to new events,
-- which devices that had fetched past them never saw (SYNC-5). Only
-- save_learning_events writes it: no grant to anon or authenticated, and no
-- policy (DATA-1).
create table public.learning_event_numbers (
  owner_id text primary key references auth."user" (id) on delete cascade,
  highest  bigint not null check (highest >= 0)
);

alter table public.learning_event_numbers enable row level security;

insert into public.learning_event_numbers (owner_id, highest)
  select e.owner_id, max(e.number) from public.learning_events e group by e.owner_id;

-- save_learning_events: as before, except that new events are numbered after
-- the highest number ever given, not the highest one left (SYNC-3).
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
  -- The highest event is asked for too, for one stored while this migration ran.
  select greatest(
      coalesce((select n.highest from public.learning_event_numbers n where n.owner_id = v_owner), 0),
      coalesce((select max(e.number) from public.learning_events e where e.owner_id = v_owner), 0)
    ) into v_highest;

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

  if v_stored > 0 then
    insert into public.learning_event_numbers (owner_id, highest)
      values (v_owner, v_highest + v_stored)
      on conflict (owner_id) do update set highest = excluded.highest;
  end if;

  return v_stored;
end;
$$;
