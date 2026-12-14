const {
  app,
  BrowserWindow,
  ipcMain,
  globalShortcut,
  Tray,
  Menu,
  nativeImage,
  shell,
  dialog,
} = require('electron');
const path = require('path');
const fs = require('fs');
const store = require('./store');

let mainWindow = null;
let tray = null;
let currentSettings = { ...store.DEFAULT_SETTINGS };

function getUserDataDir() {
  return app.getPath('userData');
}

function broadcastSettings() {
  if (mainWindow && !mainWindow.isDestroyed()) {
    mainWindow.webContents.send('settings:changed', currentSettings);
  }
}

function applyAlwaysOnTop(value) {
  currentSettings = store.saveSettings(getUserDataDir(), { alwaysOnTop: !!value });
  if (mainWindow && !mainWindow.isDestroyed()) {
    mainWindow.setAlwaysOnTop(!!currentSettings.alwaysOnTop, 'screen-saver');
    mainWindow.setVisibleOnAllWorkspaces(!!currentSettings.alwaysOnTop, {
      visibleOnFullScreen: true,
    });
  }
  broadcastSettings();
  updateTrayMenu();
}

function applyContentProtection(value) {
  currentSettings = store.saveSettings(getUserDataDir(), { contentProtection: !!value });
  if (mainWindow && !mainWindow.isDestroyed()) {
    // Core feature: exclude this window from screen capture / screen sharing.
    mainWindow.setContentProtection(!!currentSettings.contentProtection);
  }
  broadcastSettings();
  updateTrayMenu();
}

function applyOpacity(value) {
  const opacity = Math.min(1, Math.max(0.3, Number(value) || 1));
  currentSettings = store.saveSettings(getUserDataDir(), { opacity });
  if (mainWindow && !mainWindow.isDestroyed()) {
    mainWindow.setOpacity(opacity);
  }
  broadcastSettings();
}

function toggleWindowVisibility() {
  if (!mainWindow || mainWindow.isDestroyed()) {
    return;
  }
  if (mainWindow.isVisible()) {
    mainWindow.hide();
  } else {
    mainWindow.show();
    mainWindow.focus();
  }
  updateTrayMenu();
}

function registerGlobalHotkey() {
  globalShortcut.unregisterAll();
  const accel = (currentSettings.globalHotkey || 'CommandOrControl+Shift+N').trim();
  if (!accel) {
    return;
  }
  try {
    const ok = globalShortcut.register(accel, toggleWindowVisibility);
    if (!ok) {
      console.warn(`Failed to register global hotkey: ${accel}`);
    }
  } catch (err) {
    console.error('Global hotkey registration error:', err);
  }
}

function createTrayIcon() {
  // Small 16x16 PNG (dark square with green dot) generated for the tray icon.
  const pngBase64 =
    'iVBORw0KGgoAAAANSUhEUgAAABAAAAAQCAYAAAAf8/9hAAAAAXNSR0IArs4c6QAAAARnQU1BAACxjwv8YQUAAAAJcEhZcwAADsMAAA7DAcdvqGQAAAAxSURBVDhPY2AYNEBe0/w/KRhd/3A0QOloHAamnwHoGkk2AJch9DWAEEbXPwgMGDAAAAiu6v2oYqiaAAAAAElFTkSuQmCC';
  return nativeImage.createFromDataURL('data:image/png;base64,' + pngBase64);
}

