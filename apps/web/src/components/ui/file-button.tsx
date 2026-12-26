import { type ComponentProps, useRef } from "react";
import { Button } from "@/components/ui/button";

type FileButtonProps = Omit<ComponentProps<typeof Button>, "onClick" | "type" | "asChild"> & {
  /** The file types the picker offers, as the `accept` attribute takes them. */
  accept: string;
  /** Called with the file the user chose; not called when the picker is cancelled. */
  onFile: (file: File) => void;
};

/**
 * A button that opens the device's file picker, such as **Choose a file**
 * (HOST-1). The hidden file input joins the page only while the picker is
 * open, so the button is the only control to reach; some mobile browsers
 * drop the choice of an input that isn't on the page. With `aria-disabled`,
 * as while it checks its own file, it keeps the focus and opens nothing.
 */
export function FileButton({ accept, onFile, children, ...button }: FileButtonProps) {
  const open = useRef<HTMLInputElement | null>(null);
  return (
    <Button
      {...button}
      onClick={() => {
        if (button["aria-disabled"] === true || button["aria-disabled"] === "true") return;
        open.current?.remove();
        const input = document.createElement("input");
        input.type = "file";
        input.accept = accept;
        input.hidden = true;
        const close = () => {
          input.remove();
          if (open.current === input) open.current = null;
        };
        input.addEventListener("change", () => {
          const file = input.files?.[0];
          close();
          if (file) onFile(file);
        });
        input.addEventListener("cancel", close);
        document.body.append(input);
        open.current = input;
        input.click();
      }}
    >
      {children}
    </Button>
  );
}
