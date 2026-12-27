import { cva, type VariantProps } from "class-variance-authority";
import type { ReactNode } from "react";

const headingVariants = cva("text-foreground leading-tight wrap-anywhere", {
  variants: {
    variant: {
      // A screen's name in its header, such as "Add a source".
      screen: "text-lg font-semibold",
      // A section of a screen, such as "Your sources".
      section: "text-base font-semibold",
      // A source's or a feed's title, in the content serif.
      title: "font-content text-xl font-semibold",
      // The one large heading of a full-screen page, such as a card's term, in the content serif.
      display: "font-content text-2xl font-semibold",
      // A part of the home page, such as "Library", in the content serif.
      part: "font-content text-2xl font-semibold",
    },
  },
  defaultVariants: { variant: "section" },
});

type HeadingProps = VariantProps<typeof headingVariants> & {
  /** The outline level, independent of the look. */
  level?: 1 | 2 | 3;
  /** Only for screen readers, for a section whose content names it visually, such as the counts on the start screen. */
  hidden?: boolean;
  /** For what the heading names, such as a section. */
  id?: string;
  /** The language of the text, when it isn't the app's, such as a word to learn. */
  lang?: string | undefined;
  children: ReactNode;
};

/**
 * A heading: `screen` for a screen's name, `section` for a section, `title`
 * for a source's title, `part` for a part of the home page, `display` for a card's term or the done screen. A level-1 heading takes focus when its screen opens
 * (`Screen`), so it can be focused, though not with Tab.
 */
export function Heading({ level = 2, variant, hidden = false, id, lang, children }: HeadingProps) {
  const Tag = level === 1 ? "h1" : level === 2 ? "h2" : "h3";
  return (
    <Tag
      id={id}
      lang={lang}
      // A section's heading takes the focus when what opened a panel is gone (HOME-6).
      tabIndex={level === 1 || id ? -1 : undefined}
      className={hidden ? "sr-only" : headingVariants({ variant })}
    >
      {children}
    </Tag>
  );
}
