import type { ReactNode } from "react";
import { Panel } from "@/components/ui/panel";

/** Shows a story's content in the panel, as the app does (HOME-4). */
export function InPanel({ children }: { children: ReactNode }) {
  return (
    <Panel open onClose={() => {}} returnFocus={(opener) => opener}>
      {children}
    </Panel>
  );
}
