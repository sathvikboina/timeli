#!/usr/bin/env python3
"""Generates WORKLOG.xlsx — the project's work log and feature tracker.

Run: python3 scripts/make-worklog.py
"""
from datetime import date
from pathlib import Path

from openpyxl import Workbook
from openpyxl.styles import Alignment, Border, Font, PatternFill, Side
from openpyxl.utils import get_column_letter

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / "WORKLOG.xlsx"

DARK = "12141A"
ACCENT = "3B5BDB"
LIGHT = "EEF2FF"
GREEN = "D9FBE5"
AMBER = "FEF3C7"
RED = "FEE2E2"
GREY = "F1F3F7"

thin = Side(style="thin", color="D8DEE9")
BORDER = Border(left=thin, right=thin, top=thin, bottom=thin)


def style_sheet(ws, widths, freeze="A2"):
    for i, w in enumerate(widths, start=1):
        ws.column_dimensions[get_column_letter(i)].width = w
    ws.freeze_panes = freeze
    ws.auto_filter.ref = ws.dimensions
    for cell in ws[1]:
        cell.font = Font(bold=True, color="FFFFFF", size=11)
        cell.fill = PatternFill("solid", fgColor=DARK)
        cell.alignment = Alignment(vertical="center", horizontal="left")
        cell.border = BORDER
    ws.row_dimensions[1].height = 26
    for row in ws.iter_rows(min_row=2):
        for cell in row:
            cell.alignment = Alignment(vertical="top", wrap_text=True)
            cell.border = BORDER
            cell.font = Font(size=10)


def add_rows(ws, rows, status_col=None):
    for r in rows:
        ws.append(r)
        if status_col is not None:
            cell = ws.cell(row=ws.max_row, column=status_col)
            color = {
                "Done": GREEN,
                "Passing": GREEN,
                "Built": GREEN,
                "Deferred": AMBER,
                "Unverified": AMBER,
                "Blocked": RED,
            }.get(str(cell.value))
            if color:
                cell.fill = PatternFill("solid", fgColor=color)


wb = Workbook()

# ---------------------------------------------------------------- Overview
ws = wb.active
ws.title = "Overview"
ws["A1"] = "Timely — work log"
ws["A1"].font = Font(size=20, bold=True, color=DARK)
ws["A2"] = "A personal Android timeline of how you used your phone."
ws["A2"].font = Font(size=11, italic=True, color="5B6478")
ws["A3"] = f"Last updated: {date.today().isoformat()}"
ws["A3"].font = Font(size=10, color="5B6478")

summary = [
    ("Project", "Timely (timeli)"),
    ("Repository", "https://github.com/sathvikboina/timeli"),
    ("Stack", "React 19 · TypeScript · Vite 7 · Capacitor 7 · Dexie 4 · Kotlin plugin"),
    ("Platform", "Android APK, fully offline"),
    ("Status", "Complete MVP implemented; 33 tests passing; web build clean; APK pending first CI build"),
    ("Tests", "33 passed / 33 (sessions, coverage, zoom, export, sync)"),
    ("Web bundle", "374 kB JS (119 kB gzip), 15 kB CSS"),
    ("Screens verified", "Timeline, block sheet, settings, zoom, light theme, no-data day (Playwright)"),
]
row = 5
for k, v in summary:
    ws.cell(row=row, column=1, value=k).font = Font(bold=True, size=10)
    ws.cell(row=row, column=2, value=v).font = Font(size=10)
    row += 1

ws.cell(row=row + 1, column=1, value="Known limitations").font = Font(bold=True, size=11)
limitations = [
    "The Kotlin plugin has not been compiled on this machine; the first GitHub Actions run is the real test.",
    "Split-screen / picture-in-picture is rendered as a single lane: last focused app wins.",
    "Android prunes usage events after ~5 days, so history only advances when the app is opened.",
    "The web preview uses mock data and Dexie in the browser; the APK is the real target.",
]
for i, text in enumerate(limitations):
    ws.cell(row=row + 2 + i, column=1, value=f"• {text}").font = Font(size=10, color="5B6478")
ws.column_dimensions["A"].width = 22
ws.column_dimensions["B"].width = 100

