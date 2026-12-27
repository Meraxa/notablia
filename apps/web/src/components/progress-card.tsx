import { Card } from "@/components/card";
import { Heading } from "@/components/heading";
import { Notice } from "@/components/notice";
import { Text } from "@/components/text";
import { Button } from "@/components/ui/button";
import { messages } from "@/messages/en";

type ProgressCardProps = {
  /** The file is being made. */
  preparing: boolean;
  /** The last file couldn't be made. */
  failed: boolean;
  onDownload: () => void;
};

/**
 * The Your progress card in Settings that saves the user's progress as a file
 * (PROG-1). While the file is made, the button is busy, not disabled, so it
 * keeps the focus (DS-12).
 */
export function ProgressCard({ preparing, failed, onDownload }: ProgressCardProps) {
  const m = messages.progress;
  return (
    <Card>
      <Heading>{m.title}</Heading>
      <Text tone="muted" size="sm">
        {m.intro}
      </Text>
      {failed && <Notice>{m.failed}</Notice>}
      <Button
        className="w-full"
        aria-disabled={preparing}
        onClick={() => {
          if (!preparing) onDownload();
        }}
      >
        {preparing ? m.preparing : m.download}
      </Button>
    </Card>
  );
}
