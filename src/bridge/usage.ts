import { Capacitor, registerPlugin } from '@capacitor/core';
import type { AppInfo, RawUsageEvent } from '../domain/types';
import { normalizeKind } from '../domain/events';

/** Shape returned by the Kotlin plugin. */
export interface AndroidUsageEvent {
  packageName: string;
  /** Android constant name, e.g. ACTIVITY_RESUMED. */
  eventType: string;
  timestamp: number;
  className?: string;
}

interface UsagePlugin {
  hasPermission(): Promise<{ granted: boolean }>;
  openPermissionSettings(): Promise<void>;
  getEvents(o: { since: number; until: number }): Promise<{
    events: AndroidUsageEvent[];
    firstAvailable: number | null;
  }>;
  getAppInfo(o: { packages: string[] }): Promise<{ apps: AppInfo[] }>;
}

export interface UsageBridge {
  isNative(): boolean;
  hasPermission(): Promise<boolean>;
  openPermissionSettings(): Promise<void>;
  getEvents(since: number, until: number): Promise<RawUsageEvent[]>;
  getAppInfo(packages: string[]): Promise<AppInfo[]>;
}

const NativeUsage = registerPlugin<UsagePlugin>('Usage');

export function toRawEvents(events: AndroidUsageEvent[]): RawUsageEvent[] {
  return events.map((e) => ({
    packageName: e.packageName,
    kind: normalizeKind(e.eventType),
    timestamp: e.timestamp,
    className: e.className,
  }));
}

export const nativeBridge: UsageBridge = {
  isNative: () => true,
  async hasPermission() {
    const res = await NativeUsage.hasPermission();
    return Boolean(res?.granted);
  },
  async openPermissionSettings() {
    await NativeUsage.openPermissionSettings();
  },
  async getEvents(since, until) {
    const res = await NativeUsage.getEvents({ since, until });
    return toRawEvents(res?.events ?? []);
  },
  async getAppInfo(packages) {
    if (!packages.length) return [];
    const res = await NativeUsage.getAppInfo({ packages });
    return res?.apps ?? [];
  },
};

export function isNativePlatform(): boolean {
  try {
    return Capacitor.isNativePlatform();
  } catch {
    return false;
  }
}
