import { useRef } from "react";
import { AnswerForm } from "./answer-form";
import { Text } from "./text";

export default { title: "Components / Answer form" };

function Story({ code = false }: { code?: boolean }) {
  const field = useRef<HTMLInputElement>(null);
  return (
    <div className="flex max-w-lg">
      <AnswerForm
        label={code ? "Type the command" : "Type it in English"}
        lang={code ? undefined : "en"}
        code={code}
        describedBy="question"
        answered={null}
        busy={false}
        onCheck={() => true}
        onGiveUp={() => {}}
        fieldRef={field}
      >
        <div id="question">
          <Text>{code ? "List the files of a folder" : "Fehler"}</Text>
        </div>
      </AnswerForm>
    </div>
  );
}

/** A word to type. */
export const Word = () => <Story />;

/** A command to type. */
export const Command = () => <Story code />;
