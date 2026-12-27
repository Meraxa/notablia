// IndexedDB for the local database (docs/architecture/device-data.md).
import "fake-indexeddb/auto";
import { cleanup } from "@testing-library/react";
import { afterEach } from "vitest";

// Testing Library cleans up on its own only with Vitest's globals, which are off:
// unmount each test's render, so the next test starts on an empty page.
afterEach(cleanup);

// jsdom has no Cache Storage, which keeps the sounds' files (MEDIA-10).
class MemoryCache {
  private readonly files = new Map<string, Response>();
  private at = (path: string) => new URL(path, location.href).href;
  async put(path: string, response: Response) {
    this.files.set(this.at(path), response);
  }
  async match(path: string) {
    return this.files.get(this.at(path))?.clone();
  }
  async delete(path: string) {
    return this.files.delete(this.at(path));
  }
  async keys() {
    return [...this.files.keys()].map((url) => ({ url }));
  }
}
const memoryCaches = new Map<string, MemoryCache>();
Object.assign(globalThis, {
  caches: {
    async open(name: string) {
      const cache = memoryCaches.get(name) ?? new MemoryCache();
      memoryCaches.set(name, cache);
      return cache;
    },
    has: async (name: string) => memoryCaches.has(name),
    keys: async () => [...memoryCaches.keys()],
    delete: async (name: string) => memoryCaches.delete(name),
  },
});

// jsdom lays nothing out and has no ResizeObserver, which Radix's radio group
// (SegmentedControl) uses to measure its options.
globalThis.ResizeObserver ??= class {
  observe() {}
  unobserve() {}
  disconnect() {}
};

// Nor does it scroll; tests of code without a page have no elements at all.
if (typeof HTMLElement !== "undefined") HTMLElement.prototype.scrollIntoView ??= () => {};
