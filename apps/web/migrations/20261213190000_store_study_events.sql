-- store study events
-- docs/architecture/courses.md (CRS-9) and data-model.md, "learning_events"
--
-- A finished lesson is a learning event of the kind `study`: its skill is
-- `<feed ID>/<item ID>/study`, its revision the lesson's, and, like a reset,
-- it has neither a rating nor a feedback. Its shown and answered times are
-- both when the lesson was finished.

alter table public.learning_events
  drop constraint learning_events_kind_check,
  drop constraint learning_events_check,
  add constraint learning_events_kind_check
    check (kind in ('review', 'resurface', 'reset', 'study')),
  add constraint learning_events_check check (
    (kind = 'review' and rating is not null and feedback is null)
    or (kind = 'resurface' and feedback is not null and rating is null)
    or (kind in ('reset', 'study') and rating is null and feedback is null)
  );

-- save_learning_events takes study events too; it is otherwise unchanged,
-- and create or replace keeps its grants (DATA-9).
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
  );
  get diagnostics v_stored = row_count;

  return v_stored;
end;
$$;
