const fs = require('fs');
const path = require('path');
const os = require('os');

describe('store.js', () => {
  let testDir;

  beforeEach(() => {
    testDir = fs.mkdtempSync(path.join(os.tmpdir(), 'invisible-notepad-test-'));
    jest.resetModules();
  });

  afterEach(() => {
    fs.rmSync(testDir, { recursive: true, force: true });
  });

  function loadStore() {
    return require('../src/main/store');
  }

  describe('loadNotes / saveNotes', () => {
    it('creates a default note when none exists', () => {
      const store = loadStore();
      const notes = store.loadNotes(testDir);

      expect(notes.version).toBe(2);
      expect(notes.tabs.length).toBe(1);
      expect(notes.tabs[0].title).toBe('Note 1');
      expect(notes.activeTabId).toBe(notes.tabs[0].id);
    });

    it('persists notes across loads', () => {
      const store = loadStore();
      const notes1 = store.loadNotes(testDir);
      const tabId = notes1.tabs[0].id;

      store.saveTab(testDir, {
        tabId,
        content: { ops: [{ insert: 'Hello world\n' }] },
        title: 'My Note',
      });

      const notes2 = store.loadNotes(testDir);
      const tab = notes2.tabs.find((t) => t.id === tabId);
      expect(tab.title).toBe('My Note');
      expect(tab.content.ops[0].insert).toBe('Hello world\n');
    });

    it('normalizes legacy single-note format', () => {
      const store = loadStore();
      const { noteFile } = store.getPaths(testDir);
      fs.mkdirSync(path.dirname(noteFile), { recursive: true });
      fs.writeFileSync(
        noteFile,
        JSON.stringify({
          version: 1,
          updatedAt: '2026-01-01T00:00:00.000Z',
          content: { ops: [{ insert: 'legacy note\n' }] },
        }),
        'utf-8'
      );

      const notes = store.loadNotes(testDir);
      expect(notes.tabs.length).toBe(1);
      expect(notes.tabs[0].content.ops[0].insert).toBe('legacy note\n');
    });
  });

  describe('createTab', () => {
    it('creates a new tab and sets it active', () => {
      const store = loadStore();
      store.loadNotes(testDir);

      const { notes, tab } = store.createTab(testDir, 'New Tab');

      expect(tab.title).toBe('New Tab');
      expect(notes.activeTabId).toBe(tab.id);
      expect(notes.tabs.some((t) => t.id === tab.id)).toBe(true);
    });

    it('generates a title when none provided', () => {
      const store = loadStore();
      store.loadNotes(testDir);

      const { notes, tab } = store.createTab(testDir);
      expect(tab.title).toMatch(/^Note \d+$/);
    });
  });

  describe('duplicateTab', () => {
    it('duplicates an existing tab', () => {
      const store = loadStore();
      const notes = store.loadNotes(testDir);
      const originalId = notes.tabs[0].id;

      const { notes: dupNotes, tab } = store.duplicateTab(testDir, originalId);

      expect(tab.title).toBe('Note 1 copy');
      expect(dupNotes.tabs.length).toBe(2);
      expect(dupNotes.activeTabId).toBe(tab.id);
    });

    it('returns null for missing tab id', () => {
      const store = loadStore();
      store.loadNotes(testDir);

      const { tab } = store.duplicateTab(testDir, 'nonexistent-id');
      expect(tab).toBeNull();
    });
  });

  describe('deleteTab', () => {
    it('deletes a tab and switches to previous', () => {
      const store = loadStore();
      const notes = store.loadNotes(testDir);
      const idToDelete = notes.tabs[0].id;

      store.createTab(testDir, 'Second Tab');

      const res = store.deleteTab(testDir, idToDelete);
      expect(res.deletedTab).not.toBeNull();
      expect(res.notes.tabs.length).toBe(1);
      expect(res.notes.activeTabId).not.toBe(idToDelete);
    });

    it('refuses to delete the only tab', () => {
      const store = loadStore();
      store.loadNotes(testDir);

      const res = store.deleteTab(testDir, 'only-tab-id');
      expect(res.deletedTab).toBeNull();
      expect(res.deletedIndex).toBe(-1);
    });
  });

  describe('renameTab', () => {
    it('renames a tab', () => {
      const store = loadStore();
      const notes = store.loadNotes(testDir);
      const tabId = notes.tabs[0].id;

      store.renameTab(testDir, tabId, 'Renamed Note');
      const updated = store.loadNotes(testDir);
      const tab = updated.tabs.find((t) => t.id === tabId);
      expect(tab.title).toBe('Renamed Note');
    });

    it('truncates long titles to 40 chars', () => {
      const store = loadStore();
      const notes = store.loadNotes(testDir);
      const tabId = notes.tabs[0].id;

      store.renameTab(testDir, tabId, 'a'.repeat(50));
      const updated = store.loadNotes(testDir);
      const tab = updated.tabs.find((t) => t.id === tabId);
      expect(tab.title.length).toBe(40);
    });
  });

  describe('reorderTabs', () => {
    it('reorders tabs by id', () => {
      const store = loadStore();
      store.loadNotes(testDir);
      store.createTab(testDir, 'Second Tab');
      const notes = store.loadNotes(testDir);
      const [first, second] = notes.tabs;

      store.reorderTabs(testDir, second.id, first.id);
      const updated = store.loadNotes(testDir);
      expect(updated.tabs[0].id).toBe(second.id);
      expect(updated.tabs[1].id).toBe(first.id);
    });
  });

  describe('setActiveTab', () => {
    it('sets the active tab id', () => {
      const store = loadStore();
      const notes = store.loadNotes(testDir);
      const tabId = notes.tabs[0].id;

      store.setActiveTab(testDir, tabId);
      const updated = store.loadNotes(testDir);
      expect(updated.activeTabId).toBe(tabId);
    });
  });

  describe('settings', () => {
    it('loads default settings when none saved', () => {
      const store = loadStore();
      const settings = store.loadSettings(testDir);
      expect(settings.contentProtection).toBe(true);
      expect(settings.alwaysOnTop).toBe(true);
      expect(settings.globalHotkey).toBe('CommandOrControl+Shift+N');
    });

    it('saves and loads settings', () => {
      const store = loadStore();
      store.saveSettings(testDir, { opacity: 0.5, alwaysOnTop: false });
      const settings = store.loadSettings(testDir);
      expect(settings.opacity).toBe(0.5);
      expect(settings.alwaysOnTop).toBe(false);
    });
  });

  describe('backups', () => {
    it('creates a timestamped backup', () => {
      const store = loadStore();
      store.loadNotes(testDir);

      const result = store.backupData(testDir);
      expect(result.backupDir).toBeDefined();
      expect(fs.existsSync(path.join(result.backupDir, 'notes.json'))).toBe(true);
      expect(fs.existsSync(path.join(result.backupDir, 'settings.json'))).toBe(true);
    });

    it('lists backups sorted newest first', () => {
      const store = loadStore();
      store.loadNotes(testDir);

      store.backupData(testDir);
      const backups = store.listBackups(testDir);
      expect(Array.isArray(backups)).toBe(true);
    });

    it('restores a backup', () => {
      const store = loadStore();
      store.loadNotes(testDir);
      store.saveTab(testDir, {
        tabId: 'tab-restore-test',
        content: { ops: [{ insert: 'to be replaced\n' }] },
        title: 'To Be Replaced',
      });

      const backupResult = store.backupData(testDir);
      const backupName = backupResult.backupDir.split(path.sep).pop();

      store.saveTab(testDir, {
        tabId: 'tab-restore-test',
        content: { ops: [{ insert: 'modified after backup\n' }] },
        title: 'Modified',
      });

      store.restoreBackup(testDir, backupName);
      const restored = store.loadNotes(testDir);
      const tab = restored.tabs.find((t) => t.id === 'tab-restore-test');
      expect(tab.content.ops[0].insert).toBe('to be replaced\n');
    });
  });
});
