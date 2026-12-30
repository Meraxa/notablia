import { type ReactNode, useEffect, useLayoutEffect, useState } from "react";
import "../src/styles/global";

// Ladle's light and dark switch picks Sunrise or Midnight; "auto" follows the device.
// The theme goes on <body>, so dialogs rendered in a portal get it too.
const THEMES = { light: "sunrise", dark: "midnight" } as const;

type ProviderProps = {
  children: ReactNode;
  globalState: { theme: "light" | "dark" | "auto" };
};

export const Provider = ({ children, globalState }: ProviderProps) => {
  const theme = globalState.theme === "auto" ? undefined : THEMES[globalState.theme];
  useLayoutEffect(() => {
    if (theme) document.body.dataset.theme = theme;
    else delete document.body.dataset.theme;
  }, [theme]);
  // A story renders once its fonts are here. A font that arrives after the first paint repaints
  // only the text's area, which can leave other pixels at its edge than one paint of everything:
  // the screenshots would depend on which came first.
  const [fontsReady, setFontsReady] = useState(false);
  useEffect(() => {
    void Promise.all([...document.fonts].map((face) => face.load())).then(() =>
      setFontsReady(true),
    );
  }, []);
  return (
    <div data-story-root className="min-h-screen bg-background p-4 text-foreground">
      {fontsReady && children}
    </div>
  );
};
