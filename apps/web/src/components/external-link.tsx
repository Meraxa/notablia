import { cva } from "class-variance-authority";
import { ExternalLink as ExternalLinkIcon } from "lucide-react";
import type { ReactNode } from "react";
import { messages } from "@/messages/en";

const linkVariants = cva("text-accent-2 underline underline-offset-2 hover:no-underline", {
  variants: {
    inline: {
      // On a line of its own: a 44-pixel target with the icon (DS-13).
      false: "inline-flex min-h-11 items-center gap-1 justify-self-start wrap-anywhere",
      // Inside a sentence of learning content: as big as its text (the DS-13 exception).
      true: "",
    },
  },
  defaultVariants: { inline: false },
});

type ExternalLinkProps = {
  href: string;
  /** Inside a sentence, such as a link in a card's explanation: no icon, no minimum size. */
  inline?: boolean;
  children: ReactNode;
};

/** A link to another website, such as a source's homepage. It opens in a new tab. */
export function ExternalLink({ href, inline = false, children }: ExternalLinkProps) {
  return (
    <a href={href} target="_blank" rel="noopener noreferrer" className={linkVariants({ inline })}>
      {children}
      {!inline && <ExternalLinkIcon aria-hidden="true" className="size-4 shrink-0" />}
      <span className="sr-only">{messages.nav.opensInNewTab}</span>
    </a>
  );
}
