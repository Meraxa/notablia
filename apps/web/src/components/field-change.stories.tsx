import { FieldChange } from "./field-change";

export default { title: "Components / Field change" };

/** An explanation rewritten, in Markdown. */
export const Rewritten = () => (
  <div className="max-w-md px-4">
    <FieldChange
      label="Explanation"
      before={{ text: "How likely you are to remember a card right now.", markdown: true }}
      after={{
        text: "The **probability** of recalling an item at a given moment. FSRS plans the next review for when it falls to your desired retention.",
        markdown: true,
      }}
    />
  </div>
);

/** A field that is new: only **Now**. */
export const Added = () => (
  <div className="max-w-md px-4">
    <FieldChange label="Note" before={null} after={{ text: "Read it twice.", markdown: true }} />
  </div>
);

/** Plain text, such as a term. */
export const Term = () => (
  <div className="max-w-md px-4">
    <FieldChange
      label="Term"
      before={{ text: "FSRS", markdown: false }}
      after={{ text: "Free Spaced Repetition Scheduler", markdown: false }}
    />
  </div>
);

/** A command, in the font for code: its spaces and quotation marks show as they are. */
export const Command = () => (
  <div className="max-w-md px-4">
    <FieldChange
      label="Command"
      before={{ text: "grep 'not  found' app.log", markdown: false, code: true }}
      after={{ text: "grep 'not found' app.log", markdown: false, code: true }}
    />
  </div>
);

/** A sound has no words of its own, so notablia describes it, in the UI's font. */
export const Sound = () => (
  <div className="max-w-md px-4">
    <FieldChange
      label="Sound"
      before={{ text: "The recording until now", markdown: false, described: true }}
      after={{ text: "A new recording", markdown: false, described: true }}
    />
  </div>
);
