# Invisible Notepad

![Build](https://github.com/maxzzzzzzzzzzzz/invisible-notepad/actions/workflows/ci.yml/badge.svg)
![License](https://img.shields.io/github/license/maxzzzzzzzzzzzz/invisible-notepad)
![Version](https://img.shields.io/github/v/tag/maxzzzzzzzzzzzz/invisible-notepad)

A Windows Electron notepad for creators who record/share their full screen. The app stays visible on your monitor but is hidden from supported screen capture/screen sharing (Windows capture exclusion).

## Features

- Rich-text notes (headings, formatting, lists, checklists, blockquote, code block, color/highlight)
- Unlimited tabs (create/switch/rename/duplicate/reorder/close/undo close)
- Autosave per tab + local backups/restore
- Export/import (TXT, Markdown, JSON; export all notes as JSON)
- Capture protection enabled by default (`setContentProtection(true)`)
- Always-on-top, opacity, font size, show/hide toolbar, compact/focus mode, mini window
- Configurable global hotkey (default `Ctrl+Shift+N`)
- Tray controls + Start with Windows option
- Recording-friendly cursor (stays as arrow)

## Screenshots

![Screenshot 1](./screenshots/screenshot-1.png)
![Screenshot 2](./screenshots/screenshot-2.png)

## Setup / Run

```powershell
npm install
npm run dev
```

## Build

```powershell
npm run build
```

## Docs

- Full docs: [`DOCUMENTATION.md`](./DOCUMENTATION.md)
- Build plan: [`BUILD_PLAN.md`](./BUILD_PLAN.md)
- Manual test log: [`TESTS.md`](./TESTS.md)

## Important note

Test with your exact setup (OBS / Google Meet / Zoom) before relying on it. This hides the window from supported capture pipelines, not from a physical camera.
