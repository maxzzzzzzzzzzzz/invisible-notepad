# Invisible Notepad — Manual Test Results

## Environment

- App: Invisible Notepad (Electron)
- OS: Windows (user-tested)
- Date: 2026-12-13 (initial manual tests)

## Capture / Privacy Tests

| Test                         | Result | Notes                                                           |
| ---------------------------- | ------ | --------------------------------------------------------------- |
| OBS Studio — Display Capture | PASS   | User confirmed: app is hidden from full-screen/display capture. |
| OBS Studio — Window Capture  | PASS   | User confirmed.                                                 |
| Windows Snipping Tool        | PASS   | User confirmed.                                                 |
| Windows screen recording     | PASS   | User confirmed.                                                 |
| Google Meet screen share     | PASS   | User confirmed.                                                 |
| Zoom screen share            | PASS   | User confirmed.                                                 |

## Functional Tests (quick checklist)

| Test                                                 | Result      | Notes            |
| ---------------------------------------------------- | ----------- | ---------------- |
| App launches                                         | PASS        |                  |
| Rich text formatting (headings/lists/checklist/etc.) | PASS        |                  |
| Always on top toggle                                 | PASS        |                  |
| Capture protection toggle                            | PASS        |                  |
| Opacity setting                                      | PASS        |                  |
| Global hotkey show/hide (`Ctrl+Shift+N`)             | PASS        |                  |
| Tabs (create/switch/rename/delete)                   | PASS        |                  |
| Autosave / restore on restart                        | PASS        |                  |
| Tray controls                                        | PASS        |                  |
| Tabs duplicate/reorder/undo close                    | IMPLEMENTED | Needs user test. |
| Export (TXT/MD/JSON) / Export All JSON               | IMPLEMENTED | Needs user test. |
| Import (JSON/TXT/MD)                                 | IMPLEMENTED | Needs user test. |
| Backup create/restore/open folder                    | IMPLEMENTED | Needs user test. |
| Font size / show-hide toolbar / compact-focus mode   | IMPLEMENTED | Needs user test. |
| Mini window / normal size                            | IMPLEMENTED | Needs user test. |
| Start with Windows setting                           | IMPLEMENTED | Needs user test. |
| Frameless mode (restart required)                    | IMPLEMENTED | Needs user test. |

## Notes

- "PASS" means the expected behavior was observed in the user's test.
- Capture-hiding should be re-tested after major OS/OBS/app updates.
