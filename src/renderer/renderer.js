/* global Quill */
const saveStatusEl = document.getElementById('saveStatus');
const protectionStatusEl = document.getElementById('protectionStatus');
const protectionStatusTextEl = document.getElementById('protectionStatusText');
const alwaysOnTopToggle = document.getElementById('alwaysOnTopToggle');
const protectionToggle = document.getElementById('protectionToggle');
const opacityRange = document.getElementById('opacityRange');
const opacityValueEl = document.getElementById('opacityValue');
const editorFallback = document.getElementById('editorFallback');
const tabsListEl = document.getElementById('tabsList');
const newTabBtn = document.getElementById('newTabBtn');
const undoCloseTabBtn = document.getElementById('undoCloseTabBtn');
const duplicateTabBtn = document.getElementById('duplicateTabBtn');
const settingsBtn = document.getElementById('settingsBtn');
const focusModeBtn = document.getElementById('focusModeBtn');
const settingsPanel = document.getElementById('settingsPanel');
const hotkeyInput = document.getElementById('hotkeyInput');
const saveHotkeyBtn = document.getElementById('saveHotkeyBtn');
const hotkeyHint = document.getElementById('hotkeyHint');
const appRoot = document.getElementById('appRoot');
const toolbarEl = document.getElementById('toolbar');

const showToolbarToggle = document.getElementById('showToolbarToggle');
const compactModeToggle = document.getElementById('compactModeToggle');
const framelessToggle = document.getElementById('framelessToggle');
const openAtLoginToggle = document.getElementById('openAtLoginToggle');
const fontSizeRange = document.getElementById('fontSizeRange');
const fontSizeValue = document.getElementById('fontSizeValue');
const miniModeBtn = document.getElementById('miniModeBtn');
const normalModeBtn = document.getElementById('normalModeBtn');

const exportTxtBtn = document.getElementById('exportTxtBtn');
const exportMdBtn = document.getElementById('exportMdBtn');
const exportJsonBtn = document.getElementById('exportJsonBtn');
const exportAllJsonBtn = document.getElementById('exportAllJsonBtn');
const importBtn = document.getElementById('importBtn');
const backupNowBtn = document.getElementById('backupNowBtn');
const backupSelect = document.getElementById('backupSelect');
const restoreBackupBtn = document.getElementById('restoreBackupBtn');
const openBackupsBtn = document.getElementById('openBackupsBtn');
const aboutText = document.getElementById('aboutText');
const refreshAboutBtn = document.getElementById('refreshAboutBtn');

let quill = null;
let saveTimer = null;
let isHydrating = false;
let activeTabId = null;
let tabsState = [];
let lastSavedSignature = '';
let lastClosedTab = null; // { tab, index }
let dragTabId = null;

function setSaveStatus(text, cls) {
  saveStatusEl.textContent = text;
  saveStatusEl.className = `save-status ${cls || ''}`.trim();
}

function setProtectionUi(enabled) {
  protectionToggle.checked = !!enabled;
  protectionStatusEl.classList.toggle('off', !enabled);
  protectionStatusTextEl.textContent = enabled ? 'Capture Protected' : 'Capture Visible';
}

function formatHotkeyForHint(accel) {
  if (!accel) {
    return 'Ctrl+Shift+N';
  }
  return accel.replace(/CommandOrControl/gi, 'Ctrl').replace(/\+/g, '+');
}

