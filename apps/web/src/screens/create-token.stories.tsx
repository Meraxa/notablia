import { Navigation } from "@/components/navigation";
import { messages } from "@/messages/en";
import { CreateToken } from "./create-token";

export default { title: "Screens / Create a token" };

const noop = () => {};

function story(
  props: {
    name?: string;
    nameMissing?: boolean;
    creating?: boolean;
    error?: string;
    offline?: boolean;
  } = {},
) {
  return () => (
    <Navigation current="account" onSelect={noop}>
      <CreateToken
        name={props.name ?? ""}
        onNameChange={noop}
        days="90"
        onDaysChange={noop}
        nameMissing={props.nameMissing ?? false}
        creating={props.creating ?? false}
        error={props.error ?? null}
        offline={props.offline ?? false}
        onCreate={noop}
        onBack={noop}
      />
    </Navigation>
  );
}

/** A new token's name and expiry, 90 days chosen (MCP-2). */
export const Empty = story();

/** Create without a name (MCP-2). */
export const NameMissing = story({ nameMissing: true });

/** The token is being created. */
export const Creating = story({ name: "Claude Code on my laptop", creating: true });

/** Ten tokens already, created on another device (MCP-4). */
export const AtTheLimit = story({
  name: "Claude Code on my laptop",
  error: messages.accessTokens.limit,
});

/** Offline: Create is off (MCP-8). */
export const Offline = story({ name: "Claude Code on my laptop", offline: true });
