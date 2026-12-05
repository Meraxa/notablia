-- index subscriptions by accepted version
-- Covers the foreign key to feed_versions (id, feed_id), so deleting or
-- changing a version doesn't scan every subscription.
create index subscriptions_accepted_version_idx on public.subscriptions (accepted_version_id, feed_id);
