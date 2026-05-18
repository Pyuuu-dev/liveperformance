# PulseOps

Aplikasi desktop modern untuk monitoring & optimasi Windows.
Ringan, portable, standalone, langsung jalan dari `.exe` tanpa install dependency.

> Status: **Fase 3** — Monitoring, Cleaner safe, Startup manager, Tray + Floating Widget, Gaming Mode, RAM Optimizer, Disk Health (smartctl), Notification alerts, Auto cleanup scheduler, **AI Recommendations (rule-based + BYOK LLM)**.

## Fitur

### Fase 1
- **Monitoring realtime** (1s/2s polling, hanya saat aplikasi berjalan)
  - CPU usage, suhu, per-core, frekuensi
  - RAM usage (active vs cache)
  - GPU multi-vendor (NVIDIA via `nvidia-smi` bundled, AMD/Intel via `systeminformation`)
  - Disk usage & I/O
  - Network throughput
  - Top processes (CPU/RAM)
- **Cleaner safe-by-default** dengan flow scan → preview → confirm → execute
- **Startup manager**, **Kill heavy process**, tray icon dinamis, floating widget
- **Dark mode default + toggle Light**, **i18n ID/EN**
- **True portable**: SQLite, settings, log di `data/` sebelah `.exe`, fallback `%APPDATA%\PulseOps`

### Fase 2
- **Gaming Mode** — switch power plan ke High Performance + lower priority untuk OneDrive/Dropbox/Slack/Teams/Discord/Spotify, dst. Reversible
- **RAM Optimizer** — `EmptyWorkingSet` via PowerShell P/Invoke
- **Disk Health** — SMART status & temperature via bundled `smartctl.exe`
- **Notification alerts** — sustained-condition (5 ticks) + cooldown per-rule
- **Auto cleanup scheduler** — interval 6/12/24 jam (kategori safe only)

### Fase 3 (baru)
- **Rekomendasi otomatis** — engine rule-based di `electron/services/ai/`. 12 rule yang menganalisis snapshot sistem (CPU, RAM, GPU, disk, top proses, cleanup cache, startup count, gaming mode) dan mengeluarkan kartu saran berbobot severity (info/warning/critical) dengan tombol aksi langsung (Trim RAM, Kill PID, Open Cleaner, dst). Berjalan offline, deterministic, gratis.
- **Tanya AI (BYOK — Bring Your Own Key)** — opsional. User bisa isi API key sendiri di Settings untuk unlock natural-language Q&A:
  - **Groq** (gratis tier generous, latency rendah)
  - **Google Gemini** (gratis tier 60 req/menit untuk Flash)
  - **OpenRouter** (multi-model, ada model gratis)
  - **OpenAI** (gpt-4o-mini, dst)
  - **Anthropic Claude** (Haiku murah)
  - **Custom** (endpoint OpenAI-compatible, mis. self-hosted vLLM atau Ollama via gateway)
  - Key disimpan **terenkripsi** via `safeStorage` Electron (DPAPI di Windows). Snapshot yang dikirim ke provider **diredaksi** (no PIDs, no usernames, no file paths, no command lines, no GPU serials). Request langsung user → provider, tidak melewati server kami.

## Arsitektur

```
electron/
  main.ts
  preload.ts                # contextBridge bridge
  widget-preload.ts
  ipc/                      # monitor, cleaner, system, optimization, ai, ...
  workers/
    monitor.worker.ts       # Utility process polling 1s/2s
    collectors/
  services/
    cleaner/                # scanners + executor + whitelist
    ai/
      engine.ts             # match rules with sustained-condition + cooldown
      rules.ts              # 12 rules, deterministic, pure
      snapshot.ts           # build SnapshotSlim from current system
      llm.ts                # BYOK client (Groq/OpenAI/Anthropic/Gemini/OpenRouter/custom)
    gaming.ts               # Gaming Mode + RAM optimizer
    disk-health.ts          # smartctl JSON wrapper
    notifications.ts        # threshold alerts
    scheduler.ts            # auto-cleanup interval
    startup.ts              # registry/folder Startup
    db.ts                   # better-sqlite3 + migrations
    paths.ts                # true-portable + fallback APPDATA
    elevation.ts            # sudo-prompt UAC
    tray.ts / widget.ts / logger.ts
src/
  routes/                   # Dashboard, Recommendations, Processes, Cleaner, Optimize, Disk, Startup, Settings
  components/, hooks/, store/ (Zustand), i18n/, styles/
resources/
  bin/                      # nvidia-smi.exe, smartctl.exe (NOT committed; provide locally)
  icons/
electron.vite.config.ts
```

## Memulai (development)

```bash
npm install     # auto-rebuild native modules (better-sqlite3)
npm run dev     # electron-vite dev with HMR
npm run package # → release/PulseOps-1.0.0-portable.exe
```

## Native binaries bundled

Sebelum build production, salin binary berikut ke `resources/bin/`:

