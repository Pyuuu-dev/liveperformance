# PulseOps - Design Document

**Date:** 2026-05-18
**Phase:** 1 (MVP)
**Status:** Approved & Implemented

## 1. Overview

PulseOps adalah aplikasi desktop Windows yang menggabungkan monitoring realtime dan optimasi sistem (cleaner, startup manager, kill process). Dibangun dengan Electron + React + TypeScript, dipackage sebagai single portable `.exe` yang langsung jalan dari flashdisk tanpa install dependency.

## 2. Decisions

| # | Keputusan |
|---|---|
| 1 | Pendekatan: MVP dulu, lalu bertahap (3 fase) |
| 2 | Target OS: Windows 10 & 11 x64 |
| 3 | Hak admin: auto-elevate per fitur (UAC saat dibutuhkan) |
| 4 | Cakupan MVP: Monitoring + Cleaner ringan + Startup + Kill process |
| 5 | GPU: multi-vendor (nvidia-smi bundled + fallback systeminformation) |
| 6 | Distribusi: portable .exe single file |
| 7 | Data path: sebelah .exe (true portable), fallback APPDATA |
| 8 | Polling: 1s/2s hanya saat .exe jalan, in-memory ring buffer |
| 9 | Cleaner: standar safe (Temp/Browser/Recycle/Prefetch/Thumbs/DNS) |
| 10 | Tema: Dark default + toggle Light |
| 11 | Tray + floating widget toggle |
| 12 | Bahasa: ID default + i18n ready |
| 13 | Nama produk: **PulseOps** |
| 14 | Arsitektur: 3 proses (main + utility worker + renderer) |
| 15 | Stack: Electron + electron-vite + React + Tailwind + Zustand + Recharts + better-sqlite3 + electron-builder |

## 3. Architecture

```
+-------------------------+        +----------------------------+
|   Main Process          |  IPC   |   Renderer (React)         |
|   - BrowserWindow       | <----> |   - Dashboard / Charts     |
|   - Tray / Widget       |        |   - Cleaner / Processes    |
|   - DB (SQLite)         |        |   - Settings / Startup     |
|   - Cleaner / Startup   |        +----------------------------+
+-------------------------+
            ^
            |  utilityProcess (postMessage)
            v
+-------------------------+
|  Monitor Worker         |
|  - 1s/2s tickers        |
|  - collectors (CPU/RAM/ |
|    GPU/Disk/Net/Procs)  |
|  - nvidia-smi stream    |
|  - in-memory ring buf   |
+-------------------------+
```

## 4. Modules

### 4.1 Monitoring engine
- `electron/workers/monitor.worker.ts` — Utility Process owner of two tickers
- Collectors di `electron/workers/collectors/*` (cpu, memory, gpu-nvidia, gpu-fallback, disk, network, processes)
- NVIDIA pakai `nvidia-smi -lms 1000` (loop mode) untuk hindari spawn cost tiap detik
- Ring buffer 5 menit @ 1s di renderer (Zustand)

### 4.2 Cleaner
- Scanners: `electron/services/cleaner/scanners/*`
- Executor: `shell.trashItem` (recycle) atau `fs.rm` (permanent)
- Whitelist hard-coded baked-in `whitelist.ts`
- Audit log di SQLite (`cleanup_history`, max 200)

### 4.3 Database
- `better-sqlite3` (sync API, native)
- Migrations di `electron/services/db/migrations/`
- Tabel: `settings`, `monitor_session`, `monitor_samples`, `cleanup_history`, `scan_cache`, `user_whitelist`, `startup_state`, `_migrations`
- File: `<exe-dir>/data/pulseops.db` (or `%APPDATA%/PulseOps` fallback)

### 4.4 UI
- React + Vite + Tailwind + shadcn-style tokens
- Routes: `/dashboard`, `/processes`, `/cleaner`, `/startup`, `/settings`, plus `/widget` for floating window
- Zustand stores: `monitor`, `settings`
- i18n via `react-i18next` (id default, en ready)
- Custom title bar (frameless), Mica/Acrylic via `setBackgroundMaterial('mica')` on Win11

### 4.5 Tray + Widget
- Tray icon dynamic by CPU load (low/mid/high colors)
- Floating widget = second BrowserWindow, frameless, transparent, always-on-top
- Widget position persisted in `settings`

## 5. Build & Packaging

- electron-vite multi-entry: main + preload + widget-preload + monitor.worker + renderer + widget renderer
- electron-builder portable target with `unpackDirName: false`
- `asarUnpack` for native modules (`better-sqlite3`, `systeminformation`)
- `extraResources`: bin/ (nvidia-smi.exe, smartctl.exe future) and icons/
- Compression maximum, prune dev deps

## 6. Risks & Mitigations

| Risk | Mitigation |
|------|-----------|
| nvidia-smi bundled outdated vs driver | Prefer driver path if available, fallback to bundled |
| Native rebuild fails | `electron-builder install-app-deps` postinstall, `asarUnpack` for `.node` |
| .exe in write-protected dir | Detect EACCES → fallback to %APPDATA% with warning banner |
| AV false-positive | Documented; Phase 2: code signing |
| UAC fatigue | Batch admin operations under one elevation |
| nvidia-smi spawn cost | Long-lived `-lms 1000` stream, parse CSV |
| Recycle Bin clean is permanent | Explicit confirmation, default off |

## 7. Definition of Done (Phase 1)

- [x] Single portable `.exe` builds via `npm run package`
- [x] Runs from flashdisk without install
- [x] Data dir created next to .exe with APPDATA fallback
- [x] Realtime CPU/RAM/GPU/Disk/Net/processes
- [x] NVIDIA detected via bundled binary or driver, AMD/Intel fallback
- [x] Cleaner: scan → preview → confirm → execute (default recycle)
- [x] Hard whitelist not bypassable from UI
- [x] Tray + floating widget
- [x] Dark/light theme toggle
- [x] ID default + i18n ready
- [x] UAC auto-elevate per feature
- [x] SQLite migrations on first run
- [x] Worker auto-restart with backoff (max 3/60s)

## 8. Roadmap

- **Phase 2 (1.1.0):** Gaming Mode, RAM optimizer (EmptyWorkingSet), auto-cleanup scheduler, notification alerts, command palette, English locale full, Disk Health (smartctl bundled), multi-GPU full UI
- **Phase 3 (2.0.0):** AI optimization recommendation (rule-based engine), Benchmark mode, PDF report export, Plugin system (sandboxed JS), Docker/VPS remote monitoring via socket.io
