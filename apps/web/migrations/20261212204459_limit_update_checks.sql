-- limit update checks
-- docs/architecture/content-updates.md (UPD-24) and data-model.md,
-- "source_checks" and "Functions" (DATA-1)

-- source_checks: when each user's last update check began, for the limit of
-- UPD-24. Only service_role reaches it: no grant to anon or authenticated,
-- and no policy (DATA-1).
create table public.source_checks (
  owner_id   text primary key references auth."user" (id) on delete cascade,
  checked_at timestamptz not null default now()
);

alter table public.source_checks enable row level security;

-- Records a check for the user unless their last one began less than
-- p_seconds ago, and returns whether it recorded one. Two checks of one user
-- at once record one: the second's insert waits for the first's row, then
-- finds it recent, so its update matches nothing.
create function public.record_source_check(p_owner text, p_seconds integer)
returns boolean
language sql
set search_path = ''
as $$
  insert into public.source_checks as c (owner_id) values (p_owner)
    on conflict (owner_id) do update
      set checked_at = now()
      where c.checked_at <= now() - pg_catalog.make_interval(secs => p_seconds)
  returning true;
$$;

-- Only the source function executes it (DATA-1). Postgres grants execute to
-- public by default, so take it back first.
revoke execute on function public.record_source_check(text, integer) from public, anon, authenticated;
grant execute on function public.record_source_check(text, integer) to service_role;
