import { useEffect } from 'react';
import { create } from 'zustand';
import { useStore } from '../store';
import { useUI } from '../ui';
import { api, serverUrl, StravaError, type BackupMeta } from './strava';

/**
 * Cloud backup through the Strava sync server, stored under your Strava account, so a new phone
 * gets everything back by connecting Strava. Saves ~15 s after any change, and on leaving the app.
 */

interface Live {
  saving: boolean;
  error?: string;
  /** Set when the server holds more than this device: offer to restore instead of overwriting. */
  offer?: BackupMeta;
}
export const useBackupLive = create<Live>()(() => ({ saving: false }));

const DEBOUNCE_MS = 15_000;
let timer: number | undefined;

/** Everything worth keeping. The Strava pair key is a credential and is never included. */
export function snapshot() {
  const { program, logs, checkIns, daily, checkpoints, settings, strava } = useStore.getState();
  return {
    app: 'durability-block',
    version: 3,
    exportedAt: new Date().toISOString(),
    program,
    logs,
    checkIns,
    daily,
    checkpoints,
    settings,
    imported: strava.imported,
  };
}

const doneCount = (logs: Record<string, { done?: boolean }>) => Object.values(logs).filter((l) => l?.done).length;

const ctx = () => {
  const st = useStore.getState();
  const server = serverUrl(st.settings);
  return st.strava.connected && st.strava.key && server ? { server, key: st.strava.key } : undefined;
};

export async function backupNow(opts: { quiet?: boolean } = {}) {
  const c = ctx();
  if (!c || useBackupLive.getState().saving) return;
  useBackupLive.setState({ saving: true, error: undefined });
  try {
    const r = await api.saveBackup(c.server, c.key, snapshot());
    useStore.getState().setStrava({ lastBackup: r.savedAt, backupReady: true });
    if (!opts.quiet) useUI.getState().notify('Backed up to the cloud');
  } catch (e) {
    const msg = e instanceof StravaError ? e.message : 'Backup failed';
    useBackupLive.setState({ error: msg });
    if (!opts.quiet) useUI.getState().notify(msg);
  } finally {
    useBackupLive.setState({ saving: false });
  }
}

/**
 * First run on a device (or after reconnecting): compare with what's in the cloud before any
 * auto-save, so an empty phone never overwrites a full backup.
 */
export async function checkBackup() {
  const c = ctx();
  if (!c) return;
  try {
    const list = await api.listBackups(c.server, c.key);
    const latest = list.find((b) => b.id === 'latest');
    const st = useStore.getState();
    const local = doneCount(st.logs);
    const cloud = latest?.sessions ?? 0;
    // A phone that has never backed up always asks first (Strava may have refilled runs, but not
    // pain logs, check-ins or edits). Otherwise only ask when the cloud holds more.
    if (latest && cloud > 0 && (!st.strava.lastBackup || cloud > local)) useBackupLive.setState({ offer: latest });
    else {
      useStore.getState().setStrava({ backupReady: true });
      void backupNow({ quiet: true });
    }
  } catch {
    /* try again next time the app opens */
  }
}

export async function restore(id: string) {
  const c = ctx();
  if (!c) return false;
  try {
    const data = (await api.getBackup(c.server, c.key, id)) as ReturnType<typeof snapshot> | null;
    if (!data || !useStore.getState().importAll(data)) throw new Error('bad');
    if (data.imported) useStore.getState().setStrava({ imported: { ...data.imported, ...useStore.getState().strava.imported } });
    useStore.getState().setStrava({ backupReady: true, lastBackup: data.exportedAt });
    useBackupLive.setState({ offer: undefined });
    useUI.getState().notify('Restored from backup');
    return true;
  } catch {
    useUI.getState().notify("Couldn't restore that backup");
    return false;
  }
}

export function declineRestore() {
  useBackupLive.setState({ offer: undefined });
  useStore.getState().setStrava({ backupReady: true });
  void backupNow({ quiet: true });
}

/** Mount once. */
export function useAutoBackup() {
  useEffect(() => {
    const kick = () => {
      const st = useStore.getState();
      if (!st.strava.connected) return;
      if (!st.strava.backupReady) {
        if (!useBackupLive.getState().offer) void checkBackup();
        return;
      }
      clearTimeout(timer);
      timer = window.setTimeout(() => void backupNow({ quiet: true }), DEBOUNCE_MS);
    };
    const unsub = useStore.subscribe((s, prev) => {
      const changed =
        s.program !== prev.program ||
        s.logs !== prev.logs ||
        s.checkIns !== prev.checkIns ||
        s.daily !== prev.daily ||
        s.checkpoints !== prev.checkpoints ||
        s.settings !== prev.settings ||
        s.strava.connected !== prev.strava.connected;
      if (changed) kick();
    });
    const onHide = () => {
      if (document.visibilityState === 'hidden' && timer !== undefined && useStore.getState().strava.backupReady) {
        clearTimeout(timer);
        timer = undefined;
        void backupNow({ quiet: true });
      }
    };
    document.addEventListener('visibilitychange', onHide);
    // On open: check (first time) or top up a backup older than a day.
    const st = useStore.getState();
    if (st.strava.connected) {
      if (!st.strava.backupReady) void checkBackup();
      else if (!st.strava.lastBackup || Date.now() - new Date(st.strava.lastBackup).getTime() > 86400000) void backupNow({ quiet: true });
    }
    return () => {
      unsub();
      document.removeEventListener('visibilitychange', onHide);
    };
  }, []);
}
