// Builds the site once before the tests that check the built output.
import { execFileSync } from "node:child_process";

export default function setup(): void {
  execFileSync("pnpm", ["exec", "astro", "build", "--silent"], { stdio: "inherit" });
}
