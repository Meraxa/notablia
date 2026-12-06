-- count previews one at a time
-- docs/architecture/data-model.md, "Functions" (SRC-5)
--
-- record_source_preview counted a user's previews and then inserted one, so
-- parallel previews of one user could all see the same count and all pass
-- the limit. Each call now takes a lock for its user first, so a user's
-- previews are counted one after another; other users don't wait.
-- create or replace keeps the function's grants (service_role only).
create or replace function public.record_source_preview(p_owner text, p_limit integer)
returns boolean
language plpgsql
set search_path = ''
as $$
declare
  v_count integer;
begin
  -- Held until the transaction ends, so the count and the insert can't interleave.
  perform pg_catalog.pg_advisory_xact_lock(
    pg_catalog.hashtextextended('record_source_preview:' || p_owner, 0)
  );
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
