import { STORE_DAILY, idbGet, idbPut } from './db';

/**
 * Which side the iPad dock sits on (v2 spec §5.3). The two-handed grip puts
 * one thumb on the tray, so a left-handed player wants it on the left.
 *
 * IndexedDB, never `localStorage` (CLAUDE.md): a layout preference is not
 * session state, but it is also not worth a second storage mechanism, and it
 * fails open — unreadable reads as the default side.
 */
export type TraySide = 'left' | 'right';

const TRAY_SIDE_KEY = 'traySide';

export async function loadTraySide(): Promise<TraySide> {
  try {
    const row = await idbGet<{ key: string; side: TraySide }>(STORE_DAILY, TRAY_SIDE_KEY);
    return row?.side === 'left' ? 'left' : 'right';
  } catch {
    return 'right';
  }
}

export async function saveTraySide(side: TraySide): Promise<void> {
  await idbPut(STORE_DAILY, { key: TRAY_SIDE_KEY, side });
}

const COMFORT_MODE_KEY = 'comfortMode';

/**
 * Global Comfort mode (60pt targets, generous snap floor, tremor damping,
 * gentle light). Stored in IndexedDB alongside tray side — never localStorage.
 * Fails open as `false` when unreadable.
 */
export async function loadComfortMode(): Promise<boolean> {
  try {
    const row = await idbGet<{ key: string; enabled: boolean }>(STORE_DAILY, COMFORT_MODE_KEY);
    return row?.enabled === true;
  } catch {
    return false;
  }
}

export async function saveComfortMode(enabled: boolean): Promise<void> {
  await idbPut(STORE_DAILY, { key: COMFORT_MODE_KEY, enabled });
}

const SOUND_KEY = 'soundEnabled';

/** Settings' Sound switch. IndexedDB, never localStorage; unreadable reads as on. */
export async function loadSoundEnabled(): Promise<boolean> {
  try {
    const row = await idbGet<{ key: string; enabled: boolean }>(STORE_DAILY, SOUND_KEY);
    return row?.enabled !== false;
  } catch {
    return true;
  }
}

export async function saveSoundEnabled(enabled: boolean): Promise<void> {
  await idbPut(STORE_DAILY, { key: SOUND_KEY, enabled });
}
