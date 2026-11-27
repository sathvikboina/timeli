import type {
  AppInfo,
  CoverageRange,
  OpenSession,
  RawUsageEvent,
  Session,
  Settings,
  SyncState,
} from '../domain/types';

export interface Repository {
  // sessions
  getSessions(startMs: number, endMs: number): Promise<Session[]>;
  getAllSessions(): Promise<Session[]>;
  putSessions(sessions: Session[]): Promise<void>;
  deleteSessionsFrom(startMs: number): Promise<void>;
  replaceAll(sessions: Session[], events: RawUsageEvent[]): Promise<void>;

  // raw events (kept so sessions can be rebuilt correctly)
  getEvents(fromMs: number): Promise<RawUsageEvent[]>;
  getAllEvents(): Promise<RawUsageEvent[]>;
  putEvents(events: RawUsageEvent[]): Promise<void>;

  // apps
  putApps(apps: AppInfo[]): Promise<void>;
  getApps(): Promise<Record<string, AppInfo>>;

  // sync + settings
  getSyncState(): Promise<SyncState>;
  putSyncState(state: SyncState): Promise<void>;
  getSettings(): Promise<Settings>;
  putSettings(settings: Settings): Promise<void>;

  clearAll(): Promise<void>;
  countSessions(): Promise<number>;
  countEvents(): Promise<number>;
}

export const EMPTY_SYNC_STATE: SyncState = {
  lastEventTimestamp: null,
  lastSyncAt: null,
  coverage: [] as CoverageRange[],
  open: null as OpenSession | null,
};
