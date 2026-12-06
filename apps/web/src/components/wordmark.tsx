import { cva } from "class-variance-authority";
import { messages } from "@/messages/en";

const wordmarkVariants = cva("font-content font-semibold text-foreground", {
  variants: {
    // The size comes before leading-tight: a text size sets its own line height.
    size: { lg: "text-3xl leading-tight", sm: "text-xl leading-tight" },
  },
  defaultVariants: { size: "lg" },
});

/**
 * The app's name as the heading of a screen, set in the content serif:
 * large on the account card, `sm` in the start screen's header. It takes
 * focus when the start screen opens (`Screen`), so it can be focused, though not with Tab.
 */
export function Wordmark({ size = "lg" }: { size?: "lg" | "sm" }) {
  return (
    <h1 tabIndex={-1} className={wordmarkVariants({ size })}>
      {messages.app.name}
    </h1>
  );
}