function updateTrayMenu() {
  if (!tray) {
    return;
  }
  const visible = mainWindow && !mainWindow.isDestroyed() ? mainWindow.isVisible() : false;
  const contextMenu = Menu.buildFromTemplate([
    {
      label: visible ? 'Hide Invisible Notepad' : 'Show Invisible Notepad',
      click: toggleWindowVisibility,
    },
    { type: 'separator' },
    {
      label: 'Always on Top',
      type: 'checkbox',
      checked: !!currentSettings.alwaysOnTop,
      click: (item) => applyAlwaysOnTop(item.checked),
    },
    {
      label: 'Protect from Capture',
      type: 'checkbox',
      checked: !!currentSettings.contentProtection,
      click: (item) => applyContentProtection(item.checked),
    },
    { type: 'separator' },
    {
      label: 'Open Notes Folder',
      click: () => {
        const notesDir = path.join(getUserDataDir(), 'notes');
        fs.mkdirSync(notesDir, { recursive: true });
        shell.openPath(notesDir);
      },
    },
    {
      label: 'Open Backups Folder',
      click: () => {
        const backupsDir = path.join(getUserDataDir(), 'backups');
        fs.mkdirSync(backupsDir, { recursive: true });
        shell.openPath(backupsDir);
      },
    },
    { type: 'separator' },
    {
      label: 'Quit',
      click: () => app.quit(),
    },
  ]);
  tray.setContextMenu(contextMenu);
  tray.setToolTip('Invisible Notepad');
}

function createTray() {
  if (tray) {
    return;
  }
  const icon = createTrayIcon();
  tray = new Tray(icon);
  tray.on('click', toggleWindowVisibility);
  updateTrayMenu();
}

function createWindow() {
  currentSettings = store.loadSettings(getUserDataDir());

  mainWindow = new BrowserWindow({
    width: 460,
    height: 640,
    minWidth: 320,
    minHeight: 320,
    title: 'Invisible Notepad',
    icon: path.join(__dirname, '..', '..', 'assets', 'icon.png'),
    alwaysOnTop: !!currentSettings.alwaysOnTop,
    frame: !currentSettings.frameless,
    autoHideMenuBar: true,
    backgroundColor: '#111827',
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false,
    },
  });

  // Core privacy feature: hide window content from screen capture/screen sharing.
  mainWindow.setContentProtection(!!currentSettings.contentProtection);
  mainWindow.setAlwaysOnTop(!!currentSettings.alwaysOnTop, 'screen-saver');
  mainWindow.setVisibleOnAllWorkspaces(!!currentSettings.alwaysOnTop, {
    visibleOnFullScreen: true,
  });
  mainWindow.setOpacity(Math.min(1, Math.max(0.3, Number(currentSettings.opacity) || 1)));

  mainWindow.loadFile(path.join(__dirname, '..', 'renderer', 'index.html'));

  mainWindow.on('close', (e) => {
    // Keep running in tray for quick access during recordings.
    if (!app.isQuiting) {
      e.preventDefault();
      mainWindow.hide();
      updateTrayMenu();
    }
  });

  mainWindow.on('show', updateTrayMenu);
  mainWindow.on('hide', updateTrayMenu);
}

function deltaToPlainText(delta) {
  const ops = delta && Array.isArray(delta.ops) ? delta.ops : [];
  let out = '';
  for (const op of ops) {
    if (typeof op.insert === 'string') {
      out += op.insert;
    } else if (op.insert && typeof op.insert === 'object') {
      out += ' ';
    }
  }
  return out.replace(/\n$/, '');
}

