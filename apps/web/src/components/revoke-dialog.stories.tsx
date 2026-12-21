import { RevokeDialog } from "./revoke-dialog";

export default { title: "Components / Revoke dialog" };

const noop = () => {};

/** Confirming that a token is revoked (MCP-7). */
export const Open = () => (
  <RevokeDialog open onOpenChange={noop} name="Claude Code on my laptop" onRevoke={noop} />
);
