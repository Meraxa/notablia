import { cleanup } from "@testing-library/react";
import { afterEach } from "vitest";

// Testing Library cleans up on its own only with Vitest's globals, which are off:
// unmount each test's render, so the next test starts on an empty page.
afterEach(cleanup);
