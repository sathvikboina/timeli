import type { UsageBridge } from '../bridge/usage';
import type { Repository } from '../repository/types';
import type {
  AppInfo,
  RawUsageEvent,
  Session,
  SyncState,
} from '../domain/types';
import { buildSessions, dedupeAndSortEvents } from '../domain/sessions';
import { mergeCoverage } from '../domain/coverage';
import { HOUR_MS, DAY_MS } from '../domain/time';

/** Re-read this much before the watermark so boundary events are never lost. */
export const OVERLAP_MS = HOUR_MS;

/** Android prunes usage events after roughly this long. */
export const RETENTION_MS = 5 * DAY_MS;

/** First-run fetch window: everything Android still has. */
export const FIRST_SYNC_WINDOW_MS = 7 * DAY_MS;

export interface SyncDeps {
  bridge: UsageBridge;
  repo: Repository;
  now?: () => number;
  onProgress?: (msg: string) => void;
}

export interface SyncResult {
  insertedEvents: number;
  rebuiltSessions: number;
  open: boolean;
  lastSyncAt: number;
  daysSinceLastSync: number | null;
}

/**
 * Pull new events, rebuild affected sessions, persist.
 *
 * Coverage is the key idea: we record the window we actually queried, merged
 * across syncs. Sessions are never allowed to extend across an unverified gap,
 * so closing the app for a week cannot turn into a week-long session.
 */
export async function runSync(deps: SyncDeps): Promise<SyncResult> {
  const now = deps.now?.() ?? Date.now();
  const { bridge, repo } = deps;

  const state = await repo.getSyncState();
  const firstRun = state.lastEventTimestamp == null && state.coverage.length === 0;

  const since = firstRun
    ? now - FIRST_SYNC_WINDOW_MS
    : Math.max(0, (state.lastEventTimestamp ?? now) - OVERLAP_MS);

  deps.onProgress?.('Reading usage events…');
  const raw = await bridge.getEvents(since, now);
  const events = dedupeAndSortEvents(raw);

  // Resolve labels/system flags for packages we have not seen yet.
  const known = await repo.getApps();
  const unknown = [...new Set(events.map((e) => e.packageName))].filter((p) => !known[p]);
  deps.onProgress?.(unknown.length ? 'Resolving app names…' : 'Building sessions…');
  let apps: AppInfo[] = [];
  if (unknown.length) {
    apps = await bridge.getAppInfo(unknown);
    await repo.putApps(apps);
  }
  const appMap: Record<string, AppInfo> = { ...known };
  for (const a of apps) appMap[a.packageName] = a;

  const labels: Record<string, string> = {};
  const system: Record<string, boolean> = {};
  for (const [pkg, info] of Object.entries(appMap)) {
    labels[pkg] = info.label;
    system[pkg] = info.isSystem;
  }

  const coverage = mergeCoverage([...state.coverage, { start: since, end: now }]);

  // Everything from here on is rebuilt: the open session from last time, plus
  // any session starting inside the re-read window.
  const windowStart = Math.min(
    state.open?.start ?? Number.POSITIVE_INFINITY,
    events.length ? events[0].timestamp : Number.POSITIVE_INFINITY,
    state.lastEventTimestamp ?? Number.POSITIVE_INFINITY,
    since,
  );
  const rebuildFrom = Number.isFinite(windowStart) ? windowStart : since;
  const open =
    state.open && state.open.start >= rebuildFrom ? state.open : null;

  const stored = await repo.getEvents(rebuildFrom);
  const merged = dedupeAndSortEvents([...stored, ...events]);

  const built = buildSessions(merged, {
    open,
    coverage,
    now,
    labels,
    isSystem: system,
  });

  deps.onProgress?.('Saving…');
  await repo.putEvents(events);
  await repo.deleteSessionsFrom(rebuildFrom);
  await repo.putSessions(built.sessions);

  const nextState: SyncState = {
    lastEventTimestamp: now,
    lastSyncAt: now,
    coverage,
    open: built.open,
  };
  await repo.putSyncState(nextState);

  return {
    insertedEvents: events.length,
    rebuiltSessions: built.sessions.length,
    open: Boolean(built.open),
    lastSyncAt: now,
    daysSinceLastSync: state.lastSyncAt ? (now - state.lastSyncAt) / DAY_MS : null,
  };
}

/** Warn when history is at risk of being pruned by Android. */
export function retentionWarning(state: SyncState, now = Date.now()): string | null {
  if (!state.lastSyncAt) return null;
  const age = now - state.lastSyncAt;
  if (age > RETENTION_MS) {
    return 'You have not opened Timely in over 5 days. Android may already have deleted some usage events.';
  }
  if (age > RETENTION_MS * 0.7) {
    return 'Open Timely soon — Android keeps usage events for only a few days.';
  }
  return null;
}

/** Merge an imported backup into the existing store. */
export async function importBackup(
  repo: Repository,
  sessions: Session[],
  events: RawUsageEvent[],
  syncState: SyncState,
): Promise<void> {
  const existingEvents = await repo.getAllEvents();
  const existingSessions = await repo.getAllSessions();
  const mergedEvents = dedupeAndSortEvents([...existingEvents, ...events]);
  const byId = new Map<string, Session>();
  for (const s of existingSessions) byId.set(s.id, s);
  for (const s of sessions) byId.set(s.id, s);
  await repo.replaceAll([...byId.values()], mergedEvents);

  const current = await repo.getSyncState();
  await repo.putSyncState({
    lastEventTimestamp: Math.max(
      current.lastEventTimestamp ?? 0,
      syncState.lastEventTimestamp ?? 0,
    ) || null,
    lastSyncAt: Math.max(current.lastSyncAt ?? 0, syncState.lastSyncAt ?? 0) || null,
    coverage: mergeCoverage([...current.coverage, ...syncState.coverage]),
    open: current.open ?? syncState.open,
  });
}
