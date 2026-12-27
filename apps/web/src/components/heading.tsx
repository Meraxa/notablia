import { cva, type VariantProps } from "class-variance-authority";
import type { ReactNode } from "react";

const headingVariants = cva("text-foreground leading-tight wrap-anywhere", {
  variants: {
    variant: {
      // A section of a card or panel, such as "Access tokens".
      section: "text-base font-semibold",
      // A source's or a feed's title, in the content serif.
      title: "font-content text-xl font-semibold",
      // A large name, such as a card's term, a part of the home page or what the panel shows, in the content serif.
      display: "font-content text-2xl font-semibold",
    },
  },
  defaultVariants: { variant: "section" },
});

type HeadingProps = VariantProps<typeof headingVariants> & {
  /** The outline level, independent of the look. */
  level?: 1 | 2 | 3;
  /** Only for screen readers, for a section whose content names it visually, such as About this source in a source's panel. */
  hidden?: boolean;
  /** For what the heading names, such as a section. */
  id?: string;
  /** The ID of a notice that says what just happened, read with the heading when it takes the focus. */
  describedBy?: string | undefined;
  /** The language of the text, when it isn't the app's, such as a word to learn. */
  lang?: string | undefined;
  children: ReactNode;
};

/**
 * A heading: `section` for a section, `title` for a source's title, `display`
 * for a card's term, a part of the home page or the panel's name. A level-1
 * heading takes focus when its screen opens (`Screen`), and one with an `id`
 * when what opened a panel is gone (HOME-6), so both can be focused, though
 * not with Tab.
 */
export function Heading({
  level = 2,
  variant,
  hidden = false,
  id,
  describedBy,
  lang,
  children,
}: HeadingProps) {
  const Tag = level === 1 ? "h1" : level === 2 ? "h2" : "h3";
  return (
    <Tag
      id={id}
      aria-describedby={describedBy}
      lang={lang}
      tabIndex={level === 1 || id ? -1 : undefined}
      className={hidden ? "sr-only" : headingVariants({ variant })}
    >
      {children}
    </Tag>
  );
}
