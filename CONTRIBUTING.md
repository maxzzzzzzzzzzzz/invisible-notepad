# Contributing to Invisible Notepad

Thanks for your interest in contributing to Invisible Notepad! This is an Electron desktop app for Windows that keeps notes visible on your monitor while hiding them from screen capture/screen sharing.

## Getting Started

1. Fork the repository and clone it locally.
2. Install dependencies:

   ```powershell
   npm install
   ```

3. Run the app in development mode:

   ```powershell
   npm run dev
   ```

4. Build the Windows installer:

   ```powershell
   npm run build
   ```

## Project Structure

```
InvisibleNotepad/
  package.json
  README.md
  DOCUMENTATION.md
  BUILD_PLAN.md
  TESTS.md
  CONTRIBUTING.md
  CODE_OF_CONDUCT.md
  SECURITY.md
  CHANGELOG.md
  LICENSE
  .gitignore
  .eslintrc.json
  .prettierrc
  assets/
    icon.png
    logo.png
  screenshots/
    screenshot-1.png
    screenshot-2.png
  src/
    main/
      main.js        # app lifecycle, window, tray, shortcuts, IPC handlers
      preload.js     # secure IPC bridge (contextBridge)
      store.js       # settings + notes/tabs persistence
    renderer/
      index.html     # UI shell
      styles.css     # UI styles
      renderer.js    # editor/tabs/autosave/settings logic
      vendor/
        quill/
          quill.js           # vendored Quill editor
          quill.snow.css     # vendored Quill snow theme
          quill.core.css
          quill.core.js
  tests/
    store.test.js    # unit tests for persistence layer
```

## How to Contribute

### Reporting Bugs

Open an issue at https://github.com/maxzzzzzzzzzzzz/invisible-notepad/issues and include:

- Windows version (10 2004+ or 11)
- Electron / app version
- Steps to reproduce
- Expected vs. actual behavior
- Screenshots (if relevant)

### Suggesting Features

Open an issue describing the feature and why it would be useful for screen-recording / screen-sharing workflows.

### Pull Requests

1. Create a new branch from `main`:

   ```powershell
   git checkout -b feature/your-feature-name
   ```

2. Make your changes.
3. Run linting:

   ```powershell
   npm run lint
   ```

4. Format your code:

   ```powershell
   npx prettier --write src/
   ```

5. Run tests:

   ```powershell
   npm test
   ```

6. Commit with a clear message:

   ```powershell
   git commit -m "feat: describe your change"
   ```

7. Push and open a pull request.

## Code Style

- 2-space indentation
- Single quotes
- Semicolons required
- Prettier for formatting
- ESLint for linting

## License

By contributing, you agree that your contributions will be licensed under the MIT License.
