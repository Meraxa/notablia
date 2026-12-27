import type { ComponentProps } from "react";
import { Key } from "@/components/key";
import { Button } from "@/components/ui/button";

type MainButtonProps = Omit<ComponentProps<typeof Button>, "variant" | "className"> & {
  /** The key that does the same (HOME-20), from `messages.keys`. */
  shortcut?: string;
};

/** The one next step below a card or a text, such as **Show answer**: centered, with its key. */
export function MainButton({ shortcut, children, ...props }: MainButtonProps) {
  return (
    <Button variant="primary" className="w-full lg:mx-auto lg:min-h-13 lg:w-64" {...props}>
      {children}
      {shortcut && <Key>{shortcut}</Key>}
    </Button>
  );
}
