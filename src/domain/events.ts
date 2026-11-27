import type { RawEventKind } from './types';

/**
 * Android's UsageEvents.Event constants, as strings, mapped to our normalized
 * kinds. The native plugin sends the raw constant name so unknown/new types
 * degrade gracefully instead of being silently coerced.
 *
 * Notes that matter for correctness:
 *  - ACTIVITY_PAUSED is NOT "left the app": dialogs, split screen, PiP and the
 *    notification shade all pause an activity. Only ACTIVITY_STOPPED,
 *    SCREEN_NON_INTERACTIVE, KEYGUARD_SHOWN, DEVICE_SHUTDOWN or another app
 *    coming to the foreground actually end a session.
 *  - MOVE_TO_FOREGROUND / MOVE_TO_BACKGROUND are the deprecated aliases of
 *    ACTIVITY_RESUMED / ACTIVITY_PAUSED (same numeric values).
 */
export const ANDROID_EVENT_KIND: Record<string, RawEventKind> = {
  ACTIVITY_RESUMED: 'foreground',
  MOVE_TO_FOREGROUND: 'foreground',
  ACTIVITY_PAUSED: 'background',
  MOVE_TO_BACKGROUND: 'background',
  ACTIVITY_STOPPED: 'stopped',
  SCREEN_INTERACTIVE: 'screenOn',
  SCREEN_NON_INTERACTIVE: 'screenOff',
  KEYGUARD_SHOWN: 'lock',
  KEYGUARD_HIDDEN: 'unlock',
  DEVICE_SHUTDOWN: 'shutdown',
  DEVICE_STARTUP: 'boot',
  DEVICE_STARTUP_BOOT: 'boot',
  SYSTEM_INTERACTION: 'other',
  USER_INTERACTION: 'other',
  CONFIGURATION_CHANGE: 'other',
  NOTIFICATION_SEEN: 'other',
};

export function normalizeKind(androidType: string): RawEventKind {
  return ANDROID_EVENT_KIND[androidType] ?? 'other';
}

/** Events that can terminate an open session. */
export const CLOSING_KINDS: RawEventKind[] = ['stopped', 'screenOff', 'lock', 'shutdown'];
