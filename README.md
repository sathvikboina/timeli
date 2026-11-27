# Timely

A personal Android app that shows how you used your phone, as a timeline per day.
Every day is a horizontal line from 00:00 to 24:00 with a colored block per app
session. Zoom from the whole day down to five minutes. History is kept forever
on the device.

> "What was I doing at 14:32 last Tuesday?"

Fully offline. No accounts, no servers, no tracking. Android's usage events are
read through the official `UsageStatsManager` API and never leave the phone.

---

## Status

| | |
|---|---|
| MVP | Implemented |
| Tests | 33 passing (`npm test`) |
| Web build | Clean (`npm run build`) |
| APK | Built by GitHub Actions |
| Native plugin | Written, not yet compiled locally — the first CI run is the real test |

See [`WORKLOG.xlsx`](WORKLOG.xlsx) for the full build log, feature tracker and
locked decisions. Screens were verified in a headless browser at 390×844 with
zero console errors.

## Quick start

```bash
npm install
npm run dev        # browser demo with mock data (IndexedDB, no Android needed)
npm test           # 33 unit tests
npm run build      # type-check + production bundle
```

### Build the APK

Local (needs a JDK 21 and the Android SDK):

```bash
npm run android:setup    # build web + cap add android + apply the Kotlin plugin
npm run android:apk      # sync + ./gradlew assembleDebug
# → android/app/build/outputs/apk/debug/app-debug.apk
```

Or push to GitHub and download the `timely-debug-apk` artifact from the
**Build APK** workflow. No local Android Studio is required.

### Install

1. Copy the APK to the phone and install it (allow "install unknown apps").
2. Open Timely → **Open settings** → allow **Usage access** for Timely.
3. Tap **I've granted it**. The first sync pulls everything Android still has
   (about five to seven days).
4. Open the app every few days — Android deletes usage events after roughly
   five days, so unopened days cannot be recovered.

## Architecture

Four layers, each only talking to the one below:

```
UI (React)          screens, timeline, gestures
  ↓
State + domain      sync orchestration, sessions, coverage, zoom, summaries
  ↓
Repository          Dexie over IndexedDB (sessions, events, apps, meta)
  ↓
Native bridge       UsagePlugin.kt — 4 methods, no logic
```

The native plugin deliberately does no interpretation: it returns raw Android
event names and app metadata. Everything else is TypeScript and unit-tested.

```
src/
├─ domain/       types, time, Android event mapping, sessions, coverage,
│                clipping, summary, zoom, backup format
├─ repository/   Dexie implementation + in-memory implementation
├─ bridge/       Capacitor plugin wrapper + deterministic browser mock
├─ sync/         watermark/overlap sync, retention warning, import merge
├─ state/        useTimely() — boot, permissions, day loading, actions
├─ ui/           Header, Timeline, Summary, BlockDetail, Permission,
│                Settings, Debug, colors
└─ lib/          backup files (web download / native Filesystem)
android-template/  UsagePlugin.kt, MainActivity.kt
scripts/           patch-android.mjs, make-worklog.py
tests/             sessions, coverage, zoom, export, sync
```

### Design decisions that matter

**Sessions are never split at midnight in storage.** They are stored whole and
clipped to the visible day at render time. This keeps dedupe, rebuilds and
session counts correct.

**Pause is not "left the app".** Dialogs, picture-in-picture, split screen and
the notification shade all pause an activity. A session ends on another app's
resume, `ACTIVITY_STOPPED`, screen off, lock, or shutdown.

**An open session is persisted, never extrapolated.** If you leave Timely for
three days with an app open, the session cannot become three days long. Closing
it is limited to the last verified instant.

**Coverage, not assumptions.** Every sync records the window it actually
queried. Sessions may not extend across an unverified gap, so a forgotten week
is shown as a gap instead of invented screen time.

**Deterministic ids.** A session id is a hash of `(package, start, end)`, so
rebuilding the same window is idempotent.

**Two copies of the data.** IndexedDB is the working store. After every sync a
JSON copy is written to the app's private files, so WebView storage eviction or
an accidental "clear data" does not silently destroy years of history. Manual
**Export backup** writes to Downloads.

**The debug view exists on purpose.** Settings → *Raw events (last hour)* shows
exactly what Android reports. If the list is empty on a real device, the
permission or the native bridge is the problem — not the timeline.

## Testing

```bash
npm test
```

| Suite | Covers |
|---|---|
| `sessions` | app switches, pause/resume continuation, screen off, stop/lock/shutdown, duplicates, out-of-order events, open sessions, stale sessions, coverage gaps, idempotent ids |
| `coverage` | merging, complements, clamping to verified time |
| `zoom` | px↔time round trip, anchor-preserving zoom, clamping, level stepping, tick alignment |
| `export` | round trip, malformed input, midnight clipping, summary totals |
| `sync` | overlap never duplicates or drops, late close events, coverage stitch, labels/system flags |

## CI and signing

`.github/workflows/build-apk.yml` runs tests, builds the web bundle, generates
the Android project, applies the Kotlin plugin, and uploads `app-debug.apk`.

By default `assembleDebug` signs with the runner's throwaway debug key, which
means each CI build is a *different* app identity and will not update in place.
To fix that, create a keystore once and add its base64 as the
`ANDROID_DEBUG_KEYSTORE` repository secret:

```bash
keytool -genkeypair -v -keystore debug.keystore -storepass android \
  -alias androiddebugkey -keypass android -keyalg RSA -keysize 2048 \
  -validity 10000 -dname "CN=Android Debug,O=Android,C=US"
base64 -w0 debug.keystore   # paste into the secret
```

With the secret present, APKs update over old ones and keep their data.

## Deliberately not built

Weekly view, renaming/hiding individual apps, background collection
(WorkManager), notifications, usage limits, cloud sync, sharing, per-app icons.
The feature test is: does it make the timeline clearer, the history longer, or
the zoom more precise?

## Known limitations

- The Kotlin plugin has not been compiled on the machine that wrote it. If CI
  fails, the Gradle log is the starting point; the plugin is intentionally tiny.
- Split-screen and picture-in-picture render as a single lane (last focused app
  wins).
- Android retains usage events for only a few days. The app warns when history
  is at risk, but it cannot recover days it was not opened.
