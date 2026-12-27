import { act, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { deviceDb, utcOffset } from "./db";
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
