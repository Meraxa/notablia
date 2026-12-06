import { ExternalLink as ExternalLinkIcon } from "lucide-react";
import type { ReactNode } from "react";
import { messages } from "@/messages/en";

/** A link to another website, such as a source's homepage. It opens in a new tab. */
export function ExternalLink({ href, children }: { href: string; children: ReactNode }) {
  return (
    <a
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      className="inline-flex min-h-11 items-center gap-1 justify-self-start text-accent-2 underline underline-offset-2 wrap-anywhere hover:no-underline"
    >
      {children}
      <ExternalLinkIcon aria-hidden="true" className="size-4 shrink-0" />
      <span className="sr-only">{messages.nav.opensInNewTab}</span>
    </a>
  );
}