function deltaToMarkdown(delta) {
  // Basic Quill Delta -> Markdown converter (best-effort for common formatting).
  const ops = delta && Array.isArray(delta.ops) ? delta.ops : [];
  let out = '';
  let line = '';

  const flushLine = (attrs = {}) => {
    let prefix = '';
    let suffix = '';
    if (attrs.header === 1) {
      prefix = '# ';
    } else if (attrs.header === 2) {
      prefix = '## ';
    } else if (attrs.header === 3) {
      prefix = '### ';
    }
    if (attrs.blockquote) {
      prefix = '> ' + prefix;
    }
    if (attrs['code-block']) {
      out += '```\n' + line + '\n```\n';
      line = '';
      return;
    }
    if (attrs.list === 'bullet') {
      prefix = '- ';
    } else if (attrs.list === 'ordered') {
      prefix = '1. ';
    } else if (attrs.list === 'checked') {
      prefix = '- [x] ';
    } else if (attrs.list === 'unchecked') {
      prefix = '- [ ] ';
    }
    out += prefix + line + suffix + '\n';
    line = '';
  };

  for (const op of ops) {
    const insert = op.insert;
    const attrs = op.attributes || {};
    if (typeof insert === 'string') {
      const parts = insert.split('\n');
      for (let i = 0; i < parts.length; i++) {
        const part = parts[i];
        if (part.length > 0) {
          let s = part;
          if (attrs.code) {
            s = '`' + s + '`';
          }
          if (attrs.bold) {
            s = `**${s}**`;
          }
          if (attrs.italic) {
            s = `*${s}*`;
          }
          if (attrs.strike) {
            s = `~~${s}~~`;
          }
          if (attrs.underline) {
            s = `<u>${s}</u>`;
          }
          if (attrs.link) {
            s = `[${s}](${attrs.link})`;
          }
          line += s;
        }
        if (i < parts.length - 1) {
          // newline: line attributes come from this op's attributes
          flushLine(attrs);
        }
      }
    } else {
      // embed (image etc.) - ignore for now
      line += '[embed]';
    }
  }
  if (line.length > 0) {
    out += line + '\n';
  }
  return out.trimEnd() + '\n';
}

function safeFileName(name) {
  const controlChars = String.fromCharCode(0, 31);
  const illegalRe = new RegExp(`[<>:"|?*\\\\${controlChars}]`, 'g');
  return (name || 'note').replace(illegalRe, '_').slice(0, 60).trim() || 'note';
}

function getActiveTab() {
  const notes = store.loadNotes(getUserDataDir());
  return notes.tabs.find((t) => t.id === notes.activeTabId) || notes.tabs[0];
}

