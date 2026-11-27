/** Core shared types. Keep this file dependency-free. */

export type RawEventKind =
  | 'foreground'
  | 'background'
  | 'stopped'
  | 'screenOn'
  | 'screenOff'
  | 'lock'
  | 'unlock'
  | 'shutdown'
  | 'boot'
  | 'other';

/** An event as normalized from the Android usage stream. */
export interface RawUsageEvent {
  packageName: string;
  kind: RawEventKind;
  /** epoch milliseconds */
  timestamp: number;
  className?: string;
}

/**
 * A completed stretch of app usage. Sessions are NOT split at midnight;
 * they are clipped to the requested day at render time.
 */
export interface Session {
  id: string;
  packageName: string;
  appLabel: string;
  isSystem: boolean;
  start: number;
  end: number;
  durationMs: number;
  /** Local calendar day of `start` (YYYY-MM-DD), for indexing/convenience only. */
  dayKey: string;
}

/** A session that had no closing event at the end of a sync. */
export interface OpenSession {
  packageName: string;
  appLabel: string;
  isSystem: boolean;
  start: number;
  /** Timestamp of the most recent event that kept this session alive. */
  lastEventTs: number;
}

export interface CoverageRange {
  start: number;
  end: number;
}

/** Time the app has positively verified with Android. */
export interface SyncState {
  lastEventTimestamp: number | null;
  lastSyncAt: number | null;
  coverage: CoverageRange[];
  open: OpenSession | null;
}

export interface AppInfo {
  packageName: string;
  label: string;
  isSystem: boolean;
}

export interface Settings {
  theme: 'system' | 'dark' | 'light';
  hideSystemApps: boolean;
  lastExportAt: number | null;
}

export const DEFAULT_SETTINGS: Settings = {
  theme: 'dark',
  hideSystemApps: true,
  lastExportAt: null,
};