# ---------------------------------------------------------------- Worklog
ws = wb.create_sheet("Worklog")
ws.append(["#", "Date", "Area", "Work item", "Status", "Details"])
worklog = [
    (1, "2026-11-27", "Planning", "Read the Word build plan and extracted requirements", "Done",
     "Parsed the .docx, reviewed scope, decisions, data model, phases, risks."),
    (2, "2026-11-27", "Planning", "Design review + 8 locked decisions", "Done",
     "Midnight clipping moved to render time; open-session state persisted; coverage-aware sessions; IndexedDB durability plan; explicit Android event mapping; single-lane split-screen; deterministic ids; system-app filter in MVP."),
    (3, "2026-11-27", "Scaffold", "Vite + React 19 + TypeScript + Capacitor project", "Done",
     "package.json, tsconfig, vite.config, capacitor.config (androidScheme pinned), index.html, .gitignore. 197 npm packages installed."),
    (4, "2026-11-27", "Domain", "Shared types and time helpers", "Done",
     "RawUsageEvent, Session, OpenSession, CoverageRange, SyncState, Settings; local dayKey, DST-safe day bounds, duration/clock formatting."),
    (5, "2026-11-27", "Domain", "Android event normalization table", "Done",
     "ACTIVITY_RESUMED/PAUSED/STOPPED, SCREEN_INTERACTIVE/NON_INTERACTIVE, KEYGUARD, DEVICE_SHUTDOWN/STARTUP, MOVE_TO_* aliases; unknown types degrade to 'other'."),
    (6, "2026-11-27", "Domain", "Session builder state machine", "Done",
     "Foreground opens; same-app resume continues; pause alone never closes; stop/screen-off/lock/shutdown close; orphan events ignored; open session never extrapolated."),
    (7, "2026-11-27", "Domain", "Coverage model", "Done",
     "mergeCoverage, coveredEnd, gapsInRange: sessions cannot span time the app never verified, so a week without opening cannot become a week-long session."),
    (8, "2026-11-27", "Domain", "Render-time midnight clipping", "Done",
     "Sessions stored whole; clipSession/clipSessions split for display and summaries only. Prevents duplicated rows and inflated session counts."),
    (9, "2026-11-27", "Domain", "Day summary", "Done",
     "Total screen time, per-app totals, session/app counts, top-5 selection."),
    (10, "2026-11-27", "Domain", "Zoom math", "Done",
     "4 levels (24h, 2h, 30m, 5m), anchor-preserving zoom, clamped pan, pixel/time conversion, local-midnight-aligned ticks."),
    (11, "2026-11-27", "Domain", "Backup format", "Done",
     "Versioned JSON (sessions, events, sync state, settings); validating parser that drops malformed rows and rejects foreign files."),
    (12, "2026-11-27", "Data", "Dexie repository", "Done",
     "Tables: sessions, events, apps, meta. Overlap queries, windowed deletes, transactional replaceAll, sync/settings persistence."),
    (13, "2026-11-27", "Data", "In-memory repository", "Done",
     "Same interface for unit tests and headless scenarios."),
    (14, "2026-11-27", "Bridge", "Capacitor usage bridge + browser mock", "Done",
     "Typed registerPlugin('Usage') wrapper; deterministic multi-day mock generator for browser demos."),
    (15, "2026-11-27", "Sync", "Sync pipeline", "Done",
     "Watermark + 1h overlap, dedupe, windowed rebuild, coverage merge, label/system flag resolution, auto-backup after every sync."),
    (16, "2026-11-27", "State", "React data layer", "Done",
     "Boot/permission gating, day loading, live open session, retention warning, export/import/clear, toasts, theme."),
    (17, "2026-11-27", "UI", "Timeline surface", "Done",
     "Day ruler, colored blocks, gap hatching, now line, live session, pinch/drag/wheel/buttons, tap-nearest-session hit testing."),
    (18, "2026-11-27", "UI", "Supporting screens", "Done",
     "Header/day navigation + date jump, block detail sheet, summary, permission screen, settings, raw-event debug view, empty/error/loading states."),
    (19, "2026-11-27", "Native", "Kotlin UsagePlugin", "Done",
     "hasPermission, openPermissionSettings, getEvents (queryEvents), getAppInfo (label + FLAG_SYSTEM); numeric event constants for minSdk safety."),
    (20, "2026-11-27", "Native", "MainActivity registration + patch script", "Done",
     "registerPlugin before super.onCreate; script copies Kotlin files, adds PACKAGE_USAGE_STATS, fixes app label."),
    (21, "2026-11-27", "CI", "GitHub Actions APK workflow", "Done",
     "Test + web build job; APK job: JDK 21, setup-android, cap add, patch, sync, assembleDebug, artifact upload, optional stable keystore."),
    (22, "2026-11-27", "Tests", "33 unit tests across 5 suites", "Passing",
     "Sessions (11), coverage (6), zoom (7), export/clipping/summary (5), sync (4)."),
    (23, "2026-11-27", "Build", "Type-check + production build", "Passing",
     "tsc --noEmit clean; Vite build clean; no dynamic-import warnings."),
    (24, "2026-11-27", "Verify", "Headless browser verification", "Done",
     "Playwright at 390x844: timeline renders, block sheet, 3x zoom to 5m, fit day, settings, export→import round trip, light theme, no-data day. Zero console errors."),
    (25, "2026-11-27", "Fixes", "Bugs found during verification", "Done",
     "Zoom-in level order; StrictMode double boot; Settings/Debug effect loops; tick alignment to UTC instead of local midnight; block padding forcing 14px widths; unusable 2px tap targets; CI secret used in an if-expression."),
    (26, "2026-11-27", "Docs", "README + this workbook", "Done",
     "Setup, architecture, decisions, testing, CI signing, limitations."),
]
add_rows(ws, worklog, status_col=5)
style_sheet(ws, [5, 12, 12, 46, 11, 78])

