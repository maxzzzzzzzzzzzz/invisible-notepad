# Security Policy

## Supported Versions

| Version | Supported          |
| ------- | ------------------ |
| 0.1.0   | :white_check_mark: |

## Reporting a Vulnerability

Invisible Notepad is a local-first desktop app for capture privacy during screen recording. It does **not** encrypt notes, does not connect to the internet, and does not provide a security boundary against malware, remote-admin tools, or physical cameras.

If you discover a security issue, please report it by opening an issue at https://github.com/maxzzzzzzzzzzzz/invisible-notepad/issues or contacting the maintainer directly.

Please include:

- A description of the vulnerability
- Steps to reproduce it
- Windows version and app version
- Any potential impact

## Responsible Disclosure

Please give us reasonable time to investigate and address the issue before public disclosure.

## Important Safety Notes

- Notes are stored locally in plain text at `%APPDATA%\Invisible Notepad\`.
- Capture hiding (`setContentProtection`) is not a security boundary — a physical camera can still see your screen.
- Test capture hiding with your exact OBS / meeting-app setup before relying on it for live sessions.
