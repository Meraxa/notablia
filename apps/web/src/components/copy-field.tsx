import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { messages } from "@/messages/en";

/** How long **Copy** says "Copied" (MCP-3). */
const COPIED_MS = 2000;

type CopyFieldProps = {
  /** The text to copy, shown as it is, line breaks included. */
  value: string;
  /** The name of **Copy** for screen readers, such as "Copy your token". */
  copyLabel: string;
};

/**
 * Text to copy, such as an access token or an agent's setup (MCP-3, MCP-6):
 * read-only in the code font, wrapped anywhere so a long token fits, with
 * **Copy** below it, which puts it on the clipboard and says "Copied" for
 * two seconds. Screen readers hear "Copied" too.
 */
export function CopyField({ value, copyLabel }: CopyFieldProps) {
  // Counts the copies, so another one starts the two seconds again.
  const [copies, setCopies] = useState(0);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (copies === 0) return;
    setCopied(true);
    const timer = setTimeout(() => setCopied(false), COPIED_MS);
    return () => clearTimeout(timer);
  }, [copies]);

  async function copy() {
    try {
      await navigator.clipboard.writeText(value);
    } catch {
      // The browser refused, such as without permission: nothing was copied.
      return;
    }
    setCopies((count) => count + 1);
  }

  return (
    <div className="grid gap-2">
      <pre className="m-0 whitespace-pre-wrap wrap-anywhere rounded-md border border-line bg-surface-raised p-3 font-code text-sm leading-normal text-foreground">
        {value}
      </pre>
      <Button
        className="justify-self-end"
        aria-label={copied ? undefined : copyLabel}
        onClick={() => void copy()}
      >
        {copied ? messages.copy.copied : messages.copy.copy}
      </Button>
      <span role="status" className="sr-only">
        {copied ? messages.copy.copied : ""}
      </span>
    </div>
  );
}
