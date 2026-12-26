// Access tokens and agents' writes (docs/architecture/mcp-server.md and
// data-model.md, DATA-1, DATA-4, DATA-10). Runs in Node against the local
// stack's Data API as service_role, as the owner, as another user and signed
// out: SQL can't stand in for a user, because it bypasses row level security.
// The owner is a user of its own, since MCP-4 counts every token it has.
import { createHash } from "node:crypto";
import { createClient } from "@aws-amplifygen3/backend-client-js";
import { expect, test } from "@playwright/test";
import { testUser } from "../client";

const BACKEND = "http://localhost:3001";
const PUBLISHABLE_KEY = "hpk_v1.local";
const COLUMNS = "id, name, created_at, expires_at, last_used_at";

type Client = ReturnType<typeof createClient>;
type Token = {
  id: string;
  name: string;
  created_at: string;
  expires_at: string;
  last_used_at: string | null;
};

/** service_role: the local stack accepts any SigV4 signature, as the source function's role is accepted deployed. */
const admin = createClient(BACKEND, {
  awsCredentialsProvider: async () => ({ accessKeyId: "local", secretAccessKey: "local" }),
});

let owner: Client;
let ownerId: string;
let other: Client;
let otherId: string;

function must<T>(result: { data: T; error: { message: string } | null }): T {
  if (result.error) throw new Error(result.error.message);
  return result.data;
}

async function signedIn(user: "E2E_TOKENS" | "E2E_OTHER") {
  const { email, password } = testUser(user);
  const client = createClient(BACKEND, PUBLISHABLE_KEY, { auth: { authMode: "token" } });
  const { error } = await client.auth.signIn.email({ email, password });
  if (error) throw new Error(error.message);
  const id = (await client.auth.getSession()).data.session?.user.id;
  if (!id) throw new Error("no session");
  return { client, id };
}

const hash = (token: string) => createHash("sha256").update(token).digest("hex");

async function create(client: Client, name: string, days = 90) {
  return must(await client.rpc("create_access_token", { p_name: name, p_days: days })) as string;
}

async function tokensOf(client: Client) {
  return must(
    await client.from("access_tokens").select(COLUMNS).order("created_at", { ascending: false }),
  ) as Token[];
}

async function stored(token: string) {
  const rows = must(
    await admin
      .from("access_tokens")
      .select("id, owner_id, last_used_at, expires_at")
      .eq("token_hash", hash(token)),
  ) as Array<{ id: string; owner_id: string; last_used_at: string | null; expires_at: string }>;
  const [row] = rows;
  if (!row) throw new Error("no stored token");
  return row;
}

async function ownerOf(token: string) {
  return must(await admin.rpc("access_token_owner", { p_hash: hash(token) })) as string | null;
}

/** The other user is shared with tests running in parallel, so only the owner's tokens and writes are deleted. */
async function clean() {
  await admin.from("access_tokens").delete().in("owner_id", [ownerId, otherId]);
  await admin.from("agent_writes").delete().eq("owner_id", ownerId);
}

test.describe.configure({ mode: "serial" });

test.beforeAll(async () => {
  [{ client: owner, id: ownerId }, { client: other, id: otherId }] = await Promise.all([
    signedIn("E2E_TOKENS"),
    signedIn("E2E_OTHER"),
  ]);
  await clean();
});

test.afterAll(clean);

test("MCP-3, DATA-10: create_access_token returns the token once and stores only its hash", async () => {
  const token = await create(owner, "  Claude Code on my laptop  ", 30);
  expect(token).toMatch(/^notablia_[0-9a-f]{64}$/);
  const row = await stored(token);
  expect(row.owner_id).toBe(ownerId);
  expect(row.last_used_at).toBeNull();

  const [listed] = await tokensOf(owner);
  expect(listed?.id).toBe(row.id);
  // MCP-2: the name is trimmed, and the token expires after the days chosen.
  expect(listed?.name).toBe("Claude Code on my laptop");
  if (!listed) throw new Error("no token");
  const days = (Date.parse(listed.expires_at) - Date.parse(listed.created_at)) / 86_400_000;
  expect(days).toBeCloseTo(30, 5);

  // Each token is new.
  expect(await create(owner, "Claude Code on my laptop")).not.toBe(token);
});

test("MCP-2: a token has a name of 1 to 60 characters and expires after 30, 90 or 365 days", async () => {
  for (const days of [90, 365]) {
    expect(await create(owner, `Expires in ${days}`, days)).toMatch(/^notablia_/);
  }
  const refused: Array<[string, number]> = [
    ["", 90],
    ["   ", 90],
    ["x".repeat(61), 90],
    ["Claude", 7],
    ["Claude", 0],
  ];
  for (const [name, days] of refused) {
    const { error } = await owner.rpc("create_access_token", { p_name: name, p_days: days });
    expect(error?.code, `${name.length} characters, ${days} days`).toBe("22023");
  }
  expect(await create(owner, "x".repeat(60))).toMatch(/^notablia_/);
});

test("DATA-10: a user reads only their own tokens, never the hash, and can't insert or change one", async () => {
  const token = await create(owner, "Readable");
  const { id } = await stored(token);

  for (const columns of ["token_hash", "*", "owner_id"]) {
    const { error } = await owner.from("access_tokens").select(columns);
    expect(error?.code, columns).toBe("42501");
  }
  expect(must(await other.from("access_tokens").select("id").eq("id", id))).toEqual([]);

  const inserted = await owner.from("access_tokens").insert({
    name: "Mine",
    token_hash: hash("notablia_mine"),
    expires_at: "2099-01-01T00:00:00Z",
  });
  expect(inserted.error?.code).toBe("42501");
  const renamed = await owner.from("access_tokens").update({ name: "Renamed" }).eq("id", id);
  expect(renamed.error?.code).toBe("42501");
  const extended = await owner
    .from("access_tokens")
    .update({ expires_at: "2099-01-01T00:00:00Z" })
    .eq("id", id);
  expect(extended.error?.code).toBe("42501");
  expect((await tokensOf(owner)).find((row) => row.id === id)?.name).toBe("Readable");
});

