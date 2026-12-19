import type { ComponentProps } from "react";
import { Button } from "@/components/ui/button";

type FileButtonProps = Omit<ComponentProps<typeof Button>, "onClick" | "type" | "asChild"> & {
  /** The file types the picker offers, as the `accept` attribute takes them. */
  accept: string;
  /** Called with the file the user chose; not called when the picker is cancelled. */
  onFile: (file: File) => void;
};

/**
 * A button that opens the device's file picker, such as **Choose a file**
 * (HOST-1). The file input is made for each click and never joins the page,
 * so the button is the only control there is to reach.
 */
export function FileButton({ accept, onFile, children, ...button }: FileButtonProps) {
  return (
    <Button
      {...button}
      onClick={() => {
        const input = document.createElement("input");
        input.type = "file";
        input.accept = accept;
        input.addEventListener("change", () => {
          const file = input.files?.[0];
          if (file) onFile(file);
        });
        input.click();
      }}
    >
      {children}
    </Button>
  );
}
