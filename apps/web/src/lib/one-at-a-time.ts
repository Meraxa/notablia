// Background work that must not run twice at once, such as downloads (DEV-5)
// and settings sync (SET-4, SET-5).

/**
 * Runs `run` one at a time. A call while it runs starts one more run once it
 * is done, so that run sees what changed meanwhile, such as a source that
 * was just added; calls during that wait share it.
 */
export function oneAtATime<T>(run: () => Promise<T>): () => Promise<T> {
  let running: Promise<T> | undefined;
  let waiting: Promise<T> | undefined;
  const start = (): Promise<T> => {
    if (!running) {
      running = run().finally(() => {
        running = undefined;
      });
      return running;
    }
    waiting ??= running
      .catch(() => undefined)
      .then(() => {
        waiting = undefined;
        return start();
      });
    return waiting;
  };
  return start;
}
