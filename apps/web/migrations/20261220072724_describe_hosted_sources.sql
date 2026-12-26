-- describe hosted sources
-- docs/architecture/mcp-server.md (MCP-13 to MCP-17, list_sources) and
-- data-model.md, "Functions" (DATA-1)

-- hosted_sources: each of the user's hosted sources with what the MCP
-- server's tools tell an agent too: its origin (HOST-6), and its newest
-- version with its content hash, title, author and item counts by policy, as
-- a preview counts them (SRC-6). Everything comes in one call, so the tools
-- see one state of the user's sources. The return type changes: drop and
-- create it again, with its grants.
drop function public.hosted_sources(text);

create function public.hosted_sources(p_owner text)
returns table (
  subscription_id     uuid,
  feed_id             uuid,
  origin              text,
  accepted_version_id uuid,
  content_hash        text,
  newest_version_id   uuid,
  newest_content_hash text,
  title               text,
  author              text,
  skipped_count       integer,
  policy_counts       jsonb
)
language sql
stable
set search_path = ''
as $$
  select s.id, s.feed_id, f.origin, s.accepted_version_id, a.content_hash,
         n.id, n.content_hash, n.title, n.author, n.skipped_count,
         coalesce(
           (
             select pg_catalog.jsonb_object_agg(c.policy, c.items)
               from (
                 select i.policy, count(*) as items
                   from public.feed_version_items i
                   where i.version_id = n.id
                   group by i.policy
               ) c
           ),
           '{}'::jsonb
         )
    from public.subscriptions s
    join public.feeds f on f.id = s.feed_id
    join public.feed_versions n on n.id = f.newest_version_id
    left join public.feed_versions a on a.id = s.accepted_version_id
    where s.owner_id = p_owner and f.owner_id = p_owner
    order by s.created_at, s.id;
$$;

-- Only the source function executes it (DATA-1).
revoke execute on function public.hosted_sources(text) from public, anon, authenticated;
grant execute on function public.hosted_sources(text) to service_role;
