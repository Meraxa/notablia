import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { closeDeviceDb, deviceDb } from "./db";
import { clearAccountData } from "./device-data";
import { FAILURE_SHOWS_AFTER_MS, noting, problemOf } from "./failures";

const start = new Date("2026-12-24T18:00:00Z");
const later = (ms: number) => new Date(start.getTime() + ms);
const HOUR = 60 * 60_000;
const fails = () => Promise.reject(new Error("unreachable"));

let online: ReturnType<typeof vi.spyOn>;
beforeEach(async () => {
  await clearAccountData();
  vi.useFakeTimers({ toFake: ["Date"], now: start });
  online = vi.spyOn(navigator, "onLine", "get").mockReturnValue(true);
});
afterEach(() => {
  vi.useRealTimers();
  online.mockRestore();
});

const failures = () => deviceDb().failures.toArray();

describe("SYNC-14: since when something fails", () => {
  it("remembers the first failure until the next success, also after the app was closed", async () => {
    await expect(noting("saving", deviceDb(), fails)).rejects.toThrow("unreachable");
    vi.setSystemTime(later(30 * HOUR));
    closeDeviceDb();
    await expect(noting("saving", deviceDb(), fails)).rejects.toThrow("unreachable");
    await expect(noting("sources", deviceDb(), fails)).rejects.toThrow("unreachable");
    expect(await failures()).toEqual([
      { what: "saving", since: start },
      { what: "sources", since: later(30 * HOUR) },
    ]);
    expect(await noting("saving", deviceDb(), async () => 7)).toBe(7);
    expect(await failures()).toEqual([{ what: "sources", since: later(30 * HOUR) }]);
  });

  it("remembers nothing without a connection", async () => {
    online.mockReturnValue(false);
    await expect(noting("saving", deviceDb(), fails)).rejects.toThrow("unreachable");
    expect(await failures()).toEqual([]);
  });

  it("passes on the failure itself when it can't be remembered", async () => {
    const db = deviceDb();
    closeDeviceDb();
    await expect(noting("saving", db, fails)).rejects.toThrow("unreachable");
    expect(await noting("saving", db, async () => "saved")).toBe("saved");
  });
});

describe("SYNC-14: what Today says", () => {
  const saving = { what: "saving" as const, since: start };
  const sources = { what: "sources" as const, since: start };
  const late = later(FAILURE_SHOWS_AFTER_MS + 1);

  it("is nothing for the first day", () => {
    expect(problemOf([saving, sources], 3, true, later(FAILURE_SHOWS_AFTER_MS))).toBeNull();
    expect(problemOf([], 3, true, late)).toBeNull();
  });

  it("is that saving fails, with the reviews that wait, before that the sources do", () => {
    expect(problemOf([saving, sources], 3, true, late)).toEqual({
      what: "saving",
      since: start,
      count: 3,
    });
    expect(problemOf([sources], 3, true, late)).toEqual({ what: "sources", since: start });
  });

  it("isn't about saving when no review waits, only some set aside (SYNC-13)", () => {
    expect(problemOf([saving], 0, true, late)).toBeNull();
    expect(problemOf([saving, sources], 0, true, late)?.what).toBe("sources");
  });

  it("is nothing without a connection", () => {
    expect(problemOf([saving, sources], 3, false, late)).toBeNull();
  });
});
