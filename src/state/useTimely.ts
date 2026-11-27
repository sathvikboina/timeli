import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type {
  CoverageRange,
  OpenSession,
  Session,
  Settings,
  SyncState,
} from '../domain/types';
import { DEFAULT_SETTINGS } from '../domain/types';
import { dayKeyOf, startOfLocalDay, DAY_MS } from '../domain/time';
import { dayBounds, clipSessions, clipSession } from '../domain/split';
import { gapsInRange } from '../domain/coverage';
import { summarize } from '../domain/summary';
import { sessionId } from '../domain/sessions';
import { buildExport, parseExport } from '../domain/exportFormat';
import { DexieRepository } from '../repository/dexieRepository';
import type { Repository } from '../repository/types';
import { EMPTY_SYNC_STATE } from '../repository/types';
import { createMockBridge } from '../bridge/mock';
import { isNativePlatform, nativeBridge, type UsageBridge } from '../bridge/usage';
import type { SyncResult } from '../sync/sync';
import { importBackup, retentionWarning, runSync } from '../sync/sync';
import { readAutoBackup, readFileAsText, saveAutoBackup, saveBackupFile } from '../lib/files';

export type Phase = 'boot' | 'permission' | 'ready' | 'fatal';

export interface TimelyApi {
  phase: Phase;
  demo: boolean;
  error: string | null;
  syncing: boolean;
  syncMessage: string | null;
  toast: string | null;
  day: number;
  dayKey: string;
  isToday: boolean;
  settings: Settings;
  syncState: SyncState;
  sessions: Session[];
  live: Session | null;
  gaps: CoverageRange[];
  summary: ReturnType<typeof summarize>;
  lastSync: SyncResult | null;
  warning: string | null;
  showSettings: boolean;
  showDebug: boolean;
  setShowSettings: (v: boolean) => void;
  setShowDebug: (v: boolean) => void;
  gotoDay: (ts: number) => void;
  shiftDay: (delta: number) => void;
  goToday: () => void;
  syncNow: () => Promise<void>;
  checkPermission: () => Promise<void>;
  openPermissionSettings: () => Promise<void>;
  updateSettings: (patch: Partial<Settings>) => Promise<void>;
  exportData: () => Promise<void>;
  importData: (file: File) => Promise<void>;
  clearData: () => Promise<void>;
  debugEvents: () => Promise<string>;
  getStats: () => Promise<{ sessions: number; events: number }>;
  showToast: (msg: string) => void;
}

