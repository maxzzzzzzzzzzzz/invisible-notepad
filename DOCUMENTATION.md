# Invisible Notepad — Documentation

## What it is

**Invisible Notepad** is a Windows desktop note app built with Electron for creators who record or share their full screen. It lets you keep talking points visible on your monitor while hiding the note window from supported screen capture/screen sharing.

This is useful when you need full-screen recording (OBS display capture, live demos, tutorials) but still want private notes/reminders on-screen.

---

## Key features

- **Capture-hidden window (default):** Uses Electron `win.setContentProtection(true)` so the window is excluded from supported screen capture/screen sharing on Windows.
- **Rich text editor:** Headings, bold, italic, underline, strikethrough, font size, text color, background highlight, bullet list, numbered list, checklist, blockquote, code block, links, clear formatting.
- **Unlimited tabs:** Create, switch, rename, duplicate, reorder (drag/drop), close, and undo-close tabs.
- **Autosave:** Notes autosave automatically per tab and are restored on restart.
- **Export / Import:** Export current note as TXT/Markdown/JSON; export all notes as JSON; import JSON/TXT/MD.
- **Backups:** Create timestamped local backups, restore backups, open backups folder.
- **Always on top:** Keep notes above other windows while recording.
- **Global show/hide hotkey:** Quickly show/hide the app (default: `Ctrl+Shift+N`, configurable).
- **Focus/compact mode:** Smaller UI, hide toolbar, font-size control, mini window size.
- **Window options:** Opacity, always-on-top, capture protection, frameless mode (restart required), start with Windows.
- **Tray controls:** Quick access from the system tray.
- **Recording-friendly cursor:** Mouse cursor stays as the normal arrow (no typing-cursor change).

---

## Requirements

- **OS:** Windows 10 version 2004 (build 19041) or newer, or Windows 11 (recommended for capture exclusion support)
- **Node.js:** 18+ recommended (for development/build)
- **npm:** included with Node.js

> Capture exclusion depends on Windows support for `WDA_EXCLUDEFROMCAPTURE`. Test on your exact setup before relying on it.

---

## Install & run (development)

```powershell
cd C:\Users\Onwusa\Documents\app_build_by_me\entirelyMe\InvisibleNotepad
npm install
npm run dev
```

## Build (Windows)

```powershell
npm run build
```

Build output is created in `dist/` (NSIS installer + portable target configured).

---

## How to use

### Writing notes

- Type directly in the editor.
- Use the toolbar for formatting.
- Use `Ctrl+S` to force-save (autosave also runs automatically).

### Tabs

- **New tab:** `+`
- **Switch tab:** click tab
- **Rename tab:** double-click tab name
- **Duplicate tab:** `⎘` button
- **Close tab:** `×` on tab (confirmation shown)
- **Undo close tab:** `↶` button
- **Reorder tabs:** drag and drop tabs

### Settings (gear icon)

**Window**

- Always on top
- Hide from capture
- Start with Windows
- Opacity
- Mini window / Normal size

**Appearance**

- Show toolbar
- Compact mode (also available via top-right focus icon)
- Frameless window (applies after restart)
- Font size

**Hotkey**

- Set custom show/hide accelerator (example: `CommandOrControl+Shift+N`)

**Notes & Backup**

- Export current note: TXT / MD / JSON
- Export all notes: JSON
- Import: JSON/TXT/MD
- Backup now
- Restore selected backup
- Open backups folder

**About**

- Shows app version and runtime info

### Show/hide window

- **Hotkey:** `Ctrl+Shift+N` (default)
- **Tray icon:** click to show/hide
- **Close (X):** hides to tray (app keeps running)

Quit fully from tray menu: **Quit**.

---

## Data storage (local)

Stored in Electron user data:

- `%APPDATA%\Invisible Notepad\notes\notes.json` — all tabs/notes
- `%APPDATA%\Invisible Notepad\settings.json` — settings
- `%APPDATA%\Invisible Notepad\backups\...` — timestamped backups

### Migration

Legacy `notes/default.json` (single-note format) is migrated automatically into `notes.json` on first load.

---

## Capture-hiding details & caveats

- Uses `BrowserWindow.setContentProtection(true)` (Windows capture exclusion behavior).
- The note remains visible on your monitor but should be hidden from supported capture/share outputs.
- **Not camera-proof:** a physical camera can still see your screen.
- **Windows dependent:** best on Windows 10 2004+ / Windows 11.
- **Test your real workflow:** OBS and meeting apps (Google Meet/Zoom) should be tested before live use.
- Turning off “Hide from capture” makes the window capturable.

---

## Troubleshooting

- **Hidden in OBS preview but visible on monitor:** expected.
- **Hotkey conflict:** change hotkey in Settings.
- **Need emergency hide:** use hotkey or tray hide.
- **Import failed:** ensure JSON is a supported export/backup format.
- **Frameless mode stuck/unwanted:** disable frameless in settings and restart app.

---

## Project structure

```text
InvisibleNotepad/
  package.json
  README.md
  DOCUMENTATION.md
  BUILD_PLAN.md
  TESTS.md
  assets/
    icon.png
  src/
    main/
      main.js        # window/tray/hotkey/IPC/export-import/backup
      preload.js     # secure IPC bridge
      store.js       # settings + notes/tabs persistence
    renderer/
      index.html     # UI
      styles.css     # styles
      renderer.js    # editor/tabs/autosave/settings logic
```

## Privacy & safety note

This app is for capture privacy during recording/screen sharing. It is not a security tool (no encryption, no protection from malware/remote-admin tools/physical cameras). Test before important sessions.
