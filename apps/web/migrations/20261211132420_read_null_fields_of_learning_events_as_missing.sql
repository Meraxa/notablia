-- read null fields of learning events as missing
-- docs/architecture/sync.md (SYNC-2): a review's feedback and a feedback's
-- rating may come as JSON null, as the app sends them, or be left out. The
-- first version of save_learning_events took only the latter: `-> 'rating'`
-- is SQL null only for a missing key, `->> 'rating'` also for JSON null.
-- The function is otherwise unchanged; its grants stay.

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
           and v_event ->> 'rating' is null),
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
