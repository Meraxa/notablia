import { beforeEach, describe, expect, it, vi } from "vitest";
import { deviceDb, type SettingRow } from "./db";
import { clearAccountData } from "./device-data";
import {
  type AccountSetting,
  changeSetting,
  isAllowed,
  readSettings,
  type SettingsApi,
  syncSettings,
} from "./settings";

const at = (iso: string) => new Date(iso);

/** An account that keeps the more recent change of each setting, as save_settings does. */
function account(initial: AccountSetting[] = []) {
  const stored = new Map(initial.map((setting) => [setting.name, setting]));
  const sent: SettingRow[][] = [];
  const api: SettingsApi = {
    async save(changes) {
      sent.push([...changes]);
      for (const { name, value, changedAt } of changes) {
        const current = stored.get(name);
        if (!current || current.changedAt < changedAt) stored.set(name, { name, value, changedAt });
      }
      return [...stored.values()];
    },
  };
  return { api, sent, stored };
}

beforeEach(() => clearAccountData());

describe("SET-1: defaults and ranges", () => {
  it("has the defaults while nothing was changed", async () => {
    expect(await readSettings()).toEqual({
      "new-per-day": 10,
      "quotes-per-day": 3,
      "session-size": 20,
    });
  });

  it("allows whole numbers in each setting's range only", () => {
    expect(isAllowed("new-per-day", 0)).toBe(true);
    expect(isAllowed("new-per-day", 50)).toBe(true);
    expect(isAllowed("new-per-day", 51)).toBe(false);
    expect(isAllowed("quotes-per-day", 10)).toBe(true);
    expect(isAllowed("quotes-per-day", -1)).toBe(false);
    expect(isAllowed("session-size", 4)).toBe(false);
    expect(isAllowed("session-size", 100)).toBe(true);
    expect(isAllowed("session-size", 20.5)).toBe(false);
  });

  it("refuses a value out of range", async () => {
    await expect(changeSetting("session-size", 101)).rejects.toThrow(RangeError);
    expect((await readSettings())["session-size"]).toBe(20);
  });
});

describe("SET-2, SET-3: a change applies on the device at once", () => {
  it("is read back at once, with when it changed, marked to be sent", async () => {
    await changeSetting("session-size", 30, at("2026-12-10T10:00:00Z"));
    expect((await readSettings())["session-size"]).toBe(30);
    expect(await deviceDb().settings.get("session-size")).toEqual({
      name: "session-size",
      value: 30,
      changedAt: at("2026-12-10T10:00:00Z"),
      unsent: true,
    });
  });
});

describe("SET-4: sending changes", () => {
  it("sends the unsent changes and marks them sent", async () => {
    await changeSetting("session-size", 30, at("2026-12-10T10:00:00Z"));
    const { api, sent } = account();
    await syncSettings(api);
    expect(sent).toEqual([
      [{ name: "session-size", value: 30, changedAt: at("2026-12-10T10:00:00Z"), unsent: true }],
    ]);
    expect((await deviceDb().settings.get("session-size"))?.unsent).toBe(false);
    await syncSettings(api);
    expect(sent[1]).toEqual([]);
  });

  it("keeps a change unsent when sending fails", async () => {
    await changeSetting("session-size", 30);
    await expect(
      syncSettings({ save: vi.fn().mockRejectedValue(new Error("offline")) }),
    ).rejects.toThrow("offline");
    expect((await deviceDb().settings.get("session-size"))?.unsent).toBe(true);
  });

  it("keeps a change made while sending unsent, for the next sync", async () => {
    await changeSetting("session-size", 30, at("2026-12-10T10:00:00Z"));
    const { api } = account();
    const slow: SettingsApi = {
      async save(changes) {
        await changeSetting("session-size", 40, at("2026-12-10T10:01:00Z"));
        return api.save(changes);
      },
    };
    await syncSettings(slow);
    expect(await deviceDb().settings.get("session-size")).toMatchObject({
      value: 40,
      unsent: true,
    });
  });
});

describe("SET-5, DEV-14: merging with the account", () => {
  it("takes the account's change when it is more recent", async () => {
    await changeSetting("session-size", 30, at("2026-12-10T10:00:00Z"));
    await syncSettings(account().api);
    const { api } = account([
      { name: "session-size", value: 50, changedAt: at("2026-12-10T12:00:00Z") },
      { name: "quotes-per-day", value: 5, changedAt: at("2026-12-09T08:00:00Z") },
    ]);
    await syncSettings(api);
    expect(await readSettings()).toEqual({
      "new-per-day": 10,
      "quotes-per-day": 5,
      "session-size": 50,
    });
    expect((await deviceDb().settings.get("quotes-per-day"))?.unsent).toBe(false);
  });

  it("keeps the device's change when it is more recent, and the account takes it", async () => {
    await changeSetting("session-size", 30, at("2026-12-10T12:00:00Z"));
    const { api, stored } = account([
      { name: "session-size", value: 50, changedAt: at("2026-12-10T10:00:00Z") },
    ]);
    await syncSettings(api);
    expect((await readSettings())["session-size"]).toBe(30);
    expect(stored.get("session-size")?.value).toBe(30);
  });

  it("merges each setting on its own", async () => {
    await changeSetting("session-size", 30, at("2026-12-10T12:00:00Z"));
    await changeSetting("new-per-day", 5, at("2026-12-10T08:00:00Z"));
    const { api } = account([
      { name: "session-size", value: 50, changedAt: at("2026-12-10T10:00:00Z") },
      { name: "new-per-day", value: 20, changedAt: at("2026-12-10T11:00:00Z") },
    ]);
    await syncSettings(api);
    expect(await readSettings()).toMatchObject({ "session-size": 30, "new-per-day": 20 });
  });

  it("ignores settings this app doesn't know and values out of range", async () => {
    const { api } = account([
      { name: "base-language", value: "de", changedAt: at("2026-12-10T10:00:00Z") },
      { name: "session-size", value: 500, changedAt: at("2026-12-10T10:00:00Z") },
    ]);
    await syncSettings(api);
    expect(await deviceDb().settings.count()).toBe(0);
  });
});
