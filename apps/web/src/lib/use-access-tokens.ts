import { useCallback, useEffect, useRef, useState } from "react";
import { loadAccessTokens, type TokensState } from "./access-tokens";

/**
 * The tokens in Agents and repositories: read each time `open` turns true, and again
 * when the browser comes back online while it is, never kept on the device
 * (MCP-8). `reload` reads them again, such as after a revoke (MCP-7). A read
 * that ends after another one started is dropped.
 */
export function useAccessTokens(open: boolean, online: boolean) {
  const [state, setState] = useState<TokensState>({ kind: "loading" });
  const request = useRef(0);

  /** Reads the tokens again; resolves to how that went. */
  const reload = useCallback(async (): Promise<TokensState["kind"]> => {
    const id = ++request.current;
    if (!navigator.onLine) {
      setState({ kind: "offline" });
      return "offline";
    }
    try {
      const tokens = await loadAccessTokens();
      if (id === request.current) setState({ kind: "ready", tokens });
      return "ready";
    } catch {
      if (id === request.current) setState({ kind: "failed" });
      return "failed";
    }
  }, []);

  useEffect(() => {
    if (!open) return;
    if (online) void reload();
    else {
      request.current++;
      setState({ kind: "offline" });
    }
  }, [open, online, reload]);

  return { state, reload };
}