function registerIpc() {
  ipcMain.handle('notes:load', () => {
    return store.loadNotes(getUserDataDir());
  });

  ipcMain.handle('notes:saveTab', (_event, payload) => {
    const { tabId, content, title } = payload || {};
    return store.saveTab(getUserDataDir(), { tabId, content, title });
  });

  ipcMain.handle('notes:createTab', (_event, payload) => {
    const title = payload && payload.title;
    return store.createTab(getUserDataDir(), title);
  });

  ipcMain.handle('notes:duplicateTab', (_event, payload) => {
    const tabId = payload && payload.tabId;
    return store.duplicateTab(getUserDataDir(), tabId);
  });

  ipcMain.handle('notes:deleteTab', (_event, payload) => {
    const tabId = payload && payload.tabId;
    return store.deleteTab(getUserDataDir(), tabId);
  });

  ipcMain.handle('notes:restoreTab', (_event, payload) => {
    const { tab, index } = payload || {};
    return store.restoreTab(getUserDataDir(), tab, index);
  });

  ipcMain.handle('notes:reorderTabs', (_event, payload) => {
    const { fromId, toId } = payload || {};
    return store.reorderTabs(getUserDataDir(), fromId, toId);
  });

  ipcMain.handle('notes:renameTab', (_event, payload) => {
    const { tabId, title } = payload || {};
    return store.renameTab(getUserDataDir(), tabId, title);
  });

  ipcMain.handle('notes:setActive', (_event, payload) => {
    const tabId = payload && payload.tabId;
    return store.setActiveTab(getUserDataDir(), tabId);
  });

  // Legacy handlers (kept for safety)
  ipcMain.handle('note:load', () => {
    const notes = store.loadNotes(getUserDataDir());
    const active = notes.tabs.find((t) => t.id === notes.activeTabId) || notes.tabs[0];
    return { version: 1, updatedAt: active.updatedAt, content: active.content };
  });

  ipcMain.handle('note:save', (_event, content) => {
    const notes = store.loadNotes(getUserDataDir());
    const activeId = notes.activeTabId || (notes.tabs[0] && notes.tabs[0].id);
    const updated = store.saveTab(getUserDataDir(), { tabId: activeId, content });
    const active = updated.tabs.find((t) => t.id === updated.activeTabId) || updated.tabs[0];
    return { version: 1, updatedAt: active.updatedAt, content: active.content };
  });

  ipcMain.handle('settings:get', () => {
    currentSettings = store.loadSettings(getUserDataDir());
    return currentSettings;
  });

  ipcMain.handle('settings:set', (_event, patch) => {
    const prevHotkey = currentSettings.globalHotkey;
    const next = store.saveSettings(getUserDataDir(), patch || {});
    currentSettings = next;
    // Apply relevant runtime settings.
    if (mainWindow && !mainWindow.isDestroyed()) {
      mainWindow.setAlwaysOnTop(!!next.alwaysOnTop, 'screen-saver');
      mainWindow.setVisibleOnAllWorkspaces(!!next.alwaysOnTop, { visibleOnFullScreen: true });
      mainWindow.setContentProtection(!!next.contentProtection);
      mainWindow.setOpacity(Math.min(1, Math.max(0.3, Number(next.opacity) || 1)));
    }
    if (prevHotkey !== next.globalHotkey) {
      registerGlobalHotkey();
    }
    if (typeof patch?.openAtLogin === 'boolean') {
      try {
        app.setLoginItemSettings({ openAtLogin: !!patch.openAtLogin });
      } catch (e) {
        console.error(e);
      }
    }
    broadcastSettings();
    updateTrayMenu();
    return currentSettings;
  });

  ipcMain.handle('window:setAlwaysOnTop', (_event, value) => {
    applyAlwaysOnTop(value);
    return currentSettings;
  });

  ipcMain.handle('window:setContentProtection', (_event, value) => {
    applyContentProtection(value);
    return currentSettings;
  });

  ipcMain.handle('window:setOpacity', (_event, value) => {
    applyOpacity(value);
    return currentSettings;
  });

  ipcMain.handle('window:setMiniMode', (_event, enabled) => {
    if (!mainWindow || mainWindow.isDestroyed()) {
      return { ok: false };
    }
    if (enabled) {
      mainWindow.setSize(360, 420);
    } else {
      mainWindow.setSize(460, 640);
    }
    return { ok: true };
  });

  ipcMain.handle('window:hide', () => {
    if (mainWindow && !mainWindow.isDestroyed()) {
      mainWindow.hide();
    }
    return true;
  });

  ipcMain.handle('app:getInfo', () => {
    return {
      name: app.getName(),
      version: app.getVersion(),
      electron: process.versions.electron,
      chrome: process.versions.chrome,
      node: process.versions.node,
      platform: process.platform,
      userData: getUserDataDir(),
    };
  });

  ipcMain.handle('notes:exportActive', async (_event, payload) => {
    const format = (payload && payload.format) || 'txt';
    const tab = getActiveTab();
    if (!tab) {
      return { canceled: true };
    }
    const base = safeFileName(tab.title);
    const filtersByFormat = {
      json: [{ name: 'JSON', extensions: ['json'] }],
      txt: [{ name: 'Text', extensions: ['txt'] }],
      md: [{ name: 'Markdown', extensions: ['md'] }],
    };
    const ext = format === 'json' ? 'json' : format === 'md' ? 'md' : 'txt';
    const { canceled, filePath } = await dialog.showSaveDialog(mainWindow, {
      title: 'Export Note',
      defaultPath: `${base}.${ext}`,
      filters: filtersByFormat[format] || filtersByFormat.txt,
    });
    if (canceled || !filePath) {
      return { canceled: true };
    }

    let content = '';
    if (format === 'json') {
      content = JSON.stringify(
        { title: tab.title, content: tab.content, exportedAt: new Date().toISOString() },
        null,
        2
      );
    } else if (format === 'md') {
      content = `# ${tab.title}\n\n` + deltaToMarkdown(tab.content);
    } else {
      content = deltaToPlainText(tab.content) + '\n';
    }
    fs.writeFileSync(filePath, content, 'utf-8');
    return { canceled: false, filePath };
  });

  ipcMain.handle('notes:exportAllJson', async () => {
    const notes = store.loadNotes(getUserDataDir());
    const { canceled, filePath } = await dialog.showSaveDialog(mainWindow, {
      title: 'Export All Notes (JSON)',
      defaultPath: 'invisible-notepad-notes.json',
      filters: [{ name: 'JSON', extensions: ['json'] }],
    });
    if (canceled || !filePath) {
      return { canceled: true };
    }
    fs.writeFileSync(
      filePath,
      JSON.stringify({ exportedAt: new Date().toISOString(), notes }, null, 2),
      'utf-8'
    );
    return { canceled: false, filePath };
  });

  ipcMain.handle('notes:import', async () => {
    const { canceled, filePaths } = await dialog.showOpenDialog(mainWindow, {
      title: 'Import Notes',
      properties: ['openFile'],
      filters: [
        { name: 'Notes / Text', extensions: ['json', 'txt', 'md'] },
        { name: 'All Files', extensions: ['*'] },
      ],
    });
    if (canceled || !filePaths || !filePaths[0]) {
      return { canceled: true };
    }
    const filePath = filePaths[0];
    const ext = path.extname(filePath).toLowerCase();
    const raw = fs.readFileSync(filePath, 'utf-8');

    if (ext === '.json') {
      const parsed = JSON.parse(raw);
      // Full notes backup format
      if (parsed && parsed.notes && Array.isArray(parsed.notes.tabs)) {
        const imported = store.saveNotes(getUserDataDir(), parsed.notes);
        return { canceled: false, imported: 'all', notes: imported };
      }
      // Single tab export format
      if (parsed && parsed.content && typeof parsed.content === 'object') {
        const title = parsed.title || path.basename(filePath, ext);
        const { notes } = store.createTab(getUserDataDir(), title, parsed.content);
        return { canceled: false, imported: 'tab', notes };
      }
      throw new Error('Unsupported JSON format');
    }

    // txt/md -> create a new tab
    const title = path.basename(filePath, ext) || 'Imported note';
    const lines = raw.replace(/\r\n/g, '\n').split('\n');
    const ops = [];
    lines.forEach((line) => {
      ops.push({ insert: line });
      ops.push({ insert: '\n' });
    });
    if (ops.length === 0) {
      ops.push({ insert: '\n' });
    }
    const { notes } = store.createTab(getUserDataDir(), title, { ops });
    return { canceled: false, imported: 'tab', notes };
  });

  ipcMain.handle('backup:create', () => {
    return store.backupData(getUserDataDir());
  });

  ipcMain.handle('backup:list', () => {
    return store.listBackups(getUserDataDir());
  });

  ipcMain.handle('backup:restore', (_event, payload) => {
    const name = payload && payload.name;
    if (!name) {
      throw new Error('Backup name is required');
    }
    return store.restoreBackup(getUserDataDir(), name);
  });

  ipcMain.handle('backup:openFolder', () => {
    const backupsDir = path.join(getUserDataDir(), 'backups');
    fs.mkdirSync(backupsDir, { recursive: true });
    shell.openPath(backupsDir);
    return { ok: true };
  });
}

const gotLock = app.requestSingleInstanceLock();
if (!gotLock) {
  app.quit();
} else {
  app.on('second-instance', () => {
    if (mainWindow) {
      if (mainWindow.isMinimized()) {
        mainWindow.restore();
      }
      mainWindow.show();
      mainWindow.focus();
    }
  });

  app.whenReady().then(() => {
    registerIpc();
    createWindow();
    createTray();
    registerGlobalHotkey();
    // Sync open-at-login setting.
    try {
      app.setLoginItemSettings({ openAtLogin: !!currentSettings.openAtLogin });
    } catch {
      /* intentionally empty */
    }

    app.on('activate', () => {
      if (BrowserWindow.getAllWindows().length === 0) {
        createWindow();
      } else {
        mainWindow.show();
      }
    });
  });
}

app.on('will-quit', () => {
  globalShortcut.unregisterAll();
});

app.on('before-quit', () => {
  app.isQuiting = true;
});
