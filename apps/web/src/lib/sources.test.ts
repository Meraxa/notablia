import { beforeEach, describe, expect, it, vi } from "vitest";
import { backend } from "./backend";
import { previewSource, sourcesEndpoint } from "./sources";

vi.mock("./backend", () => ({ backend: vi.fn() }));

const token = vi.fn();

beforeEach(() => {
  token.mockReset().mockResolvedValue({ data: { token: "jwt" }, error: null });
  vi.mocked(backend).mockReturnValue({ auth: { token } } as unknown as ReturnType<typeof backend>);
});

function answer(status: number, body: unknown) {
  return vi.fn(async () => Response.json(body, { status }));
}

describe("sourcesEndpoint", () => {
  it("joins the function's address and a path with one slash", () => {
    const base = "https://abc.lambda-url.eu-west-1.on.aws";
    expect(sourcesEndpoint("/preview", base)).toBe(`${base}/preview`);
    // The stack's output ends in a slash; "//preview" is a path the function doesn't know.
    expect(sourcesEndpoint("/preview", `${base}/`)).toBe(`${base}/preview`);
  });
});

describe("previewSource", () => {
  it("sends the address with the user's token (SRC-1)", async () => {
    const send = answer(200, { title: "Notes" });
    const result = await previewSource("  https://example.com/learn.json ", send);
    expect(result).toEqual({ ok: true, preview: { title: "Notes" } });
    const [url, init] = send.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe(sourcesEndpoint("/preview"));
    expect(init.method).toBe("POST");
    expect(new Headers(init.headers).get("authorization")).toBe("Bearer jwt");
    expect(JSON.parse(init.body as string)).toEqual({ url: "https://example.com/learn.json" });
  });

  it("passes on the function's errors and their reasons", async () => {
    expect(await previewSource("x", answer(400, { error: "invalid-url" }))).toEqual({
      ok: false,
      error: "invalid-url",
    });
    expect(
      await previewSource("x", answer(422, { error: "not-reachable", detail: "It timed out." })),
    ).toEqual({ ok: false, error: "not-reachable", detail: "It timed out." });
    expect(await previewSource("x", answer(429, { error: "rate-limited" }))).toEqual({
      ok: false,
      error: "rate-limited",
    });
  });

  it.each([
    ["an unknown error", answer(500, { error: "failed" })],
    ["no JSON", vi.fn(async () => new Response("<html>", { status: 502 }))],
    ["a 401", answer(401, { error: "unauthorized" })],
    ["a reason without its error", answer(422, { error: "invalid" })],
    [
      "no connection",
      vi.fn(async () => {
        throw new TypeError("Failed to fetch");
      }),
    ],
  ])("counts %s as notablia not being reachable (SRC-19)", async (_, send) => {
    expect(await previewSource("https://example.com/learn.json", send)).toEqual({
      ok: false,
      error: "failed",
    });
  });

  it("doesn't call the function without a token", async () => {
    token.mockResolvedValue({ data: null, error: { message: "no session" } });
    const send = answer(200, {});
    expect(await previewSource("https://example.com/learn.json", send)).toEqual({
      ok: false,
      error: "failed",
    });
    expect(send).not.toHaveBeenCalled();
  });
});
