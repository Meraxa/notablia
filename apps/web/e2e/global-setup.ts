import { execFileSync } from "node:child_process";
import { randomBytes } from "node:crypto";

// Creates the test user on the local stack, afresh for every run: deleting it
// also deletes its sessions, and the backend lists at most 100 sessions per
// account, which the session tests (ACC-9, ACC-12) read.
// Password accounts exist only as test users created with the CLI (ACC-14).
// Workers inherit the credentials through the environment.
const TEST_USER = { email: "e2e@example.com", name: "E2E test user" };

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
  const password = `E2e-${randomBytes(12).toString("hex")}`;
  if (exists(TEST_USER.email)) user(["delete", "--email", TEST_USER.email, "--yes"]);
  user(
    ["create", "--email", TEST_USER.email, "--name", TEST_USER.name, "--email-verified"],
    password,
  );
  process.env.E2E_EMAIL = TEST_USER.email;
  process.env.E2E_PASSWORD = password;
}