# ---------------------------------------------------------------- Features
ws = wb.create_sheet("Features")
ws.append(["Feature", "Phase", "Status", "Notes"])
features = [
    ("Read Android usage events", "0", "Built", "UsageStatsManager.queryEvents via the Usage plugin."),
    ("Usage Access permission flow", "0", "Built", "Permission screen, open-settings, re-check."),
    ("Raw event debug view", "0", "Built", "Last hour, live from the bridge."),
    ("Session builder", "1", "Built", "Foreground/background/stop/screen/lock handling."),
    ("Persistent local history", "1", "Built", "IndexedDB via Dexie; no automatic deletion."),
    ("Sync with overlap + dedupe", "1", "Built", "1h overlap, deterministic ids, windowed rebuild."),
    ("Honest gap tracking", "1", "Built", "Coverage ranges; 'no data' instead of zero."),
    ("Per-day timeline", "2", "Built", "00:00–24:00 horizontal blocks, app colors."),
    ("Day navigation + date jump", "2", "Built", "Prev/next, date picker, back-to-today."),
    ("Block detail", "2", "Built", "App, start, end, duration, package."),
    ("Day summary", "2", "Built", "Total screen time, top five apps, session count."),
    ("No-data / empty / error states", "2", "Built", "Distinguishes never-synced from zero usage."),
    ("Zoom 24h → 5m", "3", "Built", "Buttons, pinch, ctrl+wheel, fit-day."),
    ("Pan while zoomed", "3", "Built", "Drag with pointer capture after movement."),
    ("Dark / light / system theme", "3", "Built", "CSS variables, persisted."),
    ("JSON export / import", "3", "Built", "Versioned, validated, merge-on-import."),
    ("Auto-backup after sync", "3", "Built", "Private app storage, protects against WebView eviction."),
    ("Hide system apps", "4", "Built", "Toggle on by default."),
    ("Weekly view", "4", "Deferred", "Seven stacked days; not needed for the core question."),
    ("Rename / hide specific apps", "4", "Deferred", "Post-MVP."),
    ("Background collection", "4", "Deferred", "WorkManager job; deliberate cut for battery/privacy."),
    ("App icons", "—", "Deferred", "Labels are enough per the plan."),
    ("Cloud sync / sharing", "—", "Deferred", "Non-goal: offline only."),
]
add_rows(ws, features, status_col=3)
style_sheet(ws, [34, 8, 12, 74])

# ---------------------------------------------------------------- Decisions
ws = wb.create_sheet("Decisions")
ws.append(["Decision", "Choice", "Why"])
decisions = [
    ("Midnight splitting", "At render time only", "Keeps storage, dedupe and session counts simple; no double rows."),
    ("Open sessions", "Persisted as state, closed by the next real event", "Leaving an app open for days must never become a days-long session."),
    ("Gaps", "Coverage ranges merged across syncs", "Verified time only; a forgotten sync shows as a gap, not invented usage."),
    ("Session ids", "Deterministic hash of (package, start, end)", "Rebuilds are idempotent."),
    ("Storage", "IndexedDB + auto JSON copy in app files", "IndexedDB can be evicted; the copy makes history recoverable."),
    ("androidScheme", "Pinned to https, never changed", "IndexedDB is origin-scoped; changing it orphans the database."),
    ("Event mapping", "Explicit table, unknown → other", "OEMs emit differing event types; degrade instead of crash."),
    ("Pause semantics", "Pause alone never ends a session", "Dialogs, PiP, split screen and the shade all cause pauses."),
    ("Split screen", "Single lane, last focused wins", "Simplest honest model; stacked lanes deferred."),
    ("System apps", "Filter in MVP, on by default", "Launcher/SystemUI otherwise dominate the first render."),
    ("Keystore", "Stable debug key via CI secret", "Successive APKs update in place without losing data."),
    ("Native surface", "4 methods only", "All interpretation stays in TypeScript and is unit-testable."),
]
add_rows(ws, decisions)
style_sheet(ws, [26, 46, 78])

wb.save(OUT)
print(f"wrote {OUT}")
