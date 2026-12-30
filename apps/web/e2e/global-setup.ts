import { execFileSync } from "node:child_process";
import { randomBytes } from "node:crypto";

// Creates the test users on the local stack, afresh for every run: deleting a
// user also deletes its sessions and its rows, and the backend lists at most
// 100 sessions per account, which the session tests (ACC-9, ACC-12) read.
// The second user checks what one user can't see of another (DATA-2, DATA-3).
// Tests whose screens show everything an account has, such as a first run,
// each have a user of their own: the shared user's sources come from tests
// running in parallel.
// Password accounts exist only as test users created with the CLI (ACC-14).
// Workers inherit the credentials through the environment.
const TEST_USERS = [
  { email: "e2e@example.com", name: "E2E test user", env: "E2E" },
  { email: "e2e-other@example.com", name: "E2E other user", env: "E2E_OTHER" },
  { email: "e2e-first-run@example.com", name: "E2E first run", env: "E2E_FIRST_RUN" },
  { email: "e2e-offline@example.com", name: "E2E offline", env: "E2E_OFFLINE" },
  { email: "e2e-one-source@example.com", name: "E2E one source", env: "E2E_ONE_SOURCE" },
  { email: "e2e-browse@example.com", name: "E2E browse", env: "E2E_BROWSE" },
  { email: "e2e-browse-live@example.com", name: "E2E live browse", env: "E2E_BROWSE_LIVE" },
  { email: "e2e-download@example.com", name: "E2E download", env: "E2E_DOWNLOAD" },
  { email: "e2e-settings@example.com", name: "E2E settings", env: "E2E_SETTINGS" },
  { email: "e2e-search@example.com", name: "E2E search", env: "E2E_SEARCH" },
  { email: "e2e-sync@example.com", name: "E2E sync", env: "E2E_SYNC" },
  { email: "e2e-marks@example.com", name: "E2E marks", env: "E2E_MARKS" },
  { email: "e2e-mark-words@example.com", name: "E2E mark words", env: "E2E_MARK_WORDS" },
  { email: "e2e-select@example.com", name: "E2E select items", env: "E2E_SELECT" },
  { email: "e2e-select-keys@example.com", name: "E2E select by key", env: "E2E_SELECT_KEYS" },
  { email: "e2e-updates@example.com", name: "E2E updates", env: "E2E_UPDATES" },
  { email: "e2e-check@example.com", name: "E2E check", env: "E2E_CHECK" },
  { email: "e2e-content@example.com", name: "E2E content updates", env: "E2E_CONTENT" },
  { email: "e2e-course@example.com", name: "E2E course", env: "E2E_COURSE" },
  { email: "e2e-hosted@example.com", name: "E2E hosted sources", env: "E2E_HOSTED" },
  { email: "e2e-file@example.com", name: "E2E file", env: "E2E_FILE" },
  { email: "e2e-file-course@example.com", name: "E2E course from a file", env: "E2E_FILE_COURSE" },
  { email: "e2e-tokens@example.com", name: "E2E access tokens", env: "E2E_TOKENS" },
  { email: "e2e-mcp@example.com", name: "E2E MCP server", env: "E2E_MCP" },
  { email: "e2e-statistics@example.com", name: "E2E statistics", env: "E2E_STATISTICS" },
  { email: "e2e-words@example.com", name: "E2E words", env: "E2E_WORDS" },
  { email: "e2e-notes@example.com", name: "E2E notes", env: "E2E_NOTES" },
  { email: "e2e-uploads@example.com", name: "E2E uploads", env: "E2E_UPLOADS" },
  {
    email: "e2e-uploads-other@example.com",
    name: "E2E uploads, other user",
    env: "E2E_UPLOADS_OTHER",
  },
  { email: "e2e-repository@example.com", name: "E2E repository", env: "E2E_REPOSITORY" },
  { email: "e2e-sounds@example.com", name: "E2E sounds", env: "E2E_SOUNDS" },
  { email: "e2e-quotes@example.com", name: "E2E quotes", env: "E2E_QUOTES" },
  { email: "e2e-unreadable@example.com", name: "E2E unreadable", env: "E2E_UNREADABLE" },
  { email: "e2e-progress@example.com", name: "E2E progress file", env: "E2E_PROGRESS" },
  {
    email: "e2e-progress-other@example.com",
    name: "E2E progress file, other user",
    env: "E2E_PROGRESS_OTHER",
  },
];

function user(args: string[], password?: string) {
  execFileSync("aws", ["amplifygen3", "local", "backend", "user", ...args], {
    input: password,
    stdio: [password === undefined ? "ignore" : "pipe", "ignore", "pipe"],
    // A CLI that waits for input it never gets fails here instead of hanging.
    timeout: 120_000,
  });
}

function exists(email: string) {
  try {
    user(["get", "--email", email]);
    return true;
  } catch {
    return false;
  }
}

export default function globalSetup() {
  for (const { email, name, env } of TEST_USERS) {
    const password = `E2e-${randomBytes(12).toString("hex")}`;
    if (exists(email)) user(["delete", "--email", email, "--yes"]);
    user(["create", "--email", email, "--name", name, "--email-verified"], password);
    process.env[`${env}_EMAIL`] = email;
    process.env[`${env}_PASSWORD`] = password;
  }
}