export function useTimely(): TimelyApi {
  const native = isNativePlatform();
  const repoRef = useRef<Repository | null>(null);
  const bridgeRef = useRef<UsageBridge | null>(null);
  if (!repoRef.current) {
    // The browser build runs entirely on mock data so the UI is usable for
    // development; the APK always uses the Dexie repository.
    repoRef.current = new DexieRepository();
    bridgeRef.current = native ? nativeBridge : createMockBridge();
  }
  const repo = repoRef.current;
  const bridge = bridgeRef.current!;

  const [phase, setPhase] = useState<Phase>('boot');
  const [error, setError] = useState<string | null>(null);
  const [syncing, setSyncing] = useState(false);
  const [syncMessage, setSyncMessage] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const toastTimer = useRef<number | null>(null);

  const [settings, setSettings] = useState<Settings>(DEFAULT_SETTINGS);
  const [syncState, setSyncState] = useState<SyncState>(EMPTY_SYNC_STATE);
  const [day, setDay] = useState(() => startOfLocalDay(Date.now()));
  const [sessions, setSessions] = useState<Session[]>([]);
  const [live, setLive] = useState<Session | null>(null);
  const [gaps, setGaps] = useState<CoverageRange[]>([]);
  const [lastSync, setLastSync] = useState<SyncResult | null>(null);
  const [showSettings, setShowSettings] = useState(false);
  const [showDebug, setShowDebug] = useState(false);
  const [tick, setTick] = useState(0);
  const booted = useRef(false);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    if (toastTimer.current) window.clearTimeout(toastTimer.current);
    toastTimer.current = window.setTimeout(() => setToast(null), 4000);
  }, []);

  // Refresh the live block + "now" line while the app is open.
  useEffect(() => {
    const id = window.setInterval(() => setTick((t) => t + 1), 30_000);
    return () => window.clearInterval(id);
  }, []);

  // Theme
  useEffect(() => {
    const root = document.documentElement;
    if (settings.theme === 'system') root.removeAttribute('data-theme');
    else root.setAttribute('data-theme', settings.theme);
  }, [settings.theme]);

  const loadDay = useCallback(
    async (dayTs: number, state: SyncState, opts: Settings) => {
      const { start, end } = dayBounds(dayTs);
      const now = Date.now();
      const raw = await repo.getSessions(start, end);
      const kept = opts.hideSystemApps ? raw.filter((s) => !s.isSystem) : raw;
      const clipped = clipSessions(kept, start, end);

      let current: Session | null = null;
      if (state.open) {
        const openEnd = Math.min(now, end);
        const candidate: Session = {
          id: sessionId(state.open.packageName, state.open.start, openEnd) + ':live',
          packageName: state.open.packageName,
          appLabel: state.open.appLabel,
          isSystem: state.open.isSystem,
          start: state.open.start,
          end: openEnd,
          durationMs: Math.max(0, openEnd - state.open.start),
          dayKey: dayKeyOf(state.open.start),
        };
        const isHidden = opts.hideSystemApps && state.open.isSystem;
        if (!isHidden) current = clipSession(candidate, start, end);
      }

      setSessions(clipped);
      setLive(current && current.durationMs > 0 ? current : null);
      setGaps(gapsInRange(start, Math.min(end, now), state.coverage));
    },
    [repo],
  );

  // Reload the visible day whenever the day, data, or filters change.
  useEffect(() => {
    if (phase !== 'ready') return;
    loadDay(day, syncState, settings).catch((e) =>
      setError(e instanceof Error ? e.message : String(e)),
    );
  }, [day, syncState, settings, phase, tick, loadDay]);

  const syncNow = useCallback(async () => {
    if (!bridgeRef.current) return;
    setSyncing(true);
    setError(null);
    try {
      const result = await runSync({
        bridge,
        repo,
        onProgress: setSyncMessage,
      });
      const state = await repo.getSyncState();
      setSyncState(state);
      setLastSync(result);
      setPhase('ready');

      // Auto-export after every sync (native only).
      try {
        const allSessions = await repo.getAllSessions();
        const allEvents = await repo.getAllEvents();
        const json = JSON.stringify(
          buildExport({ sessions: allSessions, events: allEvents, syncState: state, settings }),
        );
        await saveAutoBackup(json);
      } catch {
        /* export is best-effort */
      }
      if (result.insertedEvents === 0) showToast('Up to date');
      else showToast(`Synced ${result.insertedEvents} events`);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
      setPhase('fatal');
    } finally {
      setSyncing(false);
      setSyncMessage(null);
    }
  }, [bridge, repo, settings, showToast]);

  const boot = useCallback(async () => {
    try {
      const s = await repo.getSettings();
      setSettings(s);
      const granted = await bridge.hasPermission();
      const state = await repo.getSyncState();
      setSyncState(state);
      if (!granted) {
        setPhase('permission');
        return;
      }
      setPhase('ready');
      await syncNow();
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
      setPhase('fatal');
    }
  }, [bridge, repo, syncNow]);

  useEffect(() => {
    if (booted.current) return;
    booted.current = true;
    void boot();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const checkPermission = useCallback(async () => {
    const granted = await bridge.hasPermission();
    if (granted) await boot();
    else showToast('Usage access still not granted');
  }, [bridge, boot, showToast]);

  const openPermissionSettings = useCallback(async () => {
    try {
      await bridge.openPermissionSettings();
    } catch (e) {
      showToast(e instanceof Error ? e.message : 'Could not open settings');
    }
  }, [bridge, showToast]);

  const updateSettings = useCallback(
    async (patch: Partial<Settings>) => {
      const next = { ...settings, ...patch };
      setSettings(next);
      await repo.putSettings(next);
    },
    [repo, settings],
  );

  const gotoDay = useCallback((ts: number) => setDay(startOfLocalDay(ts)), []);
  const shiftDay = useCallback((delta: number) => setDay((d) => startOfLocalDay(d + delta * DAY_MS)), []);
  const goToday = useCallback(() => setDay(startOfLocalDay(Date.now())), []);

  const exportData = useCallback(async () => {
    try {
      const [allSessions, allEvents, state, s] = await Promise.all([
        repo.getAllSessions(),
        repo.getAllEvents(),
        repo.getSyncState(),
        repo.getSettings(),
      ]);
      const json = JSON.stringify(
        buildExport({ sessions: allSessions, events: allEvents, syncState: state, settings: s }),
        null,
        2,
      );
      const name = await saveBackupFile(json);
      await updateSettings({ lastExportAt: Date.now() });
      showToast(`Exported ${allSessions.length} sessions → ${name}`);
    } catch (e) {
      showToast(e instanceof Error ? e.message : 'Export failed');
    }
  }, [repo, updateSettings, showToast]);

  const importData = useCallback(
    async (file: File) => {
      try {
        const text = await readFileAsText(file);
        const data = parseExport(text);
        await importBackup(repo, data.sessions, data.events, data.syncState);
        const state = await repo.getSyncState();
        setSyncState(state);
        await updateSettings(data.settings);
        showToast(`Imported ${data.sessions.length} sessions`);
      } catch (e) {
        showToast(e instanceof Error ? e.message : 'Import failed');
      }
    },
    [repo, updateSettings, showToast],
  );

  const clearData = useCallback(async () => {
    await repo.clearAll();
    const state = await repo.getSyncState();
    setSyncState(state);
    setSessions([]);
    setLive(null);
    setGaps([]);
    setLastSync(null);
    showToast('All local data deleted');
  }, [repo, showToast]);

  const debugEvents = useCallback(async () => {
    const now = Date.now();
    const events = await bridge.getEvents(now - 60 * 60 * 1000, now);
    if (!events.length) return 'No events in the last hour.';
    return events
      .sort((a, b) => a.timestamp - b.timestamp)
      .map((e) => `${new Date(e.timestamp).toLocaleTimeString()}  ${e.kind.padEnd(10)}  ${e.packageName}`)
      .join('\n');
  }, [bridge]);

  const getStats = useCallback(
    async () => ({
      sessions: await repo.countSessions(),
      events: await repo.countEvents(),
    }),
    [repo],
  );

  const summary = useMemo(() => {
    const all = live ? [...sessions, live] : sessions;
    return summarize(all);
  }, [sessions, live]);

  const warning = useMemo(() => retentionWarning(syncState), [syncState]);

  return {
    phase,
    demo: !native,
    error,
    syncing,
    syncMessage,
    toast,
    day,
    dayKey: dayKeyOf(day),
    isToday: dayKeyOf(day) === dayKeyOf(Date.now()),
    settings,
    syncState,
    sessions,
    live,
    gaps,
    summary,
    lastSync,
    warning,
    showSettings,
    showDebug,
    setShowSettings,
    setShowDebug,
    gotoDay,
    shiftDay,
    goToday,
    syncNow,
    checkPermission,
    openPermissionSettings,
    updateSettings,
    exportData,
    importData,
    clearData,
    debugEvents,
    getStats,
    showToast,
  };
}