- `nvidia-smi.exe` — dari `C:\Program Files\NVIDIA Corporation\NVSMI\nvidia-smi.exe`
- `smartctl.exe` — dari https://www.smartmontools.org/

Aplikasi tetap jalan tanpa binary ini, tapi GPU NVIDIA akan terbatas (fallback `systeminformation`) dan halaman Disk Health menampilkan banner "smartctl belum tersedia".

## Hak admin / UAC

PulseOps dijalankan sebagai user biasa (`asInvoker`). UAC hanya muncul saat user men-trigger fitur yang butuh admin (Windows Temp clean, DNS flush, Prefetch clean, Gaming Mode untuk system processes, RAM Optimizer untuk system processes).

## Privacy & AI

- **Rule-based engine selalu offline.** Tidak ada panggilan jaringan dari fitur Rekomendasi default.
- **Tanya AI hanya jalan kalau user secara eksplisit memasukkan API key.** Tidak ada API key bawaan.
- Snapshot yang dikirim ke provider sudah ter-redaksi (lihat `electron/services/ai/llm.ts → redactSnapshot`).
- API key disimpan di SQLite `settings` table dalam bentuk `enc:<base64>` (DPAPI via Electron `safeStorage`). Kalau `safeStorage` tidak tersedia, key disimpan dalam plaintext dan UI menampilkan banner peringatan.

## Aturan keamanan cleaner

- **Hard whitelist** baked-in di `electron/services/cleaner/whitelist.ts`
- Setiap item dicek 2x: oleh scanner (memilih path target) dan oleh executor (defense in depth)
- Default mode `recycle` (`shell.trashItem`) — reversible
- Audit log di SQLite `cleanup_history` (max 200 entry)

## Path data

- Default: `<dir-of-exe>/data/pulseops.db` — true portable
- Fallback: `%APPDATA%\PulseOps\pulseops.db` — bila folder .exe write-protected

## Roadmap selanjutnya

- Benchmark mode (CPU/RAM/disk synthetic), Export PDF report, Plugin system (sandbox JS), Docker/VPS remote monitoring via socket.io, command palette Ctrl+K.

## Lisensi

MIT.

## Disclaimer

Aplikasi ini melakukan operasi yang dapat memengaruhi konfigurasi sistem (delete file, registry edit, kill process, DNS flush, power plan switch, EmptyWorkingSet). Walaupun ada whitelist & confirmation dialog, gunakan dengan pertimbangan dan backup penting sebelum operasi besar. Tidak ada garansi.

## Fitur

### Fase 1
- **Monitoring realtime** (1s/2s polling, hanya saat aplikasi berjalan)
  - CPU usage, suhu, per-core, frekuensi
  - RAM usage (active vs cache)
  - GPU multi-vendor (NVIDIA via `nvidia-smi` bundled, AMD/Intel via `systeminformation`)
  - Disk usage & I/O
  - Network throughput
  - Top processes (CPU/RAM)
- **Cleaner safe-by-default**
  - User Temp, Windows Temp (admin), Browser Cache (Chrome/Edge/Firefox/Brave), Recycle Bin, Prefetch (>30 hari), Thumbnail cache, DNS flush
  - Wajib: scan → preview → confirm → execute. Default mode: Recycle Bin (reversible)
  - Hard whitelist file system penting (System32, WindowsApps, dokumen user, dst)
- **Startup manager** — toggle entry registry dan folder Startup, reversible
- **Kill heavy process** dengan proteksi proses sistem (csrss, lsass, smss, dll)
- **Tray icon dinamis** (warna berubah berdasar beban CPU)
- **Floating widget** mini, frameless, always-on-top, drag-able
- **Dark mode default + toggle Light**, gaya Windows 11
- **Bahasa Indonesia default** + i18n ready (English)
- **True portable**: SQLite, settings, log disimpan di `data/` sebelah `.exe`. Fallback ke `%APPDATA%\PulseOps` saat folder tidak writable

### Fase 2 (baru)
- **Gaming Mode** — switch power plan ke High Performance + lower priority untuk OneDrive, Dropbox, Slack, Discord, Spotify, dst. Reversible saat dimatikan
- **RAM Optimizer** — `EmptyWorkingSet` via PowerShell P/Invoke, trim halaman tidak terpakai dari semua proses, lapor estimasi byte yang dibebaskan
- **Disk Health** — SMART status & temperature via bundled `smartctl.exe` (perlu disalin ke `resources/bin/`). Deteksi PASSED/FAILED, reallocated/pending/uncorrectable sectors, suhu, power-on hours
- **Notification alerts** — peringatan sustained-condition (5 ticks berturut-turut) untuk CPU >90%, RAM >90%, Disk >92%, GPU temp >85°C, dengan cooldown per-rule
- **Auto cleanup scheduler** — bisa dijadwalkan tiap 6/12/24 jam. Hanya kategori safe (no admin) yang masuk default supaya tidak munculkan UAC tiba-tiba

## Arsitektur

