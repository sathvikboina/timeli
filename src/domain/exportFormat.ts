import type {
  CoverageRange,
  RawUsageEvent,
  Session,
  Settings,
  SyncState,
} from './types';
import { DEFAULT_SETTINGS } from './types';
import { clampWindow } from './zoom';
import { dayKeyOf } from './time';

export const EXPORT_VERSION = 1;
export const EXPORT_KIND = 'timely-backup';

export interface TimelyExport {
  kind: typeof EXPORT_KIND;
  version: number;
  exportedAt: number;
  sessions: Session[];
  events: RawUsageEvent[];
  syncState: SyncState;
  settings: Settings;
}

export interface ExportInput {
  sessions: Session[];
  events: RawUsageEvent[];
  syncState: SyncState;
  settings: Settings;
  now?: number;
}

export function buildExport(input: ExportInput): TimelyExport {
  return {
    kind: EXPORT_KIND,
    version: EXPORT_VERSION,
    exportedAt: input.now ?? Date.now(),
    sessions: input.sessions,
    events: input.events,
    syncState: {
      lastEventTimestamp: input.syncState.lastEventTimestamp,
      lastSyncAt: input.syncState.lastSyncAt,
      coverage: input.syncState.coverage,
      open: input.syncState.open,
    },
    settings: { ...DEFAULT_SETTINGS, ...input.settings },
  };
}

function isNum(v: unknown): v is number {
  return typeof v === 'number' && Number.isFinite(v);
}

function assert(cond: unknown, msg: string): asserts cond {
  if (!cond) throw new Error(msg);
}

export function parseExport(json: string): TimelyExport {
  let raw: any;
  try {
    raw = JSON.parse(json);
  } catch {
    throw new Error('That file is not valid JSON.');
  }
  assert(raw && typeof raw === 'object', 'Backup is empty or malformed.');
  assert(raw.kind === EXPORT_KIND, 'This is not a Timely backup.');
  assert(isNum(raw.version) && raw.version <= EXPORT_VERSION, 'Backup version is too new.');
  assert(Array.isArray(raw.sessions), 'Backup is missing sessions.');
  assert(Array.isArray(raw.events), 'Backup is missing events.');

  const sessions: Session[] = raw.sessions
    .filter(
      (s: any) =>
        s &&
        typeof s.id === 'string' &&
        typeof s.packageName === 'string' &&
        isNum(s.start) &&
        isNum(s.end) &&
        s.end > s.start,
    )
    .map((s: any) => ({
      id: s.id,
      packageName: s.packageName,
      appLabel: typeof s.appLabel === 'string' ? s.appLabel : s.packageName,
      isSystem: Boolean(s.isSystem),
      start: s.start,
      end: s.end,
      durationMs: s.end - s.start,
      dayKey: typeof s.dayKey === 'string' ? s.dayKey : dayKeyOf(s.start),
    }));

  const events: RawUsageEvent[] = raw.events
    .filter(
      (e: any) =>
        e &&
        typeof e.packageName === 'string' &&
        typeof e.kind === 'string' &&
        isNum(e.timestamp),
    )
    .map((e: any) => ({
      packageName: e.packageName,
      kind: e.kind,
      timestamp: e.timestamp,
      className: typeof e.className === 'string' ? e.className : undefined,
    }));

  const sync = raw.syncState ?? {};
  const coverage: CoverageRange[] = Array.isArray(sync.coverage)
    ? sync.coverage
        .filter((r: any) => r && isNum(r.start) && isNum(r.end) && r.end > r.start)
        .map((r: any) => ({ start: r.start, end: r.end }))
    : [];

  const syncState: SyncState = {
    lastEventTimestamp: isNum(sync.lastEventTimestamp) ? sync.lastEventTimestamp : null,
    lastSyncAt: isNum(sync.lastSyncAt) ? sync.lastSyncAt : null,
    coverage,
    open:
      sync.open && typeof sync.open.packageName === 'string' && isNum(sync.open.start)
        ? {
            packageName: sync.open.packageName,
            appLabel:
              typeof sync.open.appLabel === 'string' ? sync.open.appLabel : sync.open.packageName,
            isSystem: Boolean(sync.open.isSystem),
            start: sync.open.start,
            lastEventTs: isNum(sync.open.lastEventTs) ? sync.open.lastEventTs : sync.open.start,
          }
        : null,
  };

  const settings: Settings = {
    theme: ['system', 'dark', 'light'].includes(raw.settings?.theme)
      ? raw.settings.theme
      : DEFAULT_SETTINGS.theme,
    hideSystemApps:
      typeof raw.settings?.hideSystemApps === 'boolean'
        ? raw.settings.hideSystemApps
        : DEFAULT_SETTINGS.hideSystemApps,
    lastExportAt: isNum(raw.settings?.lastExportAt) ? raw.settings.lastExportAt : null,
  };

  return {
    kind: EXPORT_KIND,
    version: raw.version,
    exportedAt: isNum(raw.exportedAt) ? raw.exportedAt : Date.now(),
    sessions,
    events,
    syncState,
    settings,
  };
}

/** Clamp a restored window so a bad import can't break the view. */
export function sanitizeWindow(w: { start: number; end: number }, bounds: { start: number; end: number }) {
  return clampWindow(w, bounds);
}
