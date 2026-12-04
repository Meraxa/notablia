import { beforeEach, describe, expect, it } from "vitest";
import { claimDeviceFor, clearAccountData } from "./device-data";
import { PENDING_SIGN_OUT_KEY } from "./pending-sign-out";

beforeEach(() => localStorage.clear());

describe("clearAccountData (ACC-10)", () => {
  it("removes the app's keys but keeps a waiting sign-out and other keys", async () => {
    localStorage.setItem("notablia.account", "a");
    localStorage.setItem("notablia.settings", "{}");
    localStorage.setItem(PENDING_SIGN_OUT_KEY, "{}");
    localStorage.setItem("someone-else", "x");
    await clearAccountData();
    expect(Object.keys(localStorage).sort()).toEqual([PENDING_SIGN_OUT_KEY, "someone-else"]);
  });
});

describe("claimDeviceFor (ACC-8)", () => {
  it("keeps the data when the same account signs in again", async () => {
    localStorage.setItem("notablia.account", "a");
    localStorage.setItem("notablia.settings", "{}");
    await claimDeviceFor("a");
    expect(localStorage.getItem("notablia.settings")).toBe("{}");
  });

  it("deletes another account's data first", async () => {
    localStorage.setItem("notablia.account", "a");
    localStorage.setItem("notablia.settings", "{}");
    await claimDeviceFor("b");
    expect(localStorage.getItem("notablia.settings")).toBeNull();
    expect(localStorage.getItem("notablia.account")).toBe("b");
  });
});
