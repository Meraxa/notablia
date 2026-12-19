-- list hosted sources
-- docs/architecture/hosted-sources.md, "The source function" (HOST-4, HOST-5,
-- HOST-7), and data-model.md, "Functions" (DATA-1)

-- hosted_sources: a user's subscriptions to the feeds they own, each with its
-- accepted version's content hash. The source function reads it before it
-- counts a file: for the limit of 50 (HOST-4), the feed a new version goes to
-- (HOST-7), and a file the user already has (HOST-5).
create function public.hosted_sources(p_owner text)
returns table (subscription_id uuid, feed_id uuid, accepted_version_id uuid, content_hash text)
language sql
stable
set search_path = ''
as $$
  select s.id, s.feed_id, s.accepted_version_id, v.content_hash
    from public.subscriptions s
    join public.feeds f on f.id = s.feed_id
    join public.feed_versions v on v.id = s.accepted_version_id
    where s.owner_id = p_owner and f.owner_id = p_owner
    order by s.created_at, s.id;
$$;

-- Only the source function executes it (DATA-1).
revoke execute on function public.hosted_sources(text) from public, anon, authenticated;
grant execute on function public.hosted_sources(text) to service_role;
