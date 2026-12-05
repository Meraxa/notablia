-- create feeds and subscriptions
-- docs/architecture/data-model.md (DATA-1 to DATA-4)
--
-- The five tables are created together: the read policies of the shared
-- tables look at subscriptions, and subscriptions reference feeds and
-- feed_versions. Each table's grants, row level security and policies follow
-- it here.
--
-- service_role, used only by the source function, gets every privilege on new
-- tables through the platform's default privileges and bypasses row level
-- security, so it needs no grant here (DATA-1). anon gets nothing (DATA-4).

-- feeds: one row per normalized feed URL (SRC-7), shared by its subscribers.
create table public.feeds (
  id         uuid primary key default gen_random_uuid(),
  url        text not null unique,
  created_at timestamptz not null default now()
);

alter table public.feeds enable row level security;

-- feed_versions: one row per distinct content of a feed.
create table public.feed_versions (
  id            uuid primary key default gen_random_uuid(),
  feed_id       uuid not null references public.feeds (id) on delete cascade,
  content_hash  text not null,
  format        integer not null,
  title         text not null,
  author        text,
  homepage      text,
  language      text not null,
  item_count    integer not null,
  skipped_count integer not null,
  fetched_at    timestamptz not null default now(),
  unique (feed_id, content_hash),
  -- Lets a subscription reference a version together with its feed (DATA-3).
  unique (id, feed_id)
);

alter table public.feed_versions enable row level security;

-- item_revisions: the content of each revision, stored once.
create table public.item_revisions (
  revision text primary key,
  kind     text not null,
  content  jsonb not null
);

alter table public.item_revisions enable row level security;

-- feed_version_items: which learnable items a version holds, in feed order.
create table public.feed_version_items (
  version_id uuid not null references public.feed_versions (id) on delete cascade,
  item_id    text not null,
  position   integer not null,
  revision   text not null references public.item_revisions (revision),
  policy     text not null,
  url        text,
  primary key (version_id, item_id),
  unique (version_id, position)
);

create index feed_version_items_revision_idx on public.feed_version_items (revision);

alter table public.feed_version_items enable row level security;

-- subscriptions: a user's sources, each with its accepted version.
create table public.subscriptions (
  id                  uuid primary key default gen_random_uuid(),
  owner_id            text not null default auth.uid() references auth."user" (id) on delete cascade,
  feed_id             uuid not null references public.feeds (id),
  accepted_version_id uuid not null,
  created_at          timestamptz not null default now(),
  unique (owner_id, feed_id),
  foreign key (accepted_version_id, feed_id) references public.feed_versions (id, feed_id)
);

create index subscriptions_feed_idx on public.subscriptions (feed_id);

alter table public.subscriptions enable row level security;

-- A user reads and inserts only their own subscriptions (DATA-3). Updating
-- and deleting come with M6. Only feed_id and accepted_version_id can be
-- inserted: id and owner_id take their defaults.
create policy "subscriptions_select_own" on public.subscriptions for select
  to authenticated using ((select auth.uid()) = owner_id);
create policy "subscriptions_insert_own" on public.subscriptions for insert
  to authenticated with check ((select auth.uid()) = owner_id);

grant select on public.subscriptions to authenticated;
grant insert (feed_id, accepted_version_id) on public.subscriptions to authenticated;

-- A user reads a feed, its versions and their items only while subscribed to
-- that feed (DATA-2). Each policy reads the caller's own subscriptions, or a
-- table whose policy does.
create policy "feeds_select_subscribed" on public.feeds for select
  to authenticated using (
    id in (select s.feed_id from public.subscriptions s where s.owner_id = (select auth.uid()))
  );

grant select on public.feeds to authenticated;

create policy "feed_versions_select_subscribed" on public.feed_versions for select
  to authenticated using (
    feed_id in (select s.feed_id from public.subscriptions s where s.owner_id = (select auth.uid()))
  );

grant select on public.feed_versions to authenticated;

create policy "feed_version_items_select_subscribed" on public.feed_version_items for select
  to authenticated using (
    version_id in (select v.id from public.feed_versions v)
  );

grant select on public.feed_version_items to authenticated;

create policy "item_revisions_select_subscribed" on public.item_revisions for select
  to authenticated using (
    revision in (select i.revision from public.feed_version_items i)
  );

grant select on public.item_revisions to authenticated;
