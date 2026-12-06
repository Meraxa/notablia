import { ExternalLink } from "./external-link";
import { Markdown } from "./markdown";

export default { title: "Components / External link" };

export const Default = () => (
  <ExternalLink href="https://docs.notablia.dev/">docs.notablia.dev</ExternalLink>
);

/** Inside a sentence of learning content, where only Markdown uses it (the DS-13 exception). */
export const Inline = () => (
  <div className="max-w-sm">
    <Markdown>{"Read [the guide](https://docs.notablia.dev/) for the details."}</Markdown>
  </div>
);
