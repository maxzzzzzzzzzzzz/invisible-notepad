const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const DEFAULT_SETTINGS = {
  alwaysOnTop: true,
  contentProtection: true,
  opacity: 1,
  globalHotkey: 'CommandOrControl+Shift+N',
  fontSize: 15,
  showToolbar: true,
  compactMode: false,
  frameless: false,
  openAtLogin: false,
};

function ensureDir(dir) {
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }
}

function readJson(filePath, fallback) {
  try {
    if (!fs.existsSync(filePath)) {
      return fallback;
    }
    const raw = fs.readFileSync(filePath, 'utf-8');
    return JSON.parse(raw);
  } catch (err) {
    console.error(`Failed to read JSON: ${filePath}`, err);
    return fallback;
  }
}

function writeJsonAtomic(filePath, data) {
  const dir = path.dirname(filePath);
  ensureDir(dir);
  const tmp = `${filePath}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(data, null, 2), 'utf-8');
  fs.renameSync(tmp, filePath);
}

function getPaths(userDataDir) {
  const notesDir = path.join(userDataDir, 'notes');
  const backupsDir = path.join(userDataDir, 'backups');
  return {
    notesDir,
    backupsDir,
    noteFile: path.join(notesDir, 'default.json'), // legacy
    notesFile: path.join(notesDir, 'notes.json'),
    settingsFile: path.join(userDataDir, 'settings.json'),
  };
}

function makeId() {
  if (crypto.randomUUID) {
    return crypto.randomUUID();
  }
  return 'tab_' + Date.now().toString(36) + '_' + Math.random().toString(36).slice(2, 10);
}

function defaultTab(title = 'Note 1', content = { ops: [{ insert: '\n' }] }) {
  return {
    id: makeId(),
    title,
    content,
    updatedAt: new Date().toISOString(),
  };
}

function normalizeNotesData(data, legacyNote) {
  if (!data || !Array.isArray(data.tabs) || data.tabs.length === 0) {
    if (legacyNote && legacyNote.content) {
      const tab = {
        id: makeId(),
        title: 'Note 1',
        content: legacyNote.content,
        updatedAt: legacyNote.updatedAt || new Date().toISOString(),
      };
      return { version: 2, activeTabId: tab.id, tabs: [tab] };
    }
    const tab = defaultTab('Note 1');
    return { version: 2, activeTabId: tab.id, tabs: [tab] };
  }

  const tabs = data.tabs
    .filter((t) => t && typeof t === 'object')
    .map((t, idx) => ({
      id: typeof t.id === 'string' ? t.id : makeId(),
      title: typeof t.title === 'string' && t.title.trim() ? t.title : `Note ${idx + 1}`,
      content: t.content && typeof t.content === 'object' ? t.content : { ops: [{ insert: '\n' }] },
      updatedAt: t.updatedAt || new Date().toISOString(),
    }));

  if (tabs.length === 0) {
    const tab = defaultTab('Note 1');
    return { version: 2, activeTabId: tab.id, tabs: [tab] };
  }

  const activeTabId = tabs.some((t) => t.id === data.activeTabId) ? data.activeTabId : tabs[0].id;
  return { version: 2, activeTabId, tabs };
}

function loadNotes(userDataDir) {
  const { notesFile, noteFile } = getPaths(userDataDir);
  const data = readJson(notesFile, null);
  const legacy = data ? null : readJson(noteFile, null);
  const normalized = normalizeNotesData(data, legacy);
  if (!data) {
    writeJsonAtomic(notesFile, normalized);
  }
  return normalized;
}

function saveNotes(userDataDir, notesData) {
  const { notesFile } = getPaths(userDataDir);
  const normalized = normalizeNotesData(notesData, null);
  writeJsonAtomic(notesFile, normalized);
  return normalized;
}

function saveTab(userDataDir, { tabId, content, title }) {
  const notes = loadNotes(userDataDir);
  const idx = notes.tabs.findIndex((t) => t.id === tabId);
  if (idx === -1) {
    const tab = {
      id: tabId || makeId(),
      title:
        typeof title === 'string' && title.trim() ? title.trim() : `Note ${notes.tabs.length + 1}`,
      content: content && typeof content === 'object' ? content : { ops: [{ insert: '\n' }] },
      updatedAt: new Date().toISOString(),
    };
    notes.tabs.push(tab);
    notes.activeTabId = tab.id;
  } else {
    if (content && typeof content === 'object') {
      notes.tabs[idx].content = content;
    }
    if (typeof title === 'string' && title.trim()) {
      notes.tabs[idx].title = title.trim();
    }
    notes.tabs[idx].updatedAt = new Date().toISOString();
    notes.activeTabId = tabId;
  }
  return saveNotes(userDataDir, notes);
}

function createTab(userDataDir, title, content) {
  const notes = loadNotes(userDataDir);
  const safeTitle =
    typeof title === 'string' && title.trim() ? title.trim() : `Note ${notes.tabs.length + 1}`;
  const tab = defaultTab(
    safeTitle,
    content && typeof content === 'object' ? content : { ops: [{ insert: '\n' }] }
  );
  notes.tabs.push(tab);
  notes.activeTabId = tab.id;
  saveNotes(userDataDir, notes);
  return { notes, tab };
}

function duplicateTab(userDataDir, tabId) {
  const notes = loadNotes(userDataDir);
  const src = notes.tabs.find((t) => t.id === tabId);
  if (!src) {
    return { notes, tab: null };
  }
  const copy = defaultTab(
    `${src.title} copy`,
    JSON.parse(JSON.stringify(src.content || { ops: [{ insert: '\n' }] }))
  );
  const idx = notes.tabs.findIndex((t) => t.id === tabId);
  notes.tabs.splice(idx + 1, 0, copy);
  notes.activeTabId = copy.id;
  saveNotes(userDataDir, notes);
  return { notes, tab: copy };
}

function deleteTab(userDataDir, tabId) {
  const notes = loadNotes(userDataDir);
  if (notes.tabs.length <= 1) {
    return { notes, deletedTab: null, deletedIndex: -1 };
  }
  const idx = notes.tabs.findIndex((t) => t.id === tabId);
  if (idx === -1) {
    return { notes, deletedTab: null, deletedIndex: -1 };
  }
  const [deletedTab] = notes.tabs.splice(idx, 1);
  if (notes.activeTabId === tabId) {
    const next = notes.tabs[Math.max(0, idx - 1)] || notes.tabs[0];
    notes.activeTabId = next.id;
  }
  saveNotes(userDataDir, notes);
  return { notes, deletedTab, deletedIndex: idx };
}

function restoreTab(userDataDir, tab, index) {
  const notes = loadNotes(userDataDir);
  if (!tab || typeof tab !== 'object') {
    return { notes, tab: null };
  }
  const safeTab = {
    id: typeof tab.id === 'string' ? tab.id : makeId(),
    title: typeof tab.title === 'string' && tab.title.trim() ? tab.title : 'Restored note',
    content:
      tab.content && typeof tab.content === 'object' ? tab.content : { ops: [{ insert: '\n' }] },
    updatedAt: new Date().toISOString(),
  };
  // Avoid duplicate id collisions.
  if (notes.tabs.some((t) => t.id === safeTab.id)) {
    safeTab.id = makeId();
  }
  const insertAt = Math.min(Math.max(0, Number(index) || 0), notes.tabs.length);
  notes.tabs.splice(insertAt, 0, safeTab);
  notes.activeTabId = safeTab.id;
  saveNotes(userDataDir, notes);
  return { notes, tab: safeTab };
}

function reorderTabs(userDataDir, fromId, toId) {
  const notes = loadNotes(userDataDir);
  if (!fromId || !toId || fromId === toId) {
    return notes;
  }
  const fromIdx = notes.tabs.findIndex((t) => t.id === fromId);
  const toIdx = notes.tabs.findIndex((t) => t.id === toId);
  if (fromIdx === -1 || toIdx === -1) {
    return notes;
  }
  const [moved] = notes.tabs.splice(fromIdx, 1);
  notes.tabs.splice(toIdx, 0, moved);
  saveNotes(userDataDir, notes);
  return notes;
}

function renameTab(userDataDir, tabId, title) {
  const notes = loadNotes(userDataDir);
  const tab = notes.tabs.find((t) => t.id === tabId);
  if (tab && typeof title === 'string' && title.trim()) {
    tab.title = title.trim().slice(0, 40);
    tab.updatedAt = new Date().toISOString();
    saveNotes(userDataDir, notes);
  }
  return notes;
}

function setActiveTab(userDataDir, tabId) {
  const notes = loadNotes(userDataDir);
  if (notes.tabs.some((t) => t.id === tabId)) {
    notes.activeTabId = tabId;
    saveNotes(userDataDir, notes);
  }
  return notes;
}

function loadSettings(userDataDir) {
  const { settingsFile } = getPaths(userDataDir);
  const saved = readJson(settingsFile, {});
  return { ...DEFAULT_SETTINGS, ...saved };
}

function saveSettings(userDataDir, patch) {
  const { settingsFile } = getPaths(userDataDir);
  const current = loadSettings(userDataDir);
  const next = { ...current, ...patch };
  writeJsonAtomic(settingsFile, next);
  return next;
}

function backupData(userDataDir) {
  const { backupsDir, notesFile, settingsFile } = getPaths(userDataDir);
  ensureDir(backupsDir);
  const stamp = new Date().toISOString().replace(/[:.]/g, '-');
  const backupDir = path.join(backupsDir, `backup-${stamp}`);
  ensureDir(backupDir);
  const notes = loadNotes(userDataDir);
  const settings = loadSettings(userDataDir);
  writeJsonAtomic(path.join(backupDir, 'notes.json'), notes);
  writeJsonAtomic(path.join(backupDir, 'settings.json'), settings);
  return { backupDir, notesFile, settingsFile };
}

function listBackups(userDataDir) {
  const { backupsDir } = getPaths(userDataDir);
  ensureDir(backupsDir);
  return fs
    .readdirSync(backupsDir, { withFileTypes: true })
    .filter((d) => d.isDirectory())
    .map((d) => d.name)
    .sort()
    .reverse();
}

function restoreBackup(userDataDir, backupName) {
  const { backupsDir, notesFile, settingsFile } = getPaths(userDataDir);
  const backupDir = path.join(backupsDir, backupName);
  const notes = readJson(path.join(backupDir, 'notes.json'), null);
  const settings = readJson(path.join(backupDir, 'settings.json'), null);
  if (!notes && !settings) {
    throw new Error('Backup not found or empty');
  }
  if (notes) {
    writeJsonAtomic(notesFile, normalizeNotesData(notes, null));
  }
  if (settings) {
    writeJsonAtomic(settingsFile, { ...DEFAULT_SETTINGS, ...settings });
  }
  return { restored: true, backupName };
}

module.exports = {
  DEFAULT_SETTINGS,
  getPaths,
  loadSettings,
  saveSettings,
  loadNotes,
  saveNotes,
  saveTab,
  createTab,
  duplicateTab,
  deleteTab,
  restoreTab,
  reorderTabs,
  renameTab,
  setActiveTab,
  backupData,
  listBackups,
  restoreBackup,
};
