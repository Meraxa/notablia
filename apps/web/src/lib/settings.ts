import { NEW_ITEMS_PER_DAY, QUOTES_PER_DAY, SESSION_SIZE } from "@notablia/scheduler";
import { backend } from "./backend";
import { type DeviceDb, deviceDb, type SettingRow } from "./db";
import { oneAtATime } from "./one-at-a-time";

// The user's settings on the device and on the account (SET-1 to SET-6).
// docs/architecture/settings.md.

/** The settings, with their range and default (settings.md, "The settings"). */
export const SETTINGS = {
  "new-per-day": { min: 0, max: 50, default: NEW_ITEMS_PER_DAY },
  "quotes-per-day": { min: 0, max: 10, default: QUOTES_PER_DAY },
  "session-size": { min: 5, max: 100, default: SESSION_SIZE },
} as const;

export type SettingName = keyof typeof SETTINGS;
export type Settings = Record<SettingName, number>;

function isSettingName(name: string): name is SettingName {
  return Object.hasOwn(SETTINGS, name);
}

/** Whether `value` is one the setting allows: a whole number in its range (SET-1). */
export function isAllowed(name: SettingName, value: unknown): value is number {
  const { min, max } = SETTINGS[name];
  return typeof value === "number" && Number.isInteger(value) && value >= min && value <= max;
}

/** Every setting's value on the device: the user's change, or the default (SET-1, SET-3). */
export async function readSettings(db: DeviceDb = deviceDb()): Promise<Settings> {
  const settings = Object.fromEntries(
    Object.entries(SETTINGS).map(([name, { default: value }]) => [name, value]),
  ) as Settings;
  for (const row of await db.settings.toArray()) {
    if (isSettingName(row.name) && isAllowed(row.name, row.value)) settings[row.name] = row.value;
  }
  return settings;
}

/**
 * Changes a setting on the device, at once and offline (SET-3), marked to be
 * sent to the account (SET-4). Refuses a value out of range (SET-1).
 */
export async function changeSetting(
  name: SettingName,
  value: number,
  now: Date = new Date(),
  db: DeviceDb = deviceDb(),
): Promise<void> {
  if (!isAllowed(name, value)) throw new RangeError(`${name} can't be ${value}`);
  await db.settings.put({ name, value, changedAt: now, unsent: true });
}

/** A setting as the account keeps it (data-model.md, "settings"). */
export interface AccountSetting {
  name: string;
  value: unknown;
  changedAt: Date;
}

/** What syncing settings needs from the backend, as the signed-in user. */
export interface SettingsApi {
  /** Saves changes; resolves to all of the account's settings afterwards. */
  save(changes: readonly SettingRow[]): Promise<AccountSetting[]>;
}

interface SettingRecord {
  name: string;
  value: unknown;
  changed_at: string;
}

/** The Data API, as the signed-in user (DATA-8). */
export const settingsApi: SettingsApi = {
  async save(changes) {
    const { data, error } = await backend().rpc("save_settings", {
      p_changes: changes.map(({ name, value, changedAt }) => ({
        name,
        value,
        changed_at: changedAt.toISOString(),
      })),
    });
    if (error) throw new Error(error.message);
    return ((data ?? []) as SettingRecord[]).map(({ name, value, changed_at }) => ({
      name,
      value,
      changedAt: new Date(changed_at),
    }));
  },
};

/**
 * Sends the changes not yet sent and takes the account's settings back (SET-4,
 * SET-5): for each setting, the more recent change wins (DEV-14). A change
 * made on the device while the call ran stays unsent and goes with the next sync.
 */
export async function syncSettings(
  api: SettingsApi = settingsApi,
  db: DeviceDb = deviceDb(),
): Promise<void> {
  const unsent = (await db.settings.toArray()).filter((row) => row.unsent);
  const account = await api.save(unsent);
  await db.transaction("rw", db.settings, async () => {
    for (const sent of unsent) {
      const current = await db.settings.get(sent.name);
      if (current && current.changedAt.getTime() === sent.changedAt.getTime()) {
        await db.settings.update(sent.name, { unsent: false });
      }
    }
    for (const remote of account) {
      if (!isSettingName(remote.name) || !isAllowed(remote.name, remote.value)) continue;
      const local = await db.settings.get(remote.name);
      if (local && local.changedAt.getTime() >= remote.changedAt.getTime()) continue;
      await db.settings.put({
        name: remote.name,
        value: remote.value,
        changedAt: remote.changedAt,
        unsent: false,
      });
    }
  });
}

/** Syncs settings one at a time: at start, back online and after a change (SET-4, SET-5). */
export const syncSettingsNow = oneAtATime(() => syncSettings());

/**
 * Changes a setting on the device (SET-3, SET-6) and sends it to the account
 * at once if it can (SET-4); offline, the next start or "online" event sends it.
 */
export async function saveSetting(name: SettingName, value: number): Promise<void> {
  await changeSetting(name, value);
  void syncSettingsNow().catch(() => {
    // The next start or the next "online" event tries again.
  });
}
