import { CommandText } from "./command-text";

export default { title: "Components / Command text" };

/** A command whose spaces matter. */
export const Command = () => (
  <div className="max-w-lg">
    <CommandText>{"grep 'not  found' app.log"}</CommandText>
  </div>
);

/** Several commands, one on each line; a long one wraps on a phone. */
export const Several = () => (
  <div className="max-w-lg">
    <CommandText>
      {"kubectl get pods\nkubectl get pods --all-namespaces --field-selector=status.phase=Failed"}
    </CommandText>
  </div>
);
