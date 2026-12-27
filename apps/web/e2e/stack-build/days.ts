import { createClient } from "@aws-amplifygen3/backend-client-js";
import { READER, revision } from "@notablia/feed";
import { expect, type Page } from "@playwright/test";
import { type TestUser, testUser } from "../client";

// Days of learning in a production build: a source whose ID, and so every draw,
// is fixed, and a page whose clock is behind.

const BACKEND = "http://localhost:3001";

export const admin = createClient(BACKEND, {
  awsCredentialsProvider: async () => ({ accessKeyId: "local", secretAccessKey: "local" }),
});

export function must<T>({ data, error }: { data: T; error: { message: string } | null }): T {
  if (error) throw new Error(error.message);
  return data;
}

/** Removes the source with this ID. */
export async function removeSource(feedId: string) {
  await admin.from("subscriptions").delete().eq("feed_id", feedId);
  await admin.from("feeds").delete().eq("id", feedId);
}

/**
 * Gives the test user a source with this ID, which decides how its items are
 * practised and when (VOC-2, VOC-6, EX-2): a source added in the app gets a
 * random one. Resolves to the user's ID.
 */
export async function giveSource(
  user: TestUser,
  feedId: string,
  title: string,
  items: readonly { id: string; kind: string; content: Record<string, unknown> }[],
): Promise<string> {
  const client = createClient(BACKEND, "hpk_v1.local", { auth: { authMode: "token" } });
  const { error } = await client.auth.signIn.email(testUser(user));
  if (error) throw new Error(error.message);
  const session = (await client.auth.getSession()).data.session;
  if (!session) throw new Error("no session");
  const userId = session.user.id;

  await removeSource(feedId);
  const rows = await Promise.all(
    items.map(async ({ id, kind, content }, position) => ({
      item_id: id,
      position,
      revision: await revision({ kind, ...content }),
      kind,
      content,
      policy: "memorize",
      url: null,
    })),
  );
  // The app stores a source and its items at once; only these tests, which need
  // a fixed ID, store them one after the other. In between, the cleanup of
  // unused data that other tests set off can delete the source (DATA-7).
  let stored: Array<{ version_id: string }> = [];
  await expect(async () => {
    must(await admin.from("feeds").upsert({ id: feedId, owner_id: userId, origin: "file" }));
    stored = must(
      await admin.rpc("store_feed_version", {
        p_url: null,
        p_owner: userId,
        p_feed_id: feedId,
        p_content_hash: `sha256:${feedId}`,
        p_reader: READER,
        p_format: 1,
        p_title: title,
        p_author: null,
        p_homepage: null,
        p_language: "en",
        p_skipped_count: 0,
        p_items: rows,
      }),
    ) as Array<{ version_id: string }>;
  }).toPass({ timeout: 10_000 });
  must(
    await admin.from("subscriptions").insert({
      owner_id: userId,
      feed_id: feedId,
      accepted_version_id: stored[0]?.version_id,
    }),
  );
  return userId;
}

/** Every rating of the user in the account, in order, by the skill's ID without its source's. */
export async function storedRatings(userId: string, feedId: string): Promise<[string, number][]> {
  const events = must(
    await admin
      .from("learning_events")
      .select("skill_id, rating")
      .eq("owner_id", userId)
      .order("number"),
  ) as Array<{ skill_id: string; rating: number }>;
  return events.map(({ skill_id, rating }) => [skill_id.replace(`${feedId}/`, ""), rating]);
}

/** In the page's local storage: how many milliseconds its clock is behind. */
export const BEHIND = "e2e.behind";
export const MINUTE = 60_000;
export const DAY = 24 * 60 * MINUTE;

/**
 * Runs in the page before the app. Playwright's own clock doesn't work here:
 * Dexie tells a date by its constructor being the global `Date`, which isn't
 * so with that clock, and live queries then miss a source that arrives.
 */
export function shiftClock(key: string) {
  const RealDate = Date;
  const now = () => RealDate.now() - Number(localStorage.getItem(key) ?? 0);
  const shifted = new Proxy(RealDate, {
    construct: (target, args) => Reflect.construct(target, args.length === 0 ? [now()] : args),
    get: (target, name) => (name === "now" ? now : Reflect.get(target, name)),
  });
  RealDate.prototype.constructor = shifted;
  globalThis.Date = shifted;
}

/** Sets the page's clock `behind` the real one; the account gets no answers from the future. */
export const setBehind = (page: Page, behind: number) =>
  page.evaluate(([key, value]) => localStorage.setItem(key, value), [BEHIND, String(behind)]);
