import { act, renderHook, waitFor } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { useScreens } from "./navigation";

describe("useScreens", () => {
  it("leaves an opened screen after the app started on an entry with an old depth, as after a reload", async () => {
    // The entry a reload starts on still says the depth of the screen it showed.
    history.replaceState({ depth: 1 }, "");
    const { result } = renderHook(() => useScreens<"home" | "source">("home"));
    act(() => result.current.open("source"));
    expect(result.current.screen).toBe("source");
    act(() => result.current.home());
    await waitFor(() => expect(result.current.screen).toBe("home"));
  });

  it("goes back one screen at a time", async () => {
    history.replaceState(null, "");
    const { result } = renderHook(() => useScreens<"home" | "updates" | "changes">("home"));
    act(() => result.current.open("updates"));
    act(() => result.current.open("changes"));
    act(() => result.current.back());
    await waitFor(() => expect(result.current.screen).toBe("updates"));
    act(() => result.current.back());
    await waitFor(() => expect(result.current.screen).toBe("home"));
  });
});
