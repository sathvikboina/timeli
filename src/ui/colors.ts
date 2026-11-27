const PALETTE = [
  '#ef4444', '#f97316', '#f59e0b', '#84cc16', '#22c55e',
  '#14b8a6', '#06b6d4', '#3b82f6', '#6366f1', '#a855f7',
  '#ec4899', '#64748b',
];

export const KNOWN_COLORS: Record<string, string> = {
  'com.google.android.youtube': '#ef4444',
  'com.android.chrome': '#3b82f6',
  'com.whatsapp': '#22c55e',
  'com.spotify.music': '#1db954',
  'com.google.android.gm': '#f59e0b',
  'com.slack': '#a855f7',
  'com.google.android.apps.maps': '#14b8a6',
  'com.android.camera2': '#eab308',
  'com.android.launcher3': '#4b5563',
  'com.android.systemui': '#374151',
  'com.android.settings': '#64748b',
};

function hash(s: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return (h >>> 0);
}

export function colorForPackage(pkg: string): string {
  if (KNOWN_COLORS[pkg]) return KNOWN_COLORS[pkg];
  return PALETTE[hash(pkg) % PALETTE.length];
}

export function withAlpha(hex: string, alpha: number): string {
  if (hex.startsWith('hsl')) return hex;
  const h = hex.replace('#', '');
  const r = parseInt(h.slice(0, 2), 16);
  const g = parseInt(h.slice(2, 4), 16);
  const b = parseInt(h.slice(4, 6), 16);
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}
