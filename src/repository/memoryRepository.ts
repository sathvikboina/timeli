import type {
  AppInfo,
  RawUsageEvent,
  Session,
  Settings,
  SyncState,
} from '../domain/types';
import { DEFAULT_SETTINGS } from '../domain/types';
import type { Repository } from './types';
import { EMPTY_SYNC_STATE } from './types';

/** In-memory repository used by tests and the browser demo. */
export class MemoryRepository implements Repository {
  private sessions = new Map<string, Session>();
  private events = new Map<string, RawUsageEvent>();
  private apps: Record<string, AppInfo> = {};
  private sync: SyncState = { ...EMPTY_SYNC_STATE };
  private settings: Settings = { ...DEFAULT_SETTINGS };

  private eventId(e: RawUsageEvent) {
    return `${e.packageName}|${e.kind}|${e.timestamp}`;
  }

  async getSessions(startMs: number, endMs: number): Promise<Session[]> {
    return [...this.sessions.values()]
      .filter((s) => s.start < endMs && s.end > startMs)
      .sort((a, b) => a.start - b.start);
  }

  async getAllSessions(): Promise<Session[]> {
    return [...this.sessions.values()].sort((a, b) => a.start - b.start);
  }

  async putSessions(sessions: Session[]): Promise<void> {
    for (const s of sessions) this.sessions.set(s.id, s);
  }

  async deleteSessionsFrom(startMs: number): Promise<void> {
    for (const [id, s] of this.sessions) {
      if (s.start >= startMs) this.sessions.delete(id);
    }
  }

  async replaceAll(sessions: Session[], events: RawUsageEvent[]): Promise<void> {
    this.sessions.clear();
    this.events.clear();
    await this.putSessions(sessions);
    await this.putEvents(events);
  }

  async getEvents(fromMs: number): Promise<RawUsageEvent[]> {
    return [...this.events.values()]
      .filter((e) => e.timestamp >= fromMs)
      .sort((a, b) => a.timestamp - b.timestamp);
  }

  async getAllEvents(): Promise<RawUsageEvent[]> {
    return [...this.events.values()].sort((a, b) => a.timestamp - b.timestamp);
  }

  async putEvents(events: RawUsageEvent[]): Promise<void> {
    for (const e of events) this.events.set(this.eventId(e), e);
  }

  async putApps(apps: AppInfo[]): Promise<void> {
    for (const a of apps) this.apps[a.packageName] = a;
  }

  async getApps(): Promise<Record<string, AppInfo>> {
    return { ...this.apps };
  }

  async getSyncState(): Promise<SyncState> {
    return {
      ...this.sync,
      coverage: this.sync.coverage.map((r) => ({ ...r })),
      open: this.sync.open ? { ...this.sync.open } : null,
    };
  }

  async putSyncState(state: SyncState): Promise<void> {
    this.sync = {
      ...state,
      coverage: state.coverage.map((r) => ({ ...r })),
      open: state.open ? { ...state.open } : null,
    };
  }

  async getSettings(): Promise<Settings> {
    return { ...this.settings };
  }

  async putSettings(settings: Settings): Promise<void> {
    this.settings = { ...settings };
  }

  async clearAll(): Promise<void> {
    this.sessions.clear();
    this.events.clear();
    this.apps = {};
    this.sync = { ...EMPTY_SYNC_STATE };
    this.settings = { ...DEFAULT_SETTINGS };
  }

  async countSessions(): Promise<number> {
    return this.sessions.size;
  }

  async countEvents(): Promise<number> {
    return this.events.size;
  }
}
