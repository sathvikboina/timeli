import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'com.sathvik.timely',
  appName: 'Timely',
  webDir: 'dist',
  // IMPORTANT: IndexedDB is origin-scoped. Never change this value, or the
  // existing database becomes unreachable.
  server: {
    androidScheme: 'https',
  },
  plugins: {
    CapacitorHttp: { enabled: false },
  },
};

export default config;