function applyUiPrefs(settings) {
  const fontSize = Math.min(24, Math.max(12, Number(settings.fontSize) || 15));
  document.documentElement.style.setProperty('--editor-font-size', fontSize + 'px');
  const editor = document.getElementById('editor');
  if (editor) {
    editor.style.fontSize = fontSize + 'px';
  }
  if (fontSizeRange) {
    fontSizeRange.value = String(fontSize);
  }
  if (fontSizeValue) {
    fontSizeValue.textContent = `${fontSize}px`;
  }

  const showToolbar = settings.showToolbar !== false;
  if (showToolbarToggle) {
    showToolbarToggle.checked = showToolbar;
  }
  if (toolbarEl) {
    toolbarEl.classList.toggle('hidden', !showToolbar);
  }

  const compact = !!settings.compactMode;
  if (compactModeToggle) {
    compactModeToggle.checked = compact;
  }
  if (appRoot) {
    appRoot.classList.toggle('compact', compact);
  }
  if (focusModeBtn) {
    focusModeBtn.classList.toggle('active', compact);
    focusModeBtn.setAttribute('aria-pressed', String(compact));
  }

  if (framelessToggle) {
    framelessToggle.checked = !!settings.frameless;
  }
  if (openAtLoginToggle) {
    openAtLoginToggle.checked = !!settings.openAtLogin;
  }
}

function applySettingsToUi(settings) {
  if (!settings) {
    return;
  }
  alwaysOnTopToggle.checked = !!settings.alwaysOnTop;
  setProtectionUi(!!settings.contentProtection);
  const opacityPercent = Math.round((Number(settings.opacity) || 1) * 100);
  const clamped = Math.min(100, Math.max(40, opacityPercent));
  opacityRange.value = String(clamped);
  if (opacityValueEl) {
    opacityValueEl.textContent = `${clamped}%`;
  }
  if (hotkeyInput && document.activeElement !== hotkeyInput) {
    hotkeyInput.value = settings.globalHotkey || 'CommandOrControl+Shift+N';
  }
  if (hotkeyHint) {
    hotkeyHint.textContent = formatHotkeyForHint(
      settings.globalHotkey || 'CommandOrControl+Shift+N'
    );
  }
  applyUiPrefs(settings);
}

function getEditorContent() {
  if (!quill) {
    return { ops: [{ insert: '\n' }] };
  }
  return quill.getContents();
}
function getEditorSignature(content = getEditorContent()) {
  return JSON.stringify(content);
}
function getActiveTab() {
  return tabsState.find((t) => t.id === activeTabId) || null;
}

function renderTabs() {
  tabsListEl.innerHTML = '';
  for (const tab of tabsState) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = `tab ${tab.id === activeTabId ? 'active' : ''}`.trim();
    btn.dataset.tabId = tab.id;
    btn.title = tab.title;
    btn.draggable = true;

    const title = document.createElement('span');
    title.className = 'tab-title';
    title.textContent = tab.title || 'Untitled';

    const close = document.createElement('span');
    close.className = 'tab-close';
    close.textContent = '×';
    close.title = 'Close tab';
    close.dataset.closeTabId = tab.id;

    btn.appendChild(title);
    btn.appendChild(close);
    tabsListEl.appendChild(btn);
  }
}

function setEditorContent(content) {
  if (!quill) {
    return;
  }
  isHydrating = true;
  try {
    const safe =
      content && typeof content === 'object' && Array.isArray(content.ops)
        ? content
        : { ops: [{ insert: '\n' }] };
    quill.setContents(safe, 'silent');
    quill.setSelection(Math.min(quill.getLength(), 0), 0, 'silent');
    lastSavedSignature = getEditorSignature(safe);
  } finally {
    isHydrating = false;
  }
}

