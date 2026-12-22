import { Card } from "@/components/card";
import { Notice } from "@/components/notice";
import { Screen } from "@/components/screen";
import { TextField } from "@/components/text-field";
import { Button } from "@/components/ui/button";
import { SegmentedControl } from "@/components/ui/segmented-control";
import { TOKEN_DAYS, type TokenDays } from "@/lib/access-tokens";
import { messages } from "@/messages/en";

type CreateTokenProps = {
  name: string;
  onNameChange: (name: string) => void;
  days: TokenDays;
  onDaysChange: (days: TokenDays) => void;
  /** The name was empty after trimming (MCP-2). */
  nameMissing: boolean;
  /** The token is being created: **Create** keeps the focus but does nothing. */
  creating: boolean;
  /** Why the last try failed, such as the limit of 10 (MCP-4). */
  error: string | null;
  offline: boolean;
  onCreate: () => void;
  onBack: () => void;
};

const DAY_OPTIONS = TOKEN_DAYS.map((days) => ({
  value: days,
  label: messages.createToken.days[days],
}));

/**
 * Create a token (MCP-2): its name, when it expires, and **Create**.
 * Creating needs a connection (MCP-8).
 */
export function CreateToken({
  name,
  onNameChange,
  days,
  onDaysChange,
  nameMissing,
  creating,
  error,
  offline,
  onCreate,
  onBack,
}: CreateTokenProps) {
  const m = messages.createToken;
  return (
    <Screen title={m.title} onBack={onBack}>
      <Card>
        <form
          className="grid gap-4"
          noValidate
          onSubmit={(event) => {
            event.preventDefault();
            if (!creating && !offline) onCreate();
          }}
        >
          <TextField
            label={m.name}
            hint={m.nameHint}
            error={nameMissing ? m.nameMissing : null}
            value={name}
            onChange={(event) => onNameChange(event.target.value)}
            maxLength={60}
            autoComplete="off"
          />
          <SegmentedControl
            label={m.expiresIn}
            showLabel
            options={DAY_OPTIONS}
            value={days}
            onValueChange={onDaysChange}
          />
          {offline && <Notice>{messages.accessTokens.offline}</Notice>}
          {error && <Notice>{error}</Notice>}
          <Button
            type="submit"
            variant="primary"
            className="w-full"
            disabled={offline}
            aria-disabled={creating || undefined}
          >
            {m.create}
          </Button>
        </form>
      </Card>
    </Screen>
  );
}
