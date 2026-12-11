-- store settings on the account
-- docs/architecture/settings.md and data-model.md, "settings" (SET-1, SET-2,
-- SET-5, DATA-8)

-- settings: one row per user and setting the user changed.
create table public.settings (
  owner_id   text not null default auth.uid() references auth."user" (id) on delete cascade,
  name       text not null,
  value      jsonb not null,
  changed_at timestamptz not null,
  primary key (owner_id, name)
);

alter table public.settings enable row level security;

-- A user reads only their own settings (DATA-8).
create policy "settings_select_own" on public.settings for select
  to authenticated using ((select auth.uid()) = owner_id);

grant select on public.settings to authenticated;

-- A user writes settings only through save_settings (DATA-8): no insert,
-- update or delete grant. The function runs with its owner's rights, so it
-- can write, and writes only the caller's rows.
--
-- p_changes is an array of { name, value, changed_at }. Each change is stored
-- only if it is more recent than the stored one (SET-5); a change dated in the
-- future, by a device whose clock is ahead, counts as made now, so it can't
-- block later changes. An unknown name or a value out of range refuses the
-- whole call (SET-1). Returns all of the caller's settings afterwards.
create function public.save_settings(p_changes jsonb)
returns table (name text, value jsonb, changed_at timestamptz)
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_owner  text := auth.uid();
  v_change jsonb;
  v_name   text;
  v_value  jsonb;
  v_min    integer;
  v_max    integer;
begin
  if v_owner is null then
    raise exception 'save_settings needs a signed-in user' using errcode = '42501';
  end if;
  if jsonb_typeof(p_changes) is distinct from 'array' then
    raise exception 'save_settings takes an array of changes' using errcode = '22023';
  end if;

  for v_change in select c from jsonb_array_elements(p_changes) as c loop
    v_name := v_change ->> 'name';
    v_value := v_change -> 'value';
    -- The settings and their ranges (settings.md, "The settings").
    case v_name
      when 'new-per-day' then v_min := 0; v_max := 50;
      when 'quotes-per-day' then v_min := 0; v_max := 10;
      when 'session-size' then v_min := 5; v_max := 100;
      else raise exception 'unknown setting %', coalesce(v_name, 'null') using errcode = '22023';
    end case;
    if jsonb_typeof(v_value) is distinct from 'number'
       or (v_value #>> '{}')::numeric <> trunc((v_value #>> '{}')::numeric)
       or (v_value #>> '{}')::numeric not between v_min and v_max then
      raise exception '% must be a whole number from % to %', v_name, v_min, v_max
        using errcode = '22023';
    end if;
    if v_change ->> 'changed_at' is null then
      raise exception 'the change of % has no time', v_name using errcode = '22023';
    end if;

    insert into public.settings as s (owner_id, name, value, changed_at)
      values (v_owner, v_name, v_value, least((v_change ->> 'changed_at')::timestamptz, now()))
      on conflict on constraint settings_pkey do update
        set value = excluded.value, changed_at = excluded.changed_at
        where s.changed_at < excluded.changed_at;
  end loop;

  return query
    select s.name, s.value, s.changed_at from public.settings s where s.owner_id = v_owner
    order by s.name;
end;
$$;

-- Users execute it as themselves (DATA-8). Postgres grants execute to public
-- by default, so take it back first.
revoke execute on function public.save_settings(jsonb) from public, anon;
grant execute on function public.save_settings(jsonb) to authenticated;
