import { afterEach, describe, expect, it, vi } from "vitest";
import { checkBackend } from "./reachability";

const online = (value: boolean) => vi.spyOn(navigator, "onLine", "get").mockReturnValue(value);

afterEach(() => vi.restoreAllMocks());

describe("checkBackend (APP-5)", () => {
  it("passes when the health check answers", async () => {
    online(true);
    const send = vi.fn().mockResolvedValue(new Response("ok", { status: 200 }));
    expect(await checkBackend(send)).toBeNull();
    expect(String(send.mock.calls[0][0])).toMatch(/\/health$/);
  });

  it("reports offline without a connection, and sends nothing", async () => {
    online(false);
    const send = vi.fn();
    expect(await checkBackend(send)).toBe("offline");
    expect(send).not.toHaveBeenCalled();
  });

  it("reports an unreachable backend with a connection", async () => {
    online(true);
    expect(await checkBackend(vi.fn().mockRejectedValue(new TypeError("Failed to fetch")))).toBe(
      "unreachable",
    );
    expect(await checkBackend(vi.fn().mockResolvedValue(new Response("", { status: 503 })))).toBe(
      "unreachable",
    );
  });
});
