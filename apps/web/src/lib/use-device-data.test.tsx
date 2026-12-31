import { act, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { deviceDb, utcOffset, WAITING } from "./db";
import { clearAccountData } from "./device-data";
import * as statistics from "./statistics";
import { useStatistics } from "./use-device-data";

beforeEach(() => clearAccountData());
afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

it("DEV-18: statistics are read after home starts, with new events and on a new day, not every minute", async () => {
  vi.useFakeTimers({
    toFake: ["Date", "setInterval", "clearInterval"],
    // 3:50 local time, 10 minutes before a new learning day (SCH-4).
    now: new Date(2026, 11, 6, 3, 50),
  });
  const read = vi.spyOn(statistics, "readStatistics");
  const { result, rerender } = renderHook((started) => useStatistics(started), {
    initialProps: false,
  });
  expect(result.current).toBeUndefined();
  expect(read).not.toHaveBeenCalled();
  rerender(true);
  await vi.waitFor(() => expect(result.current).toBeNull());
  const opened = read.mock.calls.length;

  await act(async () => vi.advanceTimersByTime(8 * 60_000));
  expect(read).toHaveBeenCalledTimes(opened);

  const now = new Date();
  await act(() =>
    deviceDb().reviews.add({
      id: "r1",
      skillId: "f/a/recall",
      revision: "sha256:a",
      rating: 3,
      shownAt: now,
      ratedAt: now,
      utcOffset: utcOffset(now),
    }),
  );
  await vi.waitFor(() => expect(result.current?.history.at(-1)?.count).toBe(1));
  const before = read.mock.calls.length;

  await act(async () => vi.advanceTimersByTime(5 * 60_000));
  await vi.waitFor(() => expect(read).toHaveBeenCalledTimes(before + 1));
});

it("DEV-18: statistics aren't read again when events are saved, nor behind the panel", async () => {
  const at = new Date();
  const review = (id: string) => ({
    ...{ id, skillId: `f/${id}/recall`, revision: "sha256:a", rating: 3 as const },
    ...{ shownAt: at, ratedAt: at, utcOffset: utcOffset(at), unsaved: WAITING as typeof WAITING },
  });
  await deviceDb().reviews.add(review("r1"));
  const read = vi.spyOn(statistics, "readStatistics");
  const { result, rerender } = renderHook(({ covered }) => useStatistics(true, covered), {
    initialProps: { covered: false },
  });
  const today = () => result.current?.history.at(-1)?.count;
  await vi.waitFor(() => expect(today()).toBe(1));
  const opened = read.mock.calls.length;
  await act(() => deviceDb().reviews.update("r1", { unsaved: undefined }));
  await act(() => new Promise((resolve) => setTimeout(resolve, 50)));
  expect(read).toHaveBeenCalledTimes(opened);

  rerender({ covered: true });
  await act(() => deviceDb().reviews.add(review("r2")));
  await act(() => new Promise((resolve) => setTimeout(resolve, 50)));
  expect(read).toHaveBeenCalledTimes(opened);
  expect(today()).toBe(1);
  rerender({ covered: false });
  await vi.waitFor(() => expect(today()).toBe(2));
  // The panel opened and closed again without anything new.
  const latest = read.mock.calls.length;
  rerender({ covered: true });
  rerender({ covered: false });
  await act(() => new Promise((resolve) => setTimeout(resolve, 50)));
  expect(read).toHaveBeenCalledTimes(latest);
});
