import { Capacitor } from '@capacitor/core';

function download(name: string, text: string): void {
  const blob = new Blob([text], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function backupName(): string {
  const d = new Date();
  const pad = (n: number) => String(n).padStart(2, '0');
  return `timely-backup-${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}-${pad(
    d.getHours(),
  )}${pad(d.getMinutes())}.json`;
}

/** Manual export: Downloads on Android (via Documents), blob download on web. */
export async function saveBackupFile(json: string): Promise<string> {
  const name = backupName();
  if (Capacitor.isNativePlatform()) {
    const { Filesystem, Directory, Encoding } = await import('@capacitor/filesystem');
    try {
      await Filesystem.writeFile({
        path: name,
        data: json,
        directory: Directory.Documents,
        encoding: Encoding.UTF8,
        recursive: true,
      });
    } catch {
      await Filesystem.writeFile({
        path: name,
        data: json,
        directory: Directory.Data,
        encoding: Encoding.UTF8,
        recursive: true,
      });
    }
    return name;
  }
  download(name, json);
  return name;
}

/**
 * Safety net: keeps a copy of the DB outside IndexedDB after every sync, so
 * WebView storage eviction cannot silently destroy all history.
 */
export async function saveAutoBackup(json: string): Promise<boolean> {
  if (!Capacitor.isNativePlatform()) return false;
  try {
    const { Filesystem, Directory, Encoding } = await import('@capacitor/filesystem');
    await Filesystem.writeFile({
      path: 'timely-autobackup.json',
      data: json,
      directory: Directory.Data,
      encoding: Encoding.UTF8,
      recursive: true,
    });
    return true;
  } catch {
    return false;
  }
}

export async function readAutoBackup(): Promise<string | null> {
  if (!Capacitor.isNativePlatform()) return null;
  try {
    const { Filesystem, Directory, Encoding } = await import('@capacitor/filesystem');
    const res = await Filesystem.readFile({
      path: 'timely-autobackup.json',
      directory: Directory.Data,
      encoding: Encoding.UTF8,
    });
    return typeof res.data === 'string' ? res.data : await (res.data as Blob).text();
  } catch {
    return null;
  }
}

export function readFileAsText(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result ?? ''));
    reader.onerror = () => reject(new Error('Could not read that file.'));
    reader.readAsText(file);
  });
}
