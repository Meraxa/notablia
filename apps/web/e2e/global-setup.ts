import { execFileSync } from "node:child_process";
import { randomBytes } from "node:crypto";

// Creates the test users on the local stack, afresh for every run: deleting a
// user also deletes its sessions and its rows, and the backend lists at most
// 100 sessions per account, which the session tests (ACC-9, ACC-12) read.
// The second user checks what one user can't see of another (DATA-2, DATA-3).
// Password accounts exist only as test users created with the CLI (ACC-14).
// Workers inherit the credentials through the environment.
const TEST_USERS = [
  { email: "e2e@example.com", name: "E2E test user", env: "E2E" },
  { email: "e2e-other@example.com", name: "E2E other user", env: "E2E_OTHER" },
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
