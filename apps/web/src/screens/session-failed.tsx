import { Card } from "@/components/card";
import { Notice } from "@/components/notice";
import { Screen } from "@/components/screen";
import { messages } from "@/messages/en";

type SessionFailedProps = {
  onBack: () => void;
  /** A lesson rather than a session (CRS-7). */
  lesson?: boolean;
};

/**
 * A session or a lesson that couldn't be read from the device, with **Back**
 * to the screen it was opened from.
 */
export function SessionFailed({ onBack, lesson = false }: SessionFailedProps) {
  return (
    <Screen title={lesson ? messages.lessons.title : messages.today.learn} onBack={onBack}>
      <Card>
        <Notice>{lesson ? messages.lesson.failed : messages.session.failed}</Notice>
      </Card>
    </Screen>
  );
}
