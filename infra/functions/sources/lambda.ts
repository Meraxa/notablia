// The source function on AWS Lambda, behind a function URL (payload format
// 2.0). The NotabliaSources stack sets the environment variables.
// docs/architecture/sources.md, "The source function"
import { S3Client } from "@aws-sdk/client-s3";
import { handleRequest } from "@notablia/sources";
// Bundled as text (sources-stack.ts), so the function hands out the skill as
// the repository holds it (HOST-16).
import skill from "../../../.agents/skills/notablia-feed/SKILL.md";
import { list, sourcesDeps } from "./deps.ts";
import { s3Media } from "./media-s3.ts";

/** The parts of a function URL event the adapter reads. */
interface FunctionUrlEvent {
  rawPath: string;
  rawQueryString?: string;
  headers?: Record<string, string | undefined>;
  body?: string;
  isBase64Encoded?: boolean;
  requestContext: { domainName: string; http: { method: string } };
}

interface FunctionUrlResult {
  statusCode: number;
  headers: Record<string, string>;
  body: string;
  isBase64Encoded: boolean;
}

function required(name: string): string {
  const value = process.env[name];
  if (!value) throw new Error(`${name} isn't set`);
  return value;
}

const s3 = new S3Client();
const mcpBackend = required("SOURCES_MCP_BACKEND");
const productionMedia = required("SOURCES_MEDIA_PRODUCTION");
const previewMedia = required("SOURCES_MEDIA_PREVIEW");

const deps = sourcesDeps({
  backends: list(required("SOURCES_BACKENDS")),
  origins: list(required("SOURCES_ALLOWED_ORIGINS")),
  // The function's own role: Lambda puts its temporary credentials in the
  // environment, and the SDK signs for AWS_REGION.
  credentials: async () => {
    const sessionToken = process.env.AWS_SESSION_TOKEN;
    return {
      accessKeyId: required("AWS_ACCESS_KEY_ID"),
      secretAccessKey: required("AWS_SECRET_ACCESS_KEY"),
      ...(sessionToken ? { sessionToken } : {}),
    };
  },
  // Never relaxed here: SRC-2 and SRC-3 hold in full.
  policy: { allowLocalFeeds: false },
  // The previews' databases don't know of each other's files, so each keeps
  // its own ones, below its host.
  mediaFor: (backend) =>
    backend === mcpBackend
      ? s3Media(s3, productionMedia)
      : s3Media(s3, previewMedia, `${new URL(backend).hostname}/`),
  mcpBackend,
  skill,
});

export async function handler(event: FunctionUrlEvent): Promise<FunctionUrlResult> {
  const { method } = event.requestContext.http;
  const query = event.rawQueryString ? `?${event.rawQueryString}` : "";
  const headers = new Headers();
  for (const [name, value] of Object.entries(event.headers ?? {})) {
    if (value !== undefined) headers.set(name, value);
  }
  const hasBody = event.body !== undefined && method !== "GET" && method !== "HEAD";
  const request = new Request(
    `https://${event.requestContext.domainName}${event.rawPath}${query}`,
    {
      method,
      headers,
      ...(hasBody
        ? { body: event.isBase64Encoded ? Buffer.from(event.body ?? "", "base64") : event.body }
        : {}),
    },
  );
  const response = await handleRequest(request, deps);
  // Lambda answers in JSON, which holds bytes only as text.
  const binary = response.headers.get("content-type") === "application/octet-stream";
  return {
    statusCode: response.status,
    headers: Object.fromEntries(response.headers),
    body: binary
      ? Buffer.from(await response.arrayBuffer()).toString("base64")
      : await response.text(),
    isBase64Encoded: binary,
  };
}
