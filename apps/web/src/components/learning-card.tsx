import type { ReactNode } from "react";
import { Card } from "@/components/card";

/**
 * The card in a session or a lesson (HOME-21): what is learned, from its top,
 * in a larger size on the laptop. Its buttons stand below it.
 */
export function LearningCard({ children }: { children: ReactNode }) {
  return (
    <Card className="min-h-96 content-start px-5 py-6 lg:text-larger lg:px-12 lg:py-10">
      {children}
    </Card>
  );
}
