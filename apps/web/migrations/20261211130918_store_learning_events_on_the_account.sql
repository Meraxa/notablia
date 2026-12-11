-- store learning events on the account
-- docs/architecture/sync.md and data-model.md, "learning_events" (SYNC-2 to
-- SYNC-5, DATA-9)

-- learning_events: every rating (SCH-15) and every feedback on a quote
-- (RES-6) of a user, from every device, numbered per user in the order the
-- backend stored them (SYNC-3).
create table public.learning_events (
  owner_id    text not null default auth.uid() references auth."user" (id) on delete cascade,
  number      bigint not null check (number > 0),
  id          uuid not null,
  kind        text not null check (kind in ('review', 'resurface')),
  skill_id    text not null check (skill_id <> ''),
  revision    text not null check (revision <> ''),
  rating      smallint check (rating between 1 and 4),
  feedback    text check (feedback in ('less', 'fine', 'more')),
  shown_at    timestamptz not null,
  answered_at timestamptz not null,
  utc_offset  smallint not null check (utc_offset between -720 and 840),
  stored_at   timestamptz not null default now(),
  -- Devices fetch in this order (SYNC-5).
  primary key (owner_id, number),
  -- An event is stored once (SYNC-2).
  unique (owner_id, id),
  -- A review has a rating, a feedback on a quote has a feedback.
  check (
    (kind = 'review' and rating is not null and feedback is null)
    or (kind = 'resurface' and feedback is not null and rating is null)
  )
);

alter table public.learning_events enable row level security;

-- A user reads only their own events (DATA-9).
create policy "learning_events_select_own" on public.learning_events for select
  to authenticated using ((select auth.uid()) = owner_id);

grant select on public.learning_events to authenticated;

-- A user writes events only through save_learning_events (DATA-9): no insert,
-- update or delete grant. The function runs with its owner's rights, so it
-- can write, and writes only the caller's rows.
--
-- p_events is an array of at most 500 events, each { id, kind, skill_id,
-- revision, rating or feedback, shown_at, answered_at, utc_offset }. An event
-- whose ID the user already has is skipped (SYNC-2); an event that can't be
-- read refuses the whole call. Times later than now are stored as now
-- (SYNC-4). The new events are numbered after the user's highest number, in
-- the order they happened, under a lock per user, so two uploads of one user
-- are numbered one after the other (SYNC-3). Returns how many were new.
create function public.save_learning_events(p_events jsonb)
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
           and v_event -> 'feedback' is null)
         or (v_event ->> 'kind' = 'resurface'
           and (v_event ->> 'feedback') in ('less', 'fine', 'more')
           and v_event -> 'rating' is null),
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

-- Users execute it as themselves (DATA-9). Postgres grants execute to public
-- by default, so take it back first.
revoke execute on function public.save_learning_events(jsonb) from public, anon;
grant execute on function public.save_learning_events(jsonb) to authenticated;
