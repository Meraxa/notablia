import { cva, type VariantProps } from "class-variance-authority";
import { Slot } from "radix-ui";
import type { ComponentProps } from "react";
import { cn } from "@/lib/cn";

export const buttonVariants = cva(
  "inline-flex min-h-11 cursor-pointer items-center justify-center gap-2 rounded-md border px-4 text-base font-semibold transition-colors duration-fast ease-standard disabled:cursor-not-allowed disabled:opacity-60 aria-disabled:cursor-not-allowed aria-disabled:opacity-60",
  {
    variants: {
      variant: {
        primary:
          "border-accent bg-accent text-on-accent hover:border-accent-strong hover:bg-accent-strong",
        secondary: "border-line-strong bg-surface-raised text-foreground hover:bg-accent-soft",
        // An icon without visible text, such as Back or Account in a screen's header; give it an aria-label.
        icon: "size-11 shrink-0 border-transparent bg-transparent px-0 text-foreground hover:bg-accent-soft",
        // A way out that shouldn't draw the eye, such as "Can't listen now" below a card's main action.
        quiet: "border-transparent bg-transparent text-muted hover:bg-accent-soft",
        // A whole row of a list that opens something, such as a common feed's preview.
        row: "-mx-2 w-full justify-start border-transparent bg-transparent px-2 py-2 text-left font-normal text-foreground hover:bg-accent-soft",
        // A whole card that opens something, such as a source in the library or a lesson.
        card: "h-full w-full flex-col items-stretch justify-start rounded-lg border-line bg-surface p-5 text-left font-normal text-foreground transition-shadow hover:shadow-md",
        // Google's sign-in button (Google's branding guidelines): pill, Google Sans Medium, Google's colors.
        google:
          "gap-3 rounded-full border-google-border bg-google-surface px-3 font-google text-sm font-medium text-google-text hover:shadow-sm",
      },
    },
    defaultVariants: { variant: "secondary" },
  },
);

export type ButtonProps = ComponentProps<"button"> &
  VariantProps<typeof buttonVariants> & {
    /** Renders the child element (for example a link) with the button's look. */
    asChild?: boolean;
  };

/**
 * A button: `primary` for the one main action of a screen, `secondary` for
 * everything else, `quiet` for a way out below them, `icon` for an icon without text, `row` for a list row and `card` for a whole card that
 * open something (`ListRowButton`, `SourceCard`, `LessonPath`), `google` only for the Google sign-in button.
 */
export function Button({ className, variant, asChild = false, type, ...props }: ButtonProps) {
  if (asChild) {
    return <Slot.Root className={cn(buttonVariants({ variant }), className)} {...props} />;
  }
  return (
    <button
      type={type ?? "button"}
      className={cn(buttonVariants({ variant }), className)}
      {...props}
    />
  );
}
