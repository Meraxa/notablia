// Settings on the account (docs/architecture/settings.md and data-model.md,
// "settings"). Runs in Node against the local stack's Data API as two users,
// signed out, and as service_role to clean up: SQL can't stand in for a user,
// because it bypasses row level security.
import { createClient } from "@aws-amplifygen3/backend-client-js";
import { expect, test } from "@playwright/test";

const BACKEND = "http://localhost:3001";
const PUBLISHABLE_KEY = "hpk_v1.local";

type Client = ReturnType<typeof createClient>;
type Row = { name: string; value: unknown; changed_at: string };

async function signedIn(prefix: "E2E" | "E2E_OTHER"): Promise<{ client: Client; id: string }> {
  const email = process.env[`${prefix}_EMAIL`];
  const password = process.env[`${prefix}_PASSWORD`];
  if (!email || !password) throw new Error("e2e/global-setup.ts didn't run");
  const client = createClient(BACKEND, PUBLISHABLE_KEY, { auth: { authMode: "token" } });
  const { error } = await client.auth.signIn.email({ email, password });
  if (error) throw new Error(error.message);
  const id = (await client.auth.getSession()).data.session?.user.id;
  if (!id) throw new Error("no session");
  return { client, id };
}

const admin = createClient(BACKEND, {
  awsCredentialsProvider: async () => ({ accessKeyId: "local", secretAccessKey: "local" }),
});

let owner: { client: Client; id: string };
let other: { client: Client; id: string };

/** Saves changes as `who`; the settings afterwards, or the error's code. */
async function save(who: Client, changes: unknown) {
  const { data, error } = await who.rpc("save_settings", { p_changes: changes });
  return { rows: (data ?? []) as Row[], code: error?.code };
}

const values = (rows: Row[]) => Object.fromEntries(rows.map((row) => [row.name, row.value]));

test.describe.configure({ mode: "serial" });

test.beforeAll(async () => {
  [owner, other] = await Promise.all([signedIn("E2E"), signedIn("E2E_OTHER")]);
  await admin.from("settings").delete().in("owner_id", [owner.id, other.id]);
});

test.afterAll(async () => {
  await admin.from("settings").delete().in("owner_id", [owner.id, other.id]);
});

test("SET-2, DATA-8: a user saves settings with when they changed, and reads them back", async () => {
  const result = await save(owner.client, [
    { name: "session-size", value: 30, changed_at: "2026-12-01T10:00:00Z" },
    { name: "quotes-per-day", value: 5, changed_at: "2026-12-01T10:00:00Z" },
  ]);
  expect(result.code).toBeUndefined();
  expect(values(result.rows)).toEqual({ "quotes-per-day": 5, "session-size": 30 });
  const read = await owner.client.from("settings").select("name, value, changed_at").order("name");
  expect(read.data).toEqual([
    { name: "quotes-per-day", value: 5, changed_at: expect.stringMatching(/^2026-12-01T10:00:00/) },
    { name: "session-size", value: 30, changed_at: expect.stringMatching(/^2026-12-01T10:00:00/) },
  ]);
});

test("SET-5: the more recent change wins, whatever order the changes arrive in", async () => {
  const older = await save(owner.client, [
    { name: "session-size", value: 10, changed_at: "2026-11-30T10:00:00Z" },
  ]);
  expect(values(older.rows)["session-size"]).toBe(30);
  const newer = await save(owner.client, [
    { name: "session-size", value: 40, changed_at: "2026-12-02T10:00:00Z" },
  ]);
  expect(values(newer.rows)["session-size"]).toBe(40);
});

test("a change dated in the future counts as made now", async () => {
  const future = await save(owner.client, [
    { name: "new-per-day", value: 20, changed_at: "2099-01-01T00:00:00Z" },
  ]);
  const stored = future.rows.find((row) => row.name === "new-per-day");
  expect(Date.parse(stored?.changed_at ?? "")).toBeLessThanOrEqual(Date.now() + 60_000);
  const later = await save(owner.client, [
    { name: "new-per-day", value: 15, changed_at: new Date(Date.now() + 120_000).toISOString() },
  ]);
  expect(values(later.rows)["new-per-day"]).toBe(15);
});

test("SET-1: refuses unknown names and values out of range, and stores nothing of that call", async () => {
  for (const change of [
    { name: "session-size", value: 4 },
    { name: "session-size", value: 101 },
    { name: "new-per-day", value: 51 },
    { name: "quotes-per-day", value: -1 },
    { name: "quotes-per-day", value: 2.5 },
    { name: "quotes-per-day", value: "3" },
    { name: "theme", value: 1 },
  ]) {
    const result = await save(owner.client, [
      { name: "quotes-per-day", value: 1, changed_at: "2026-12-09T10:00:00Z" },
      { ...change, changed_at: "2026-12-09T10:00:00Z" },
    ]);
    expect(result.code, JSON.stringify(change)).toBeDefined();
  }
  const read = await owner.client.from("settings").select("name, value");
  expect(values((read.data ?? []) as Row[])["quotes-per-day"]).toBe(5);
  for (const value of [0, 10]) {
    const edge = await save(owner.client, [
      { name: "quotes-per-day", value, changed_at: new Date().toISOString() },
    ]);
    expect(edge.code).toBeUndefined();
  }
});

test("DATA-8: a user reads and writes only their own settings", async () => {
  const mine = await save(other.client, [
    { name: "session-size", value: 50, changed_at: "2026-12-05T10:00:00Z" },
  ]);
  expect(values(mine.rows)).toEqual({ "session-size": 50 });
  const read = await other.client.from("settings").select("name, value");
  expect(read.data).toEqual([{ name: "session-size", value: 50 }]);
});

test("DATA-8: users write settings only through save_settings", async () => {
  const insert = await owner.client
    .from("settings")
    .insert({ name: "session-size", value: 99, changed_at: new Date().toISOString() });
  expect(insert.error?.code).toBe("42501");
  const update = await owner.client
    .from("settings")
    .update({ value: 99 })
    .eq("name", "session-size");
  expect(update.error?.code).toBe("42501");
  const remove = await owner.client.from("settings").delete().eq("name", "session-size");
  expect(remove.error?.code).toBe("42501");
});

test("DATA-4: signed out, settings can't be read or saved", async () => {
  const anon = createClient(BACKEND, PUBLISHABLE_KEY);
  expect((await anon.from("settings").select()).error?.code).toBe("42501");
  const saved = await save(anon, [
    { name: "session-size", value: 20, changed_at: new Date().toISOString() },
  ]);
  expect(saved.code).toBeDefined();
});
