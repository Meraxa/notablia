import { type DeviceDb, deviceDb } from "./db";
import type { SourceFile } from "./export";
import { type Upload, uploads } from "./sync";

// The user's own copy of their progress (docs/architecture/progress-file.md).

/** What the progress file holds (PROG-3). */
export interface Progress {
  format: 1;
  madeAt: string;
  sources: { id: string; title: string; url: string | null }[];
  /** The settings the user changed. */
  settings: Record<string, number>;
  /** Every learning event on the device, oldest first, as the account takes them (PROG-4). */
  events: Upload[];
}

/** The day on the device, such as 2026-12-26. */
function day(at: Date): string {
  return [at.getFullYear(), at.getMonth() + 1, at.getDate()]
    .map((part) => String(part).padStart(2, "0"))
    .join("-");
}

/** Makes the progress file from the local database only (PROG-2 to PROG-5). */
export async function progressFile(
  now: Date = new Date(),
  db: DeviceDb = deviceDb(),
): Promise<SourceFile> {
  const tables = [
    db.sources,
    db.settings,
    db.reviews,
    db.resurfaceEvents,
    db.resetEvents,
    db.studyEvents,
    db.markEvents,
  ];
  const [sources, settings, events] = await db.transaction("r", tables, () =>
    Promise.all([
      db.sources.orderBy("addedAt").toArray(),
      db.settings.toArray(),
      uploads(null, db),
    ]),
  );
  const progress: Progress = {
    format: 1,
    madeAt: now.toISOString(),
    sources: sources.map(({ feedId, title, url }) => ({ id: feedId, title, url })),
    settings: Object.fromEntries(settings.map(({ name, value }) => [name, value])),
    events,
  };
  return { name: `notablia-progress-${day(now)}.json`, text: `${JSON.stringify(progress)}\n` };
}
