import { Card } from "@/components/card";
import { Notice } from "@/components/notice";
import { Screen } from "@/components/screen";
import { messages } from "@/messages/en";

/** A session that couldn't be read from the device, with **Back** to the Today screen. */
export function SessionFailed({ onBack }: { onBack: () => void }) {
  return (
    <Screen title={messages.today.learn} onBack={onBack}>
      <Card>
        <Notice>{messages.session.failed}</Notice>
      </Card>
    </Screen>
  );
}
