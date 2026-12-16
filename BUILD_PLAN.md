# Invisible Notepad — Build Plan

## Overview

**Invisible Notepad** is a Windows desktop note app for creators who record or share their full screen. The app stays visible on the user's monitor but is excluded from screen capture/screen sharing, so notes do not appear in OBS or full-screen meeting shares.

- **App name:** Invisible Notepad
- **Platform:** Windows (primary target)
- **Stack:** Electron
- **Doc location:** `C:\Users\Onwusa\Documents\app_build_by_me\entirelyMe\InvisibleNotepad`

## Problem

When recording or presenting with full-screen capture, on-screen notes are captured too. Switching to window-only capture is not always practical, and deleting/hiding notes after recording is slow and error-prone.

## Core Solution

Use Windows display affinity to exclude the app window from capture.

- **Electron API:** `win.setContentProtection(true)` (maps to Windows capture-exclusion behavior)
- **Windows API equivalent:** `SetWindowDisplayAffinity(hwnd, WDA_EXCLUDEFROMCAPTURE)`
- **Result:** The note window remains visible to the user but is not shown in supported screen-capture/screen-share pipelines.

> Note: This hides the window from capture, not from the physical screen. It cannot hide notes from a camera pointed at the monitor.

---

## MVP Feature Spec

### 1. Capture-Invisible Window

- Capture protection enabled by default on app launch.
- Setting/toggle to turn protection on/off (for troubleshooting).
- Status indicator in UI (e.g., "Capture Protected: On").

### 2. Rich Text Notes

Rich formatting required (not plain text only):

- Bold, italic, underline, strikethrough
- Headings (H1/H2/H3)
- Bulleted list
- Numbered list
- Checklist / todo items
- Blockquote
- Code block (optional but useful)
- Text color / highlight (nice-to-have in MVP, include if low effort)
- Clear formatting action
- Keyboard shortcuts (Ctrl+B/I/U, Ctrl+Shift+7/8 for lists, etc.)

### 3. Creator-Friendly Window Behavior

- Always-on-top toggle (default: on)
- Compact, uncluttered layout
- Resizable window with sensible minimum size
- Opacity slider (optional, for less visual distraction)
- Quick show/hide hotkey (global)

### 4. Note Persistence

- Autosave locally (debounced, e.g. every 1–2 seconds after edits)
- Manual save action (Ctrl+S)
- Load last note on startup
- Store note content as rich-text JSON/HTML (based on editor choice)
- Optional: multiple notes/sessions (phase 2)

### 5. Basic App Controls

- New note
- Open notes folder / reveal data file
- Copy all / export as plain text (optional)
- Tray icon with Show/Hide, Always on Top, Quit

---

## Recommended Tech Stack

### Runtime / Packaging

- **Electron** (latest stable)
- **electron-builder** for Windows installer/portable build (`.exe`)

### Frontend (Renderer)

- **HTML/CSS/JavaScript** (or TypeScript if preferred)
- **Rich editor:** **Quill** (recommended for MVP speed)
  - Why Quill: easy setup, built-in toolbar, supports headings/lists/checklists/formatting, stores Delta JSON.
  - Alternative: TipTap (more extensible, more setup).

### Main Process

- Electron main process for:
  - window creation
  - `setContentProtection(true)`
  - always-on-top
  - global shortcuts
  - tray menu
  - file save/load via IPC

### Storage

- Local file in Electron `app.getPath('userData')`
  - `notes/default.json` (Quill Delta) or `notes/default.html`
  - `settings.json` (window prefs, protection toggle, always-on-top, opacity)

---

## Project Structure

```text
InvisibleNotepad/
  package.json
  electron-builder.yml (or build config in package.json)
  README.md
  BUILD_PLAN.md
  src/
    main/
      main.js            # app lifecycle, window, tray, shortcuts, IPC handlers
      preload.js         # safe IPC bridge (contextBridge)
      store.js           # read/write note + settings files
    renderer/
      index.html         # app shell
      styles.css         # UI styles
      renderer.js        # editor setup, autosave, UI state
      editor.js          # Quill config/toolbar (optional split)
  assets/
    icon.ico
    tray.png
```

Security defaults:

- `contextIsolation: true`
- `nodeIntegration: false`
- Use `preload.js` + explicit IPC channels only

---

## Implementation Milestones

### Milestone 1 — Project Bootstrap

- Initialize Electron app skeleton.
- Create main/renderer/preload structure.
- Add dev script (`npm run dev`) and build script.
- Confirm window launches on Windows.

**Acceptance:** App opens a blank desktop window.

### Milestone 2 — Capture Protection & Window Controls

- Enable `setContentProtection(true)` on the main window.
- Add Always-on-top toggle.
- Add global show/hide shortcut (e.g., `Ctrl+Shift+N`).
- Add tray menu (Show/Hide, Always on Top, Protect from Capture, Quit).
- Persist window/settings state.

**Acceptance:** Window is hidden from supported screen capture while still visible locally; hotkey/tray controls work.

### Milestone 3 — Rich Text Editor

