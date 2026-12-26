import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

// The Lambda adapter: function URL events in, their answers out.
const handleRequest = vi.hoisted(() => vi.fn<(request: Request) => Promise<Response>>());
vi.mock("@notablia/sources", async (original) => ({
  ...(await original<typeof import("@notablia/sources")>()),
  handleRequest,
}));
// Bundled as text by esbuild (sources-stack.ts).
vi.mock("../../.agents/skills/notablia-feed/SKILL.md", () => ({ default: "The skill" }));

let handler: typeof import("../functions/sources/lambda.ts").handler;

beforeAll(async () => {
  for (const name of ["BACKENDS", "ALLOWED_ORIGINS", "MCP_BACKEND"]) {
    vi.stubEnv(`SOURCES_${name}`, "https://prod.backend.example");
  }
  vi.stubEnv("SOURCES_MEDIA_PRODUCTION", "media");
  vi.stubEnv("SOURCES_MEDIA_PREVIEW", "preview");
  vi.stubEnv("AWS_REGION", "eu-west-1");
  ({ handler } = await import("../functions/sources/lambda.ts"));
});

afterAll(() => vi.unstubAllEnvs());

const event = (body?: string, isBase64Encoded = false) => ({
  rawPath: "/upload/files/x",
  rawQueryString: "branch=pr-1",
  headers: { authorization: "Bearer t" },
  ...(body === undefined ? {} : { body, isBase64Encoded }),
  requestContext: {
    domainName: "fn.example",
    http: { method: body === undefined ? "GET" : "PUT" },
  },
});

describe("the Lambda adapter", () => {
  const bytes = new Uint8Array([0, 255, 128, 10]);

  it("answers files in Base64, and everything else as it is", async () => {
    handleRequest.mockResolvedValueOnce(
      new Response(bytes, { headers: { "content-type": "application/octet-stream" } }),
    );
    expect(await handler(event())).toEqual({
      statusCode: 200,
      headers: { "content-type": "application/octet-stream" },
      body: Buffer.from(bytes).toString("base64"),
      isBase64Encoded: true,
    });
    handleRequest.mockResolvedValueOnce(Response.json({ ok: "für" }, { status: 201 }));
    expect(await handler(event())).toMatchObject({
      statusCode: 201,
      body: '{"ok":"für"}',
      isBase64Encoded: false,
    });
  });

  it("passes on the address, the headers and the bytes of a request", async () => {
    handleRequest.mockResolvedValueOnce(new Response(null, { status: 204 }));
    expect(await handler(event(Buffer.from(bytes).toString("base64"), true))).toMatchObject({
      statusCode: 204,
      body: "",
    });
    const request = handleRequest.mock.lastCall?.[0] as Request;
    expect(request.url).toBe("https://fn.example/upload/files/x?branch=pr-1");
    expect(request.headers.get("authorization")).toBe("Bearer t");
    expect(new Uint8Array(await request.arrayBuffer())).toEqual(bytes);
  });
});
