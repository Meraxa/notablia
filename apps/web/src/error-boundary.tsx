import { Component, type ReactNode } from "react";
import { Broken } from "@/screens/broken";

/** Shows a page with **Reload** when an error breaks the app, instead of an empty one (APP-10). */
export class ErrorBoundary extends Component<{ children: ReactNode }, { broken: boolean }> {
  override state = { broken: false };

  static getDerivedStateFromError() {
    return { broken: true };
  }

  override render() {
    if (!this.state.broken) return this.props.children;
    return (
      <main className="grid min-h-dvh px-4 pb-8">
        <Broken onReload={() => window.location.reload()} />
      </main>
    );
  }
}
