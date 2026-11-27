import Dexie, { type Table } from 'dexie';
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

interface MetaRow<T = unknown> {
  key: string;
  value: T;
}

interface EventRow extends RawUsageEvent {
  id: string;
}

export class TimelyDb extends Dexie {
  sessions!: Table<Session, string>;
  events!: Table<EventRow, string>;
  apps!: Table<AppInfo, string>;
  meta!: Table<MetaRow, string>;

  constructor(name = 'timely') {
    super(name);
    this.version(1).stores({
      sessions: 'id, start, end, dayKey, packageName',
      events: 'id, timestamp, packageName, kind',
      apps: 'packageName',
      meta: 'key',
    });
  }
}

function eventId(e: RawUsageEvent): string {
  return `${e.packageName}|${e.kind}|${e.timestamp}`;
}

export class DexieRepository implements Repository {
  constructor(private db: TimelyDb = new TimelyDb()) {}

  async getSessions(startMs: number, endMs: number): Promise<Session[]> {
    // Any session that starts before the range end and ends after the range
    // start overlaps it. Index on start keeps this cheap at personal volumes.
    return this.db.sessions
      .where('start')
      .below(endMs)
      .and((s) => s.end > startMs)
      .toArray();
  }

  async getAllSessions(): Promise<Session[]> {
    return this.db.sessions.toArray();
  }

  async putSessions(sessions: Session[]): Promise<void> {
    if (!sessions.length) return;
    await this.db.sessions.bulkPut(sessions);
  }

  async deleteSessionsFrom(startMs: number): Promise<void> {
    const ids = await this.db.sessions
      .where('start')
      .aboveOrEqual(startMs)
      .primaryKeys();
    if (ids.length) await this.db.sessions.bulkDelete(ids);
  }

  async replaceAll(sessions: Session[], events: RawUsageEvent[]): Promise<void> {
    await this.db.transaction('rw', this.db.sessions, this.db.events, async () => {
      await this.db.sessions.clear();
      await this.db.events.clear();
      if (sessions.length) await this.db.sessions.bulkPut(sessions);
      if (events.length) {
        await this.db.events.bulkPut(
          events.map((e) => ({ ...e, id: eventId(e) })),
        );
      }
    });
  }

  async getEvents(fromMs: number): Promise<RawUsageEvent[]> {
    const rows = await this.db.events.where('timestamp').aboveOrEqual(fromMs).toArray();
    return rows;
  }

  async getAllEvents(): Promise<RawUsageEvent[]> {
    return this.db.events.toArray();
  }

  async putEvents(events: RawUsageEvent[]): Promise<void> {
    if (!events.length) return;
    await this.db.events.bulkPut(events.map((e) => ({ ...e, id: eventId(e) })));
  }

  async putApps(apps: AppInfo[]): Promise<void> {
    if (!apps.length) return;
    await this.db.apps.bulkPut(apps);
  }

  async getApps(): Promise<Record<string, AppInfo>> {
    const rows = await this.db.apps.toArray();
    return Object.fromEntries(rows.map((a) => [a.packageName, a]));
  }

  async getSyncState(): Promise<SyncState> {
    const row = await this.db.meta.get('sync');
    return { ...EMPTY_SYNC_STATE, ...(row?.value as Partial<SyncState> | undefined) };
  }

  async putSyncState(state: SyncState): Promise<void> {
    await this.db.meta.put({ key: 'sync', value: state });
  }

  async getSettings(): Promise<Settings> {
    const row = await this.db.meta.get('settings');
    return { ...DEFAULT_SETTINGS, ...(row?.value as Partial<Settings> | undefined) };
  }

  async putSettings(settings: Settings): Promise<void> {
    await this.db.meta.put({ key: 'settings', value: settings });
  }

  async clearAll(): Promise<void> {
    await this.db.transaction(
      'rw',
      this.db.sessions,
      this.db.events,
      this.db.apps,
      this.db.meta,
      async () => {
        await Promise.all([
          this.db.sessions.clear(),
          this.db.events.clear(),
          this.db.apps.clear(),
          this.db.meta.clear(),
        ]);
      },
    );
  }

  async countSessions(): Promise<number> {
    return this.db.sessions.count();
  }

  async countEvents(): Promise<number> {
    return this.db.events.count();
  }
}