```
electron/                 # Main + Worker (Node.js, TypeScript)
  main.ts                 # BrowserWindow, tray, lifecycle, scheduler
  preload.ts              # contextBridge untuk renderer utama
  widget-preload.ts       # contextBridge untuk floating widget
  ipc/                    # Handler IPC (monitor, cleaner, system, optimization, ...)
  workers/
    monitor.worker.ts     # Utility process polling 1s/2s
    collectors/           # CPU, memory, GPU, disk, network, processes
    ring-buffer.ts
  services/
    cleaner/              # scanners + executor + whitelist
    startup.ts
    gaming.ts             # Gaming Mode + RAM optimizer
    disk-health.ts        # smartctl wrapper (SMART JSON parser)
    notifications.ts      # threshold alerts
    scheduler.ts          # auto-cleanup interval scheduler
    db.ts                 # better-sqlite3 + migrations
    paths.ts              # true-portable path resolver + fallback
    logger.ts             # pino rotating file
    elevation.ts          # sudo-prompt UAC wrapper
    tray.ts
    widget.ts
src/                      # Renderer (React + Vite + Tailwind)
  routes/                 # Dashboard, Processes, Cleaner, Optimize, Disk, Startup, Settings
  components/
  hooks/
  store/                  # Zustand: monitor, settings
  i18n/locales/{id,en}.json
  styles/globals.css
resources/
  bin/                    # nvidia-smi.exe, smartctl.exe (NOT committed; provide locally)
  icons/                  # tray + app icons
electron-builder yaml-equivalent dalam package.json -> "build"
electron.vite.config.ts   # multi-entry: main, preload, widget-preload, monitor.worker, renderer, widget
```

Tiga proses runtime:

1. **Main** — window/tray/IPC/lifecycle, scheduler, notifications
2. **Utility Worker (monitor)** — polling realtime sehingga UI tidak nge-lag saat spawn `nvidia-smi`
3. **Renderer** — React UI

## Memulai (development)

> **Catatan:** PulseOps dibangun untuk **Windows 10/11 x64**. Beberapa fitur (registry, recycle bin, smartctl, EmptyWorkingSet) hanya bermakna di Windows.

```bash
npm install
npm run dev          # electron-vite dev (HMR renderer + main)
```

`npm install` akan otomatis menjalankan `electron-builder install-app-deps` untuk rebuild native module (`better-sqlite3`) sesuai versi Electron.

## Build production

```bash
npm run build        # TypeScript compile + bundle ke out/
npm run package      # build .exe portable ke release/
```

Output: `release/PulseOps-1.0.0-portable.exe` (~120-180 MB tergantung dependency native).

## Native binaries bundled

Sebelum build production, salin binary berikut ke `resources/bin/`:

- `nvidia-smi.exe` — dari `C:\Program Files\NVIDIA Corporation\NVSMI\nvidia-smi.exe`
- `smartctl.exe` — dari https://www.smartmontools.org/ (untuk fitur Disk Health)

Aplikasi tetap jalan tanpa binary ini, tapi:
- Tanpa `nvidia-smi`: GPU NVIDIA pakai `systeminformation` fallback (data terbatas)
- Tanpa `smartctl`: halaman Disk Health menampilkan banner "smartctl belum tersedia"

## Hak admin / UAC

PulseOps dijalankan sebagai user biasa (`asInvoker`). UAC akan diminta hanya saat user men-trigger fitur yang butuh admin (Windows Temp clean, DNS flush, Prefetch clean, Gaming Mode untuk system processes, RAM Optimizer untuk system processes). Approach ini menghindari UAC popup setiap startup.

## Aturan keamanan cleaner

- **Hard whitelist** baked-in di kode (`electron/services/cleaner/whitelist.ts`)
- Setiap item yang akan dihapus dicek 2x: oleh scanner (memilih path target) dan oleh executor (defense in depth)
- Default mode `recycle` (`shell.trashItem`) — reversible
- Mode `permanent` hanya untuk Recycle Bin sendiri atau saat user explicitly memilih
- Audit log tersimpan di SQLite (`cleanup_history`, max 200 entry)

## Path data

- Default: `<dir-of-exe>/data/pulseops.db` — true portable
- Fallback: `%APPDATA%\PulseOps\pulseops.db` — bila folder .exe write-protected (Program Files, CD-ROM, dll)

## Roadmap

- **Fase 3 (2.0.0):** AI optimization recommendation (rule-based engine), Benchmark mode, Export PDF report, Plugin system (sandbox JS), Docker/VPS monitoring via socket.io, command palette (Ctrl+K), multi-GPU full UI

## Lisensi

MIT — gunakan, fork, modifikasi.

## Disclaimer

Aplikasi ini melakukan operasi yang dapat memengaruhi konfigurasi sistem (delete file, registry edit, kill process, DNS flush, power plan switch, EmptyWorkingSet). Walaupun ada whitelist & confirmation dialog, gunakan dengan pertimbangan dan backup penting sebelum operasi besar. Tidak ada garansi.
