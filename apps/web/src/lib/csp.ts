// The app's Content Security Policy (APP-9, docs/architecture/app-shell.md).
// vite.config.ts puts it into index.html as a meta tag in production builds:
// Amplify Hosting sets no HTTP headers for a static site.

/**
 * The policy for a build whose app talks to the given addresses besides
 * itself: the backend and the source function, set per environment at build
 * time. Missing addresses are left out; an invalid one fails the build.
 */
export function contentSecurityPolicy(connect: ReadonlyArray<string | undefined>): string {
  const origins = new Set(
    connect.filter((address): address is string => !!address).map((a) => new URL(a).origin),
  );
  const directives: Record<string, string[]> = {
    // Anything not named below is refused, such as plugins and frames.
    "default-src": ["'none'"],
    // Only the app's own bundles: no inline scripts, no eval.
    "script-src": ["'self'"],
    // Radix's dialogs add a <style> element while they are open, to keep the
    // page from scrolling, so inline styles are allowed. They can't reach
    // other hosts: images and fonts come only from the app itself.
    "style-src": ["'self'", "'unsafe-inline'"],
    // data: lets Vite inline small assets, and blob: shows the items' pictures from
    // the device (MEDIA-12); neither loads anything from elsewhere.
    "img-src": ["'self'", "data:", "blob:"],
    "font-src": ["'self'", "data:"],
    // The words' sounds, from the device's own database (MEDIA-12).
    "media-src": ["blob:"],
    // The only hosts the app sends data to.
    "connect-src": ["'self'", ...origins],
    "manifest-src": ["'self'"],
    "worker-src": ["'self'"],
    "base-uri": ["'none'"],
    "form-action": ["'none'"],
  };
  return Object.entries(directives)
    .map(([name, values]) => `${name} ${values.join(" ")}`)
    .join("; ");
}