async function flushSave() {
  if (!quill || !activeTabId || isHydrating) {
    return;
  }
  clearTimeout(saveTimer);
  saveTimer = null;
  const content = getEditorContent();
  const signature = getEditorSignature(content);
  if (signature === lastSavedSignature) {
    return;
  }
  try {
    setSaveStatus('Saving...', 'saving');
    const updated = await window.api.saveTab({ tabId: activeTabId, content });
    tabsState = updated.tabs || tabsState;
    activeTabId = updated.activeTabId || activeTabId;
    lastSavedSignature = signature;
    const active = getActiveTab();
    const time =
      active && active.updatedAt
        ? new Date(active.updatedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
        : '';
    setSaveStatus(time ? `Saved ${time}` : 'Saved', 'saved');
  } catch (err) {
    console.error('Save failed:', err);
    setSaveStatus('Save failed', 'error');
  }
}

function scheduleSave() {
  if (isHydrating || !activeTabId) {
    return;
  }
  setSaveStatus('Unsaved...', 'saving');
  clearTimeout(saveTimer);
  saveTimer = setTimeout(() => {
    flushSave();
  }, 800);
}

async function switchToTab(tabId) {
  if (!tabId || tabId === activeTabId) {
    return;
  }
  await flushSave();
  const notes = await window.api.setActiveTab({ tabId });
  tabsState = notes.tabs || [];
  activeTabId = notes.activeTabId;
  renderTabs();
  const active = getActiveTab();
  setEditorContent(active ? active.content : { ops: [{ insert: '\n' }] });
  setSaveStatus('Ready', '');
}

async function createNewTab() {
  await flushSave();
  const { notes, tab } = await window.api.createTab({ title: `Note ${tabsState.length + 1}` });
  tabsState = notes.tabs || [];
  activeTabId = notes.activeTabId || tab.id;
  renderTabs();
  const active = getActiveTab();
  setEditorContent(active ? active.content : { ops: [{ insert: '\n' }] });
  setSaveStatus('Ready', '');
  const activeEl = tabsListEl.querySelector(`[data-tab-id="${CSS.escape(activeTabId)}"]`);
  if (activeEl) {
    activeEl.scrollIntoView({ behavior: 'smooth', inline: 'nearest', block: 'nearest' });
  }
}

async function duplicateCurrentTab() {
  if (!activeTabId) {
    return;
  }
  await flushSave();
  const { notes } = await window.api.duplicateTab({ tabId: activeTabId });
  tabsState = notes.tabs || [];
  activeTabId = notes.activeTabId;
  renderTabs();
  const active = getActiveTab();
  setEditorContent(active ? active.content : { ops: [{ insert: '\n' }] });
  setSaveStatus('Tab duplicated', 'saved');
}

async function deleteTab(tabId) {
  if (!tabId || tabsState.length <= 1) {
    return;
  }
  const tab = tabsState.find((t) => t.id === tabId);
  const name = tab ? tab.title : 'this note';
  const ok = window.confirm(`Delete "${name}"? You can use Undo close tab after this.`);
  if (!ok) {
    return;
  }

  if (tabId === activeTabId) {
    await flushSave().catch(() => {});
    clearTimeout(saveTimer);
    saveTimer = null;
  }

  const res = await window.api.deleteTab({ tabId });
  tabsState = res.notes.tabs || [];
  lastClosedTab = res.deletedTab ? { tab: res.deletedTab, index: res.deletedIndex } : lastClosedTab;
  const nextActive = res.notes.activeTabId;
  const changedActive = activeTabId !== nextActive;
  activeTabId = nextActive;
  renderTabs();

  if (changedActive) {
    const active = getActiveTab();
    setEditorContent(active ? active.content : { ops: [{ insert: '\n' }] });
  }
  setSaveStatus('Tab closed (undo available)', 'saved');
}

async function undoCloseTab() {
  if (!lastClosedTab) {
    setSaveStatus('Nothing to undo', '');
    return;
  }
  const { notes } = await window.api.restoreTab({
    tab: lastClosedTab.tab,
    index: lastClosedTab.index,
  });
  lastClosedTab = null;
  tabsState = notes.tabs || [];
  activeTabId = notes.activeTabId;
  renderTabs();
  const active = getActiveTab();
  setEditorContent(active ? active.content : { ops: [{ insert: '\n' }] });
  setSaveStatus('Tab restored', 'saved');
}

async function renameTab(tabId) {
  const tab = tabsState.find((t) => t.id === tabId);
  if (!tab) {
    return;
  }
  const next = window.prompt('Rename note tab:', tab.title);
  if (next === null) {
    return;
  }
  const title = next.trim();
  if (!title) {
    return;
  }
  const notes = await window.api.renameTab({ tabId, title: title.slice(0, 40) });
  tabsState = notes.tabs || [];
  activeTabId = notes.activeTabId;
  renderTabs();
}

function initEditor() {
  if (typeof Quill === 'undefined') {
    editorFallback.hidden = false;
    setSaveStatus('Editor unavailable', 'error');
    return null;
  }
  const editor = new Quill('#editor', {
    theme: 'snow',
    placeholder: 'Write your talking points here...',
    modules: { toolbar: '#toolbar', history: { delay: 1000, maxStack: 200, userOnly: true } },
  });
  editor.on('text-change', (_delta, _old, source) => {
    if (isHydrating || source !== 'user') {
      return;
    }
    scheduleSave();
  });
  return editor;
}

async function refreshBackups() {
  try {
    const backups = await window.api.backupList();
    backupSelect.innerHTML = '';
    if (!backups || backups.length === 0) {
      const opt = document.createElement('option');
      opt.value = '';
      opt.textContent = 'No backups yet';
      backupSelect.appendChild(opt);
      return;
    }
    for (const name of backups) {
      const opt = document.createElement('option');
      opt.value = name;
      opt.textContent = name;
      backupSelect.appendChild(opt);
    }
  } catch (err) {
    console.error('Failed to load backups:', err);
  }
}

async function refreshAbout() {
  try {
    const info = await window.api.getAppInfo();
    aboutText.textContent = `${info.name} v${info.version} • Electron ${info.electron} • ${info.platform}`;
  } catch (err) {
    aboutText.textContent = 'Invisible Notepad';
  }
}

async function hydrate() {
  isHydrating = true;
  try {
    const [settings, notes] = await Promise.all([window.api.getSettings(), window.api.loadNotes()]);
    applySettingsToUi(settings);
    tabsState = (notes && notes.tabs) || [];
    activeTabId = notes && notes.activeTabId;
    if (!tabsState.length) {
      tabsState = [{ id: 'fallback', title: 'Note 1', content: { ops: [{ insert: '\n' }] } }];
      activeTabId = 'fallback';
    }
    if (!activeTabId || !tabsState.some((t) => t.id === activeTabId)) {
      activeTabId = tabsState[0].id;
    }
    renderTabs();
    const active = getActiveTab();
    if (quill) {
      const content = active ? active.content : { ops: [{ insert: '\n' }] };
      quill.setContents(content, 'silent');
      lastSavedSignature = getEditorSignature(content);
    }
    setSaveStatus('Ready', '');
    refreshBackups();
    refreshAbout();
  } catch (err) {
    console.error('Failed to load app state:', err);
    setSaveStatus('Load failed', 'error');
  } finally {
    isHydrating = false;
  }
}

function wireUi() {
  settingsBtn.addEventListener('click', () => {
    const isHidden = settingsPanel.hasAttribute('hidden');
    if (isHidden) {
      settingsPanel.removeAttribute('hidden');
      settingsBtn.classList.add('active');
      settingsBtn.setAttribute('aria-expanded', 'true');
      refreshBackups();
      refreshAbout();
    } else {
      settingsPanel.setAttribute('hidden', '');
      settingsBtn.classList.remove('active');
      settingsBtn.setAttribute('aria-expanded', 'false');
    }
  });

  focusModeBtn.addEventListener('click', async () => {
    const next = !appRoot.classList.contains('compact');
    applyUiPrefs({
      compactMode: next,
      showToolbar: showToolbarToggle.checked,
      fontSize: Number(fontSizeRange.value),
      frameless: framelessToggle.checked,
      openAtLogin: openAtLoginToggle.checked,
    });
    await window.api.setSettings({ compactMode: next });
  });

  newTabBtn.addEventListener('click', () => {
    createNewTab();
  });
  duplicateTabBtn.addEventListener('click', () => {
    duplicateCurrentTab();
  });
  undoCloseTabBtn.addEventListener('click', () => {
    undoCloseTab();
  });

  tabsListEl.addEventListener('click', (e) => {
    const closeEl = e.target.closest('[data-close-tab-id]');
    if (closeEl) {
      e.stopPropagation();
      deleteTab(closeEl.dataset.closeTabId);
      return;
    }
    const tabEl = e.target.closest('[data-tab-id]');
    if (tabEl) {
      switchToTab(tabEl.dataset.tabId);
    }
  });

  tabsListEl.addEventListener('dblclick', (e) => {
    if (e.target.closest('[data-close-tab-id]')) {
      return;
    }
    const tabEl = e.target.closest('[data-tab-id]');
    if (tabEl) {
      renameTab(tabEl.dataset.tabId);
    }
  });

  // Drag and drop reorder
  tabsListEl.addEventListener('dragstart', (e) => {
    const tabEl = e.target.closest('[data-tab-id]');
    if (!tabEl) {
      return;
    }
    dragTabId = tabEl.dataset.tabId;
    tabEl.classList.add('dragging');
    e.dataTransfer.effectAllowed = 'move';
  });
  tabsListEl.addEventListener('dragend', (e) => {
    const tabEl = e.target.closest('[data-tab-id]');
    if (tabEl) {
      tabEl.classList.remove('dragging');
    }
    tabsListEl.querySelectorAll('.tab').forEach((t) => t.classList.remove('drag-over'));
    dragTabId = null;
  });
  tabsListEl.addEventListener('dragover', (e) => {
    if (!dragTabId) {
      return;
    }
    e.preventDefault();
    const tabEl = e.target.closest('[data-tab-id]');
    tabsListEl.querySelectorAll('.tab').forEach((t) => t.classList.remove('drag-over'));
    if (tabEl && tabEl.dataset.tabId !== dragTabId) {
      tabEl.classList.add('drag-over');
    }
  });
  tabsListEl.addEventListener('drop', async (e) => {
    e.preventDefault();
    const target = e.target.closest('[data-tab-id]');
    const toId = target ? target.dataset.tabId : null;
    tabsListEl.querySelectorAll('.tab').forEach((t) => t.classList.remove('drag-over', 'dragging'));
    if (!dragTabId || !toId || dragTabId === toId) {
      return;
    }
    const notes = await window.api.reorderTabs({ fromId: dragTabId, toId });
    tabsState = notes.tabs || [];
    activeTabId = notes.activeTabId;
    renderTabs();
    dragTabId = null;
  });

  alwaysOnTopToggle.addEventListener('change', async (e) => {
    applySettingsToUi(await window.api.setAlwaysOnTop(e.target.checked));
  });
  protectionToggle.addEventListener('change', async (e) => {
    applySettingsToUi(await window.api.setContentProtection(e.target.checked));
  });
  openAtLoginToggle.addEventListener('change', async (e) => {
    applySettingsToUi(await window.api.setSettings({ openAtLogin: e.target.checked }));
  });

  opacityRange.addEventListener('input', async (e) => {
    const percent = Number(e.target.value);
    if (opacityValueEl) {
      opacityValueEl.textContent = `${percent}%`;
    }
    await window.api.setOpacity(percent / 100);
  });

  fontSizeRange.addEventListener('input', async (e) => {
    const size = Number(e.target.value);
    if (fontSizeValue) {
      fontSizeValue.textContent = `${size}px`;
    }
    const editor = document.getElementById('editor');
    if (editor) {
      editor.style.fontSize = size + 'px';
    }
    await window.api.setSettings({ fontSize: size });
  });

  showToolbarToggle.addEventListener('change', async (e) => {
    toolbarEl.classList.toggle('hidden', !e.target.checked);
    await window.api.setSettings({ showToolbar: e.target.checked });
  });
  compactModeToggle.addEventListener('change', async (e) => {
    appRoot.classList.toggle('compact', e.target.checked);
    focusModeBtn.classList.toggle('active', e.target.checked);
    await window.api.setSettings({ compactMode: e.target.checked });
  });
  framelessToggle.addEventListener('change', async (e) => {
    await window.api.setSettings({ frameless: e.target.checked });
    setSaveStatus('Restart app for frameless', 'saved');
  });

  miniModeBtn.addEventListener('click', async () => {
    await window.api.setMiniMode(true);
  });
  normalModeBtn.addEventListener('click', async () => {
    await window.api.setMiniMode(false);
  });

  saveHotkeyBtn.addEventListener('click', async () => {
    const next = (hotkeyInput.value || '').trim();
    if (!next) {
      return;
    }
    try {
      applySettingsToUi(await window.api.setSettings({ globalHotkey: next }));
      setSaveStatus('Hotkey saved', 'saved');
    } catch (err) {
      console.error('Failed to save hotkey:', err);
      setSaveStatus('Hotkey error', 'error');
    }
  });
  hotkeyInput.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      saveHotkeyBtn.click();
    }
  });

  // Export / import / backup
  exportTxtBtn.addEventListener('click', async () => {
    await flushSave();
    const r = await window.api.exportActive({ format: 'txt' });
    if (!r.canceled) {
      setSaveStatus('Exported TXT', 'saved');
    }
  });
  exportMdBtn.addEventListener('click', async () => {
    await flushSave();
    const r = await window.api.exportActive({ format: 'md' });
    if (!r.canceled) {
      setSaveStatus('Exported MD', 'saved');
    }
  });
  exportJsonBtn.addEventListener('click', async () => {
    await flushSave();
    const r = await window.api.exportActive({ format: 'json' });
    if (!r.canceled) {
      setSaveStatus('Exported JSON', 'saved');
    }
  });
  exportAllJsonBtn.addEventListener('click', async () => {
    await flushSave();
    const r = await window.api.exportAllJson();
    if (!r.canceled) {
      setSaveStatus('Exported all notes', 'saved');
    }
  });
  importBtn.addEventListener('click', async () => {
    await flushSave();
    try {
      const r = await window.api.importNotes();
      if (r.canceled) {
        return;
      }
      tabsState = r.notes.tabs || [];
      activeTabId = r.notes.activeTabId;
      renderTabs();
      const active = getActiveTab();
      setEditorContent(active ? active.content : { ops: [{ insert: '\n' }] });
      setSaveStatus('Import complete', 'saved');
    } catch (err) {
      console.error('Import failed:', err);
      setSaveStatus('Import failed', 'error');
    }
  });

  backupNowBtn.addEventListener('click', async () => {
    await flushSave();
    try {
      await window.api.backupCreate();
      await refreshBackups();
      setSaveStatus('Backup created', 'saved');
    } catch (err) {
      console.error('Backup failed:', err);
      setSaveStatus('Backup failed', 'error');
    }
  });
  restoreBackupBtn.addEventListener('click', async () => {
    const name = backupSelect.value;
    if (!name) {
      return;
    }
    const ok = window.confirm(
      `Restore backup "${name}"? This will replace current notes/settings with the backup.`
    );
    if (!ok) {
      return;
    }
    try {
      await window.api.backupRestore({ name });
      await hydrate();
      setSaveStatus('Backup restored', 'saved');
    } catch (err) {
      console.error('Restore failed:', err);
      setSaveStatus('Restore failed', 'error');
    }
  });
  openBackupsBtn.addEventListener('click', async () => {
    await window.api.backupOpenFolder();
  });
  refreshAboutBtn.addEventListener('click', refreshAbout);

  window.api.onSettingsChanged((settings) => {
    applySettingsToUi(settings);
  });

  window.addEventListener('keydown', (e) => {
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') {
      e.preventDefault();
      flushSave();
    }
  });

  window.addEventListener('beforeunload', () => {
    clearTimeout(saveTimer);
    if (quill && activeTabId) {
      const content = getEditorContent();
      window.api.saveTab({ tabId: activeTabId, content });
    }
  });
}

async function main() {
  quill = initEditor();
  wireUi();
  await hydrate();
}

main();
