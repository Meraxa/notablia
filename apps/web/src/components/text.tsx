import { cva, type VariantProps } from "class-variance-authority";
import type { ReactNode } from "react";

// wrap-anywhere: a long email address wraps instead of leaving its container.
const textVariants = cva("leading-normal wrap-anywhere", {
  variants: {
    tone: { default: "text-foreground", muted: "text-muted" },
    size: { base: "text-base", sm: "text-sm" },
    weight: { normal: "font-normal", semibold: "font-semibold" },
  },
  defaultVariants: { tone: "default", size: "base", weight: "normal" },
});

type TextProps = VariantProps<typeof textVariants> & { children: ReactNode };

/** A paragraph of UI text: `muted` for secondary text, `sm` for fine print. */
export function Text({ tone, size, weight, children }: TextProps) {
  return <p className={textVariants({ tone, size, weight })}>{children}</p>;
}