- Integrate Quill editor.
- Configure toolbar for rich formatting:
  - headings, bold/italic/underline/strike
  - ordered/bulleted lists, checklist
  - blockquote, code block
  - clean formatting
- Add clean, minimal styling suited for on-camera workflow (readable, compact).

**Acceptance:** User can write and format notes with bullets/checklists/headings.

### Milestone 4 — Autosave & Persistence

- Implement IPC handlers for load/save note and settings.
- Autosave on editor changes (debounced).
- Load last saved note on startup.
- Handle save errors gracefully (status message, no data loss).

**Acceptance:** Notes survive app restart; no manual save required.

### Milestone 5 — Polish & Packaging

- Add app icon, tray icon, app name/metadata.
- Add "Capture Protected" status and small settings panel.
- Build Windows distributable with electron-builder.
- Smoke test installed/portable app.

**Acceptance:** `Invisible Notepad` runs as a packaged Windows app with the MVP features.

---

## Key Implementation Details

### Main Process (`src/main/main.js`)

- Create `BrowserWindow` with sensible defaults:
  - width ~420, height ~600, min width/height
  - `alwaysOnTop: true` (default)
  - `title: "Invisible Notepad"`
- After window creation:
  - `mainWindow.setContentProtection(true)`
  - `mainWindow.setAlwaysOnTop(true, 'screen-saver')` (or default level)
- Register global shortcut:
  - `globalShortcut.register('CommandOrControl+Shift+N', toggleWindow)`
- Create tray menu actions.
- Wire IPC:
  - `note:load`, `note:save`
  - `settings:get`, `settings:set`
  - `window:setAlwaysOnTop`, `window:setProtection`

### Preload (`src/main/preload.js`)

Expose a minimal API via `contextBridge`:

```js
window.api = {
  loadNote: () => ipcRenderer.invoke('note:load'),
  saveNote: (payload) => ipcRenderer.invoke('note:save', payload),
  getSettings: () => ipcRenderer.invoke('settings:get'),
  setSettings: (patch) => ipcRenderer.invoke('settings:set', patch),
  setAlwaysOnTop: (value) => ipcRenderer.invoke('window:setAlwaysOnTop', value),
  setProtection: (value) => ipcRenderer.invoke('window:setProtection', value),
};
```

### Renderer (`src/renderer/renderer.js`)

- Initialize Quill with rich toolbar.
- On load: fetch settings + note, hydrate editor.
- On `text-change`: debounce save (e.g. 1000 ms).
- Show small save status (`Saving...` / `Saved`).
- UI controls for Always on Top and Capture Protection.

### Data Format

`notes/default.json` example:

```json
{
  "version": 1,
  "updatedAt": "2026-12-13T00:00:00.000Z",
  "content": { "ops": [{ "insert": "My talking points\n" }] }
}
```

`settings.json` example:

```json
{
  "alwaysOnTop": true,
  "contentProtection": true,
  "opacity": 1,
  "globalHotkey": "CommandOrControl+Shift+N"
}
```

---

## Testing Checklist (Manual)

### Capture / Privacy

- [ ] OBS Studio (Display Capture): Invisible Notepad window does **not** appear.
- [ ] OBS Studio (Window Capture of another app): note does not appear.
- [ ] Windows screen share in a meeting app (Zoom/Teams/Meet via browser as available): note does not appear.
- [ ] Screenshot tool behavior verified (expected to be excluded on supported Windows builds).
- [ ] Confirm note is still fully visible on the local monitor.

### Functionality

- [ ] Rich formatting works (bold/italic/headings/bullets/numbered/checklist).
- [ ] Autosave persists content after app restart.
- [ ] Always-on-top toggle works.
- [ ] Global hotkey shows/hides window.
- [ ] Tray controls work.
- [ ] Protection toggle works (off = capturable, on = hidden from capture).

### Environment

- [ ] Test on Windows 10 2004+ / Windows 11.
- [ ] Confirm app version/build info recorded for test results.

---

## Risks & Caveats

- **Windows build dependency:** Capture exclusion depends on Windows version/support (`WDA_EXCLUDEFROMCAPTURE` on Win10 2004+).
- **Capture pipeline differences:** Most modern capture/share tools respect it, but behavior should be validated in the exact OBS/meeting setup used.
- **Not a security boundary:** This prevents capture visibility; it does not encrypt notes or protect against malware/screen cameras.
- **Global hotkey conflicts:** The chosen shortcut may conflict with another app; make it configurable later.

---

## Phase 2 Enhancements (After MVP)

- Multiple notes / tabs
- Markdown import/export
- Search within note
- Custom themes (dark/light)
- Configurable global hotkeys
- Adjustable transparency and font size
- Optional cloud sync (only if needed; local-first by default)
- Auto-start with Windows (optional)

## Definition of Done (MVP)

- Packaged Windows Electron app named **Invisible Notepad**.
- Rich-text notes with bullets/checklists/headings.
- Always-on-top and quick show/hide workflow.
- Autosave/load works reliably.
- `setContentProtection` enabled by default and verified in OBS full-screen capture.
