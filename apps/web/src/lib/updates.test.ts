import { createScheduler } from "@notablia/scheduler";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { backend } from "./backend";
import { deviceDb, type ItemRow } from "./db";
import { clearAccountData } from "./device-data";
import { sourcesEndpoint } from "./sources";
import { markLoaded, refreshSources } from "./sync";
import { CHECK_EVERY_MS, checkForUpdates, pendingUpdate, resetCheckClock } from "./updates";

vi.mock("./backend", () => ({ backend: vi.fn() }));

const token = vi.fn();

beforeEach(async () => {
  await clearAccountData();
  resetCheckClock();
  token.mockReset().mockResolvedValue({ data: { token: "jwt" }, error: null });
  vi.mocked(backend).mockReturnValue({ auth: { token } } as unknown as ReturnType<typeof backend>);
});

afterEach(() => {
  vi.restoreAllMocks();
});

function concept(itemId: string, body: string, policy = "memorize"): ItemRow {
  return {
    feedId: "f",
    itemId,
    position: 0,
    revision: `sha256:${itemId}:${body}:${policy}`,
    kind: "concept",
    policy,
    content: { term: itemId, body },
    url: null,
  };
}

const answered = (status: number) => vi.fn(async () => new Response(null, { status }));

describe("UPD-7, UPD-9: what an update brings", () => {
  const rewrite = "Something else entirely, with none of the old words in it";

  it("counts new, changed and removed items", () => {
    const update = pendingUpdate(
      "v2",
      [concept("a", "Alpha"), concept("b", "Beta"), concept("gone", "Away")],
      [concept("a", "Alpha"), concept("b", "Beta, longer"), concept("new", "Fresh")],
      new Set(),
    );
    expect(update).toEqual({ versionId: "v2", added: 1, changed: 1, removed: 1, big: 0 });
  });

  it("counts a rewrite as a big change only when the user has a card for it", async () => {
    const scheduler = await createScheduler();
    const at = new Date("2026-12-06T10:00:00Z");
    const learned = scheduler.rate(scheduler.newCard("f/a/recall", at), 3, at);
    const before = [concept("a", "The old explanation of alpha"), concept("b", "The old beta")];
    const after = [concept("a", rewrite), concept("b", rewrite)];
    expect(pendingUpdate("v2", before, after, new Set([learned.cardId])).big).toBe(1);
    expect(pendingUpdate("v2", before, after, new Set()).big).toBe(0);
  });

  it("never counts a quote or an item that became a reference item as a big change", () => {
    const before = [concept("a", "The old explanation of alpha")];
    const reference = [concept("a", rewrite, "reference")];
    expect(pendingUpdate("v2", before, reference, new Set(["f/a/recall"])).big).toBe(0);
  });
});

describe("UPD-1: asking the source function to check", () => {
  it("sends the user's token to /check", async () => {
    const send = answered(204);
    expect(await checkForUpdates(0, send)).toBe(true);
    const [url, init] = send.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe(sourcesEndpoint("/check"));
    expect(init.method).toBe("POST");
    expect(new Headers(init.headers).get("authorization")).toBe("Bearer jwt");
  });

  it(`asks at most once every ${CHECK_EVERY_MS / 60_000} minutes on a device`, async () => {
    const send = answered(204);
    await checkForUpdates(0, send);
    expect(await checkForUpdates(CHECK_EVERY_MS - 1, send)).toBe(false);
    expect(await checkForUpdates(CHECK_EVERY_MS, send)).toBe(true);
    expect(send).toHaveBeenCalledTimes(2);
  });

  it("asks nothing offline, and asks once back online", async () => {
    const online = vi.spyOn(navigator, "onLine", "get").mockReturnValue(false);
    const send = answered(204);
    expect(await checkForUpdates(0, send)).toBe(false);
    online.mockReturnValue(true);
    expect(await checkForUpdates(1, send)).toBe(true);
  });

  it("fails silently without a session, or when the function fails or can't be reached", async () => {
    token.mockResolvedValueOnce({ data: null, error: { message: "signed out" } });
    expect(await checkForUpdates(0, answered(204))).toBe(false);
    expect(await checkForUpdates(CHECK_EVERY_MS, answered(500))).toBe(false);
    const unreachable = vi.fn(async () => {
      throw new TypeError("Failed to fetch");
    });
    expect(await checkForUpdates(2 * CHECK_EVERY_MS, unreachable)).toBe(false);
  });
});

describe("UPD-1, DEV-5: bringing the sources up to date", () => {
  it("checks only once the device has loaded the account's data, and reads the subscriptions after", async () => {
    const calls: string[] = [];
    const check = vi.fn(async () => {
      calls.push("check");
      return true;
    });
    const download = vi.fn(async () => {
      calls.push("download");
    });
    await refreshSources(deviceDb(), check, download);
    expect(calls).toEqual(["download"]);
    await markLoaded();
    await refreshSources(deviceDb(), check, download);
    expect(calls).toEqual(["download", "check", "download"]);
  });

  it("never rejects", async () => {
    await markLoaded();
    const failing = async () => {
      throw new Error("offline");
    };
    await expect(refreshSources(deviceDb(), failing, failing)).resolves.toBeUndefined();
  });
});
