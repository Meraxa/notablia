import type { ReactNode } from "react";
import { Wordmark } from "@/components/wordmark";

/** The frame of a page that stands alone, such as the first load: the wordmark above a narrow column. */
export function PlainPage({ children }: { children: ReactNode }) {
  return (
    <div className="mx-auto grid w-full max-w-md content-start gap-4 py-4">
      <Wordmark size="sm" />
      {children}
    </div>
  );
}
