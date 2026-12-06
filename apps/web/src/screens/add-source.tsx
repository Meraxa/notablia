import { Card } from "@/components/card";
import { Notice } from "@/components/notice";
import { Screen } from "@/components/screen";
import { TextField } from "@/components/text-field";
import { Button } from "@/components/ui/button";
import { messages } from "@/messages/en";

type AddSourceProps = {
  url: string;
  onUrlChange: (url: string) => void;
  onCheck: () => void;
  onBack: () => void;
  /** A preview is being loaded. */
  checking: boolean;
  /** Why the last check failed (SRC-12 to SRC-19); the field keeps what was entered. */
  error: string | null;
  /** Without a connection, Check is disabled (SRC-11). */
  offline: boolean;
};

/** The Add a source screen: a feed address and Check, which opens the preview. */
export function AddSource({
  url,
  onUrlChange,
  onCheck,
  onBack,
  checking,
  error,
  offline,
}: AddSourceProps) {
  const m = messages.addSource;
  return (
    <Screen title={m.title} onBack={onBack}>
      <Card>
        <form
          className="grid gap-4"
          noValidate
          onSubmit={(event) => {
            event.preventDefault();
            onCheck();
          }}
        >
          {offline && <Notice>{m.offline}</Notice>}
          <TextField
            label={m.feedAddress}
            hint={m.hint}
            type="url"
            inputMode="url"
            autoComplete="url"
            placeholder={m.placeholder}
            value={url}
            onChange={(event) => onUrlChange(event.target.value)}
            error={error}
          />
          <Button type="submit" variant="primary" className="w-full" disabled={offline || checking}>
            {checking ? m.checking : m.check}
          </Button>
        </form>
      </Card>
    </Screen>
  );
}
