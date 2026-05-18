# Icons

Place these icon assets here before running `npm run package`:

- `app.ico` — main application icon (256x256 multi-size .ico)
- `tray-low.ico` (or `.png`) — tray icon for CPU load < 50%
- `tray-mid.ico` (or `.png`) — tray icon for CPU load 50-80%
- `tray-high.ico` (or `.png`) — tray icon for CPU load > 80%

The tray icon switches automatically based on CPU usage. If `.ico` files are missing the loader falls back to `.png` and finally to an empty icon (still shows menu).
