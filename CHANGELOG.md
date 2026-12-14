# Changelog

All notable changes to Invisible Notepad will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [0.1.0] — 2026-12-14

### Added

- Initial public release
- Capture-hidden window via Electron `setContentProtection(true)`
- Rich-text editor (Quill): headings, bold/italic/underline/strike, lists, checklists, blockquote, code block, color/highlight, links
- Unlimited tabs: create, switch, rename, duplicate, reorder (drag/drop), close, undo close
- Autosave per tab with local persistence
- Export current note: TXT / Markdown / JSON; export all notes as JSON
- Import JSON / TXT / MD
- Timestamped local backups: create, restore, open folder
- Always-on-top toggle
- Global show/hide hotkey (default: `Ctrl+Shift+N`, configurable)
- Opacity slider (0.3–1.0)
- Font size control (12–24px)
- Show/hide toolbar
- Compact / focus mode
- Mini window size
- Frameless mode (restart required)
- Start with Windows option
- Tray menu: show/hide, always on top, protect from capture, open notes/backups folder, quit
- Recording-friendly cursor (always arrow)
- Save status indicator with save timestamps
- `Ctrl+S` force save

### Changed

- Vendored Quill dist files into `src/renderer/vendor/quill/` so the editor works in packaged builds
- Added author, repository, engines, and CI fields to `package.json`
- Added ESLint, Prettier, and GitHub Actions CI workflow
- Added `CONTRIBUTING.md`, `CODE_OF_CONDUCT.md`, `SECURITY.md`, `CHANGELOG.md`

### Fixed

- Quill loaded from `node_modules` (not present in production builds) → now loaded from vendored `vendor/quill/`
