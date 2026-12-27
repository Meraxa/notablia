import { revision } from "@notablia/feed";
import { RATINGS, wayToPractise } from "@notablia/scheduler";
import type { Upload } from "./month";
import { dueReviews } from "./words";

// The items in the guide's images of "Commands", "Notes and concepts",
// "Lists and comparisons" and "Diagrams", and the reviews that make each due in the exercise
// its image shows.

const memorize = { policy: "memorize" as const };

export const COMMAND = {
  ...memorize,
  id: "undo-commit",
  kind: "command" as const,
  task: "Undo the last commit, but keep its changes staged",
  command: "git reset --soft HEAD~1",
  accept: ["git reset --soft HEAD^"],
  note: "`HEAD~1` is the commit before the last one.",
};

export const CONCEPT = {
  ...memorize,
  id: "grpc",
  kind: "concept" as const,
  term: "gRPC",
  body: "**gRPC** is a framework for calling functions on another computer as if they were local. It sends compact binary messages over HTTP/2.",
};

export const STEPS = {
  ...memorize,
  id: "grpc-call",
  kind: "list" as const,
  title: "The steps of a gRPC call",
  ordered: true,
  entries: [
    {
      text: "Service definition",
      detail: "The methods and their types are written in a .proto file",
    },
    { text: "Code generation", detail: "protoc makes the stubs for client and server" },
    {
      text: "Implementation",
      detail: "The server fills in the logic, the client calls its stub",
    },
    { text: "Communication", detail: "The call travels over HTTP/2 in a compact binary form" },
  ],
};

export const RISKS = {
  ...memorize,
  id: "owasp-top-10",
  kind: "list" as const,
  title: "OWASP Top 10 (2025)",
  ordered: true,
  entries: [
    {
      text: "Broken Access Control",
      detail: "Users reach data or functions they have no permission for",
    },
    {
      text: "Security Misconfiguration",
      detail: "Insecure defaults, or error messages that say too much",
    },
    { text: "Software Supply Chain Failures", detail: "Vulnerable or manipulated dependencies" },
    {
      text: "Cryptographic Failures",
      detail: "Sensitive data is encrypted weakly, or not at all",
    },
    { text: "Injection", detail: "Untrusted input is run as part of a command or a query" },
    {
      text: "Insecure Design",
      detail: "The architecture lacks a control that no code can add later",
    },
    { text: "Authentication Failures", detail: "Weak sign-in and sessions" },
    {
      text: "Software or Data Integrity Failures",
      detail: "Updates and data are trusted without a check",
    },
    { text: "Security Logging and Alerting Failures", detail: "Nobody notices an attack" },
    { text: "Mishandling of Exceptional Conditions", detail: "Errors leave the system open" },
  ],
};

export const COMPARISON = {
  ...memorize,
  id: "entity-value-object",
  kind: "comparison" as const,
  title: "Entity or value object?",
  sides: ["Entity", "Value object"],
  statements: [
    { text: "Two with the same attributes are still different", side: "Entity" },
    { text: "Can't be changed once it is created", side: "Value object" },
    { text: "An order in a shop", side: "Entity" },
    { text: "A date range", side: "Value object" },
  ],
};

export const DIAGRAM = {
  ...memorize,
  id: "web-request",
  kind: "diagram" as const,
  title: "A request to a web application",
  type: "flow" as const,
  boxes: ["Browser", "CDN", "Reverse proxy", "App server 1", "App server 2", "Database"],
  arrows: [
    { from: "Browser", to: "CDN", text: "HTTPS" },
    { from: "CDN", to: "Reverse proxy", text: "only what it doesn't have" },
    { from: "Reverse proxy", to: "App server 1" },
    { from: "Reverse proxy", to: "App server 2" },
    { from: "App server 1", to: "Database" },
    { from: "App server 2", to: "Database" },
  ],
  hide: ["CDN", "Reverse proxy", "Database"],
  note: "The reverse proxy spreads the requests over the servers.",
};

export const NOTES = {
  format: 1,
  source: { title: "Technical notes", language: "en" },
  items: [COMMAND, CONCEPT, STEPS, RISKS, COMPARISON, DIAGRAM],
};

/** Each item, the ways it comes in (EX-2, EX-4), and the one its image shows. */
const SHOWN: readonly [(typeof NOTES.items)[number], readonly [string, ...string[]], string][] = [
  [COMMAND, ["type"], "type"],
  [CONCEPT, ["flip", "type"], "type"],
  [STEPS, ["flip", "order", "match"], "order"],
  [RISKS, ["flip", "order", "match"], "match"],
  [COMPARISON, ["flip", "match"], "match"],
  [DIAGRAM, ["flip", "fill"], "fill"],
];

/** Reviews of every item, so that each is due since yesterday in its exercise. */
export async function noteReviews(feedId: string): Promise<Upload[]> {
  const uploads: Upload[] = [];
  for (const [item, ways, way] of SHOWN) {
    const skillId = `${feedId}/${item.id}/recall`;
    let count = 2;
    while (wayToPractise(skillId, count, ways) !== way) count++;
    uploads.push(...(await dueReviews(skillId, await revision(item), count, RATINGS.again)));
  }
  return uploads;
}