test("MCP-7, DATA-10: a user deletes only their own tokens, and a deleted token finds no owner", async () => {
  const token = await create(owner, "Revoked");
  const { id } = await stored(token);
  expect(await ownerOf(token)).toBe(ownerId);

  must(await other.from("access_tokens").delete().eq("id", id));
  expect(await ownerOf(token)).toBe(ownerId);

  must(await owner.from("access_tokens").delete().eq("id", id));
  expect((await tokensOf(owner)).map((row) => row.id)).not.toContain(id);
  expect(await ownerOf(token)).toBeNull();
});

test("MCP-4, MCP-5: a user has at most 10 tokens that haven't expired", async () => {
  await clean();
  const tokens = await Promise.all(
    Array.from({ length: 11 }, (_, index) =>
      owner.rpc("create_access_token", { p_name: `Token ${index}`, p_days: 90 }),
    ),
  );
  // Created at once, exactly 10 pass the limit.
  expect(tokens.filter((result) => result.error === null)).toHaveLength(10);
  expect(tokens.find((result) => result.error)?.error?.code).toBe("23514");

  // An expired token stays listed but no longer counts.
  const [first] = await tokensOf(owner);
  if (!first) throw new Error("no token");
  must(
    await admin
      .from("access_tokens")
      .update({ expires_at: new Date(Date.now() - 60_000).toISOString() })
      .eq("id", first.id),
  );
  expect(await create(owner, "After one expired")).toMatch(/^notablia_/);
  expect(await tokensOf(owner)).toHaveLength(11);
  const { error } = await owner.rpc("create_access_token", { p_name: "Twelfth", p_days: 90 });
  expect(error?.code).toBe("23514");
});

test("MCP-10: access_token_owner finds the owner of a token that hasn't expired, and records its use to the hour", async () => {
  await clean();
  const token = await create(owner, "Agent");
  const { id } = await stored(token);
  expect(await ownerOf(token)).toBe(ownerId);
  const used = (await stored(token)).last_used_at;
  expect(used).not.toBeNull();

  // Used again within the hour, the time stays.
  const halfHourAgo = new Date(Date.now() - 30 * 60_000).toISOString();
  must(await admin.from("access_tokens").update({ last_used_at: halfHourAgo }).eq("id", id));
  expect(await ownerOf(token)).toBe(ownerId);
  expect(Date.parse((await stored(token)).last_used_at ?? "")).toBe(Date.parse(halfHourAgo));

  // An hour later, it moves on.
  const twoHoursAgo = new Date(Date.now() - 2 * 3_600_000).toISOString();
  must(await admin.from("access_tokens").update({ last_used_at: twoHoursAgo }).eq("id", id));
  expect(await ownerOf(token)).toBe(ownerId);
  expect(Date.parse((await stored(token)).last_used_at ?? "")).toBeGreaterThan(Date.now() - 60_000);

  // Expired, it finds no owner; an unknown hash neither.
  must(
    await admin
      .from("access_tokens")
      .update({ expires_at: new Date(Date.now() - 1000).toISOString() })
      .eq("id", id),
  );
  expect(await ownerOf(token)).toBeNull();
  expect(await ownerOf("notablia_unknown")).toBeNull();
});

test("MCP-18: record_agent_write records up to the limit in an hour", async () => {
  await clean();
  const results = await Promise.all(
    Array.from({ length: 4 }, () =>
      admin.rpc("record_agent_write", { p_owner: ownerId, p_limit: 3 }),
    ),
  );
  // In parallel, exactly 3 pass.
  expect(
    results.map((result) => must(result)).filter((recorded) => recorded === true),
  ).toHaveLength(3);

  // Writes older than an hour no longer count, and are deleted.
  const hourAgo = new Date(Date.now() - 3_600_000 - 60_000).toISOString();
  must(await admin.from("agent_writes").update({ written_at: hourAgo }).eq("owner_id", ownerId));
  expect(must(await admin.rpc("record_agent_write", { p_owner: ownerId, p_limit: 3 }))).toBe(true);
  const rows = must(await admin.from("agent_writes").select("id").eq("owner_id", ownerId));
  expect(rows).toHaveLength(1);
});

test("DATA-1, DATA-4: only service_role finds owners and counts writes, and signed out nobody creates a token", async () => {
  const token = await create(owner, "Private");
  for (const client of [owner, other]) {
    const found = await client.rpc("access_token_owner", { p_hash: hash(token) });
    expect(found.error?.code).toBe("42501");
    const recorded = await client.rpc("record_agent_write", { p_owner: ownerId, p_limit: 300 });
    expect(recorded.error?.code).toBe("42501");
    const writes = await client.from("agent_writes").select("id");
    expect(writes.error?.code).toBe("42501");
  }
  const anon = createClient(BACKEND, PUBLISHABLE_KEY);
  const created = await anon.rpc("create_access_token", { p_name: "Anon", p_days: 90 });
  expect(created.error?.code).toBe("42501");
  const read = await anon.from("access_tokens").select("id");
  expect(read.error?.code).toBe("42501");
});
