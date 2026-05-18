# Bin folder for native binaries

Place these binaries here before running `npm run package`:

- `nvidia-smi.exe` — copy from `C:\Program Files\NVIDIA Corporation\NVSMI\nvidia-smi.exe`
- `smartctl.exe` (Phase 3 only) — from https://www.smartmontools.org/

These files are intentionally not committed (large, NVIDIA license). The app gracefully falls back to `systeminformation` and PATH-based lookups when bundled binaries are absent.
