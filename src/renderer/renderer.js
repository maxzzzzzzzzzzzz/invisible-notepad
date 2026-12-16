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
let savedRange = null;

const FONT_SIZE_WHITELIST = [
  '10px',
  '12px',
  '14px',
  '16px',
  '18px',
  '20px',
  '24px',
  '28px',
  '32px',
  '36px',
  '48px',
  '72px',
];

function clampFontSize(value) {
  const n = Math.round(Number(value));
  if (!Number.isFinite(n)) {
    return 16;
  }
  return Math.min(96, Math.max(8, n));
}

function normalizeSizeValue(value) {
  if (!value) {
    return null;
  }
  if (typeof value === 'number') {
    return `${clampFontSize(value)}px`;
  }
  const s = String(value).trim().toLowerCase();
  // Map legacy Quill class-based sizes to px
  if (s === 'small') {
    return '12px';
  }
  if (s === 'normal' || s === 'false') {
    return null;
  }
  if (s === 'large') {
    return '20px';
  }
  if (s === 'huge') {
    return '32px';
  }
  const m = s.match(/(\d+(?:\.\d+)?)/);
  if (!m) {
    return null;
  }
  return `${clampFontSize(m[1])}px`;
}

function normalizeDeltaSizes(content) {
  if (!content || !Array.isArray(content.ops)) {
    return content;
  }
  return {
    ...content,
    ops: content.ops.map((op) => {
      if (!op || !op.attributes || !op.attributes.size) {
        return op;
      }
      const mapped = normalizeSizeValue(op.attributes.size);
      const attrs = { ...op.attributes };
      if (mapped) {
        attrs.size = mapped;
      } else {
        delete attrs.size;
      }
      return { ...op, attributes: attrs };
    }),
  };
}

function ensureSizeWhitelist(sizePx) {
  const Size = Quill.import('attributors/style/size');
  const current = Array.isArray(Size.whitelist) ? Size.whitelist.slice() : [];
  if (!current.includes(sizePx)) {
    current.push(sizePx);
    // keep sorted numeric
    current.sort((a, b) => parseFloat(a) - parseFloat(b));
    Size.whitelist = current;
  }
}

function getCurrentRange() {
  if (!quill) {
    return null;
  }
  const sel = quill.getSelection();
  if (sel) {
    return sel;
  }
  if (savedRange) {
    return savedRange;
  }
  const len = quill.getLength();
  return { index: Math.max(0, len - 1), length: 0 };
}

function applyFontSize(sizePx, source = 'user') {
  if (!quill) {
    return;
  }
  const normalized = normalizeSizeValue(sizePx);
  if (!normalized) {
    return;
  }
  ensureSizeWhitelist(normalized);
  const range = getCurrentRange();
  if (!range) {
    return;
  }
  if (range.length === 0) {
    // set format for future typing / caret position
    quill.format('size', normalized, source);
  } else {
    quill.formatText(range.index, range.length, 'size', normalized, source);
  }
  // keep toolbar widgets in sync
  syncFontSizeControls(normalized);
  // restore focus so user can continue editing
  quill.focus();
  if (range.length > 0) {
    quill.setSelection(range.index, range.length, 'silent');
  }
}

function syncFontSizeControls(sizePx) {
  const normalized = normalizeSizeValue(sizePx) || '16px';
  const numberInput = document.getElementById('fontSizeNumber');
  if (numberInput && document.activeElement !== numberInput) {
    numberInput.value = String(parseInt(normalized, 10));
  }
  // Sync the Quill size picker display manually (Quill may not know dynamic values)
  const sizePicker = document.querySelector('#toolbar .ql-size.ql-picker');
  if (sizePicker) {
    const label = sizePicker.querySelector('.ql-picker-label');
    if (label) {
      label.setAttribute('data-value', normalized);
      // Quill sets data-label via CSS/content; also set attribute for clarity
      label.setAttribute('data-label', normalized);
    }
    sizePicker.querySelectorAll('.ql-picker-item').forEach((item) => {
      item.classList.toggle('ql-selected', item.getAttribute('data-value') === normalized);
    });
  }
}

function syncToolbarToSelection(range) {
  if (!quill || !range) {
    return;
  }
  const formats = quill.getFormat(range.index, range.length || 0);
  const size = normalizeSizeValue(formats.size) || '16px';
  syncFontSizeControls(size);
}

function readFileAsDataUrl(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = () => reject(reader.error || new Error('Failed to read file'));
    reader.readAsDataURL(file);
  });
}

function insertImageFromFile(file) {
  if (!file || !file.type || !file.type.startsWith('image/')) {
    return;
  }
  readFileAsDataUrl(file)
    .then((dataUrl) => {
      insertImageDataUrl(dataUrl);
    })
    .catch((err) => {
      console.error('Image insert failed:', err);
      setSaveStatus('Image insert failed', 'error');
    });
}

function insertImageDataUrl(dataUrl) {
  if (!quill || !dataUrl) {
    return;
  }
  const range = getCurrentRange() || { index: quill.getLength() - 1, length: 0 };
  quill.insertEmbed(range.index, 'image', dataUrl, 'user');
  quill.setSelection(range.index + 1, 0, 'silent');
  quill.focus();
  setTimeout(() => attachImageHandlers(), 0);
}

function setupImageDnD() {
  if (!quill) {
    return;
  }
  const root = quill.root;

  // Allow dropping image files into the editor
  root.addEventListener('dragover', (e) => {
    if (e.dataTransfer && Array.from(e.dataTransfer.types || []).includes('Files')) {
      e.preventDefault();
    }
  });
  root.addEventListener('drop', (e) => {
    if (!e.dataTransfer || !e.dataTransfer.files || !e.dataTransfer.files.length) {
      return;
    }
    const imageFiles = Array.from(e.dataTransfer.files).filter(
      (f) => f.type && f.type.startsWith('image/')
    );
    if (!imageFiles.length) {
      return;
    }
    e.preventDefault();
    e.stopPropagation();
    // place caret at drop point if possible
    const range = getRangeFromPoint(e.clientX, e.clientY);
    if (range) {
      quill.setSelection(range.index, 0, 'silent');
      savedRange = range;
    }
    imageFiles.forEach((f) => insertImageFromFile(f));
  });

  // Also handle paste of image files
  root.addEventListener('paste', (e) => {
    const items = e.clipboardData && e.clipboardData.items;
    if (!items) {
      return;
    }
    const imageItems = Array.from(items).filter((it) => it.type && it.type.indexOf('image/') === 0);
    if (!imageItems.length) {
      return;
    } // let Quill handle normal paste
    // If there is also text/html or text/plain, prefer normal paste; image-only paste handled here.
    const hasText = Array.from(items).some(
      (it) => it.type === 'text/plain' || it.type === 'text/html'
    );
    if (hasText) {
      return;
    }
    e.preventDefault();
    imageItems.forEach((it) => {
      const file = it.getAsFile();
      if (file) {
        insertImageFromFile(file);
      }
    });
  });
}

function getRangeFromPoint(x, y) {
  if (!quill || (!document.caretRangeFromPoint && !document.caretPositionFromPoint)) {
    return null;
  }
  let node;
  let offset = 0;
  if (document.caretRangeFromPoint) {
    const domRange = document.caretRangeFromPoint(x, y);
    if (!domRange) {
      return null;
    }
    node = domRange.startContainer;
    offset = domRange.startOffset;
  } else if (document.caretPositionFromPoint) {
    const pos = document.caretPositionFromPoint(x, y);
    if (!pos) {
      return null;
    }
    node = pos.offsetNode;
    offset = pos.offset;
  }
  if (!node) {
    return null;
  }
  // Walk up to find a blot node
  let el = node.nodeType === 3 ? node.parentNode : node;
  while (el && el !== quill.root && !el.__blot) {
    el = el.parentNode;
  }
  try {
    // Fallback: use Quill's find + index
    const blot = Quill.find(node, true);
    if (blot) {
      let index = quill.getIndex(blot);
      if (typeof index === 'number') {
        // approximate offset for text nodes
        if (node.nodeType === 3) {
          index += Math.min(offset, (node.textContent || '').length);
        }
        return { index, length: 0 };
      }
    }
  } catch (_) {
    /* ignore */
  }
  return null;
}

let selectedImage = null;
let imageResizeState = null;

function deselectImage() {
  if (selectedImage) {
    selectedImage.classList.remove('img-selected');
  }
  selectedImage = null;
  const overlay = document.getElementById('imageResizeOverlay');
  if (overlay) {
    overlay.style.display = 'none';
  }
}

function selectImage(img) {
  if (!img) {
    return;
  }
  if (selectedImage === img) {
    positionImageOverlay(img);
    return;
  }
  deselectImage();
  selectedImage = img;
  img.classList.add('img-selected');
  positionImageOverlay(img);
}

function positionImageOverlay(img) {
  const overlay = document.getElementById('imageResizeOverlay');
  if (!overlay || !img || !quill) {
    return;
  }
  const container = quill.root.parentElement; // .ql-container
  if (!container) {
    return;
  }
  const containerRect = container.getBoundingClientRect();
  const imgRect = img.getBoundingClientRect();
  overlay.style.display = 'block';
  overlay.style.left = imgRect.left - containerRect.left + container.scrollLeft + 'px';
  overlay.style.top = imgRect.top - containerRect.top + container.scrollTop + 'px';
  overlay.style.width = imgRect.width + 'px';
  overlay.style.height = imgRect.height + 'px';
}

function ensureImageOverlay() {
  let overlay = document.getElementById('imageResizeOverlay');
  if (overlay) {
    return overlay;
  }
  const editorShell = document.querySelector('.editor-shell');
  const editor = document.getElementById('editor');
  if (!editorShell || !editor) {
    return null;
  }

  overlay = document.createElement('div');
  overlay.id = 'imageResizeOverlay';
  overlay.className = 'image-resize-overlay';
  overlay.style.display = 'none';
  overlay.innerHTML = `
    <div class="img-handle img-handle-nw" data-handle="nw"></div>
    <div class="img-handle img-handle-ne" data-handle="ne"></div>
    <div class="img-handle img-handle-sw" data-handle="sw"></div>
    <div class="img-handle img-handle-se" data-handle="se"></div>
    <button type="button" class="img-delete-btn" id="imgDeleteBtn" title="Remove image">×</button>
    <div class="img-move-hint">drag to move</div>
  `;
  // position overlay relative to editor container
  const container = editor.closest('.ql-container') || editor;
  container.style.position = 'relative';
  container.appendChild(overlay);

  overlay.addEventListener('mousedown', (e) => {
    const handle = e.target.closest('[data-handle]');
    const delBtn = e.target.closest('#imgDeleteBtn');
    if (delBtn) {
      e.preventDefault();
      e.stopPropagation();
      deleteSelectedImage();
      return;
    }
    if (!handle || !selectedImage) {
      return;
    }
    e.preventDefault();
    e.stopPropagation();
    const rect = selectedImage.getBoundingClientRect();
    imageResizeState = {
      handle: handle.dataset.handle,
      startX: e.clientX,
      startY: e.clientY,
      startW: rect.width,
      startH: rect.height,
      aspect: rect.width / Math.max(1, rect.height),
    };
    document.addEventListener('mousemove', onImageResizeMove);
    document.addEventListener('mouseup', onImageResizeEnd);
  });

  // Clicking the overlay background starts a move (drag image within text)
  overlay.addEventListener('dragstart', (e) => e.preventDefault());

  return overlay;
}

function onImageResizeMove(e) {
  if (!imageResizeState || !selectedImage) {
    return;
  }
  const { handle, startX, startY, startW } = imageResizeState;
  let dx = e.clientX - startX;
  let dy = e.clientY - startY;
  // Use dominant axis; keep aspect ratio by using width only (height auto)
  if (handle === 'se' || handle === 'ne') {
    // right side
  } else {
    dx = -dx;
  }
  if (handle === 'sw' || handle === 'se') {
    // bottom side
  } else {
    dy = -dy;
  }
  const delta = Math.abs(dx) > Math.abs(dy) ? dx : dy;
  let newW = Math.max(40, startW + delta);
  // clamp to editor width
  const editor = document.getElementById('editor');
  if (editor) {
    const maxW = Math.max(80, editor.clientWidth - 40);
    if (newW > maxW) {
      newW = maxW;
    }
  }
  selectedImage.style.width = `${Math.round(newW)}px`;
  selectedImage.style.height = 'auto';
  selectedImage.setAttribute('width', String(Math.round(newW)));
  selectedImage.removeAttribute('height');
  positionImageOverlay(selectedImage);
}

function onImageResizeEnd() {
  document.removeEventListener('mousemove', onImageResizeMove);
  document.removeEventListener('mouseup', onImageResizeEnd);
  if (imageResizeState && selectedImage) {
    // Persist size into the blot's DOM attributes so Quill keeps it
    const w = Math.round(selectedImage.getBoundingClientRect().width);
    selectedImage.setAttribute('width', String(w));
    selectedImage.style.width = w + 'px';
    selectedImage.style.height = 'auto';
    // Trigger a Quill change so it saves
    // Force a no-op-ish user change by re-setting selection; better: emit text-change via API
    const range = getCurrentRange();
    if (range) {
      quill.setSelection(range.index, range.length, 'silent');
    }
    scheduleSave();
  }
  imageResizeState = null;
}

function deleteSelectedImage() {
  if (!quill || !selectedImage) {
    return;
  }
  try {
    const blot = Quill.find(selectedImage);
    if (blot) {
      const index = quill.getIndex(blot);
      quill.deleteText(index, 1, 'user');
      deselectImage();
      return;
    }
  } catch (e) {
    console.error('Image delete failed:', e);
  }
  // fallback
  selectedImage.remove();
  deselectImage();
  scheduleSave();
}

function attachImageHandlers() {
  if (!quill) {
    return;
  }
  ensureImageOverlay();
  const imgs = quill.root.querySelectorAll('img');
  imgs.forEach((img) => {
    if (img.__invisibleNotepadBound) {
      return;
    }
    img.__invisibleNotepadBound = true;
    img.style.cursor = 'pointer';
    img.setAttribute('draggable', 'true');

    img.addEventListener('click', (e) => {
      e.preventDefault();
      e.stopPropagation();
      selectImage(img);
    });

    // Drag to move within editor (reposition by drop point)
    img.addEventListener('dragstart', (e) => {
      selectImage(img);
      e.dataTransfer.effectAllowed = 'move';
      try {
        const blot = Quill.find(img);
        if (blot) {
          const index = quill.getIndex(blot);
          e.dataTransfer.setData('application/x-invisible-image-index', String(index));
          // also set plain text so external drops don't get confused
          e.dataTransfer.setData('text/plain', '');
        }
      } catch (_) {
        /* ignore */
      }
    });
  });
}

function setupImageMoveDrop() {
  if (!quill) {
    return;
  }
  const root = quill.root;
  root.addEventListener(
    'drop',
    (e) => {
      const idxStr =
        e.dataTransfer && e.dataTransfer.getData('application/x-invisible-image-index');
      if (idxStr === '' || idxStr === null || idxStr === undefined) {
        return;
      } // not an internal image move
      // if it's a file drop handled elsewhere, skip
      const fromIndex = parseInt(idxStr, 10);
      if (!Number.isFinite(fromIndex)) {
        return;
      }
      e.preventDefault();
      e.stopPropagation();

      const dropRange = getRangeFromPoint(e.clientX, e.clientY);
      let toIndex = dropRange ? dropRange.index : quill.getLength() - 1;

      try {
        // Get delta slice for the image embed
        const delta = quill.getContents(fromIndex, 1);
        if (!delta || !delta.ops || !delta.ops.length) {
          return;
        }
        const op = delta.ops[0];
        if (!op.insert || typeof op.insert !== 'object' || !op.insert.image) {
          return;
        }

        // Capture current size/style from the DOM image so we can preserve it.
        let srcW = null;
        let srcH = null;
        let srcStyleWidth = null;
        try {
          const [leaf] = quill.getLeaf(fromIndex);
          if (leaf && leaf.domNode && leaf.domNode.tagName === 'IMG') {
            srcW = leaf.domNode.getAttribute('width');
            srcH = leaf.domNode.getAttribute('height');
            srcStyleWidth = leaf.domNode.style.width || null;
          }
        } catch (_) {
          /* ignore */
        }

        // Adjust target index if removing before target
        if (toIndex > fromIndex) {
          toIndex -= 1;
        }
        if (toIndex < 0) {
          toIndex = 0;
        }

        quill.deleteText(fromIndex, 1, 'user');
        quill.insertEmbed(toIndex, 'image', op.insert.image, 'user');

        setTimeout(() => {
          attachImageHandlers();
          // try to re-select the moved image near toIndex and restore size
          try {
            const [newLeaf] = quill.getLeaf(toIndex);
            const img =
              newLeaf && newLeaf.domNode && newLeaf.domNode.tagName === 'IMG'
                ? newLeaf.domNode
                : null;
            if (img) {
              if (srcStyleWidth) {
                img.style.width = srcStyleWidth;
              }
              if (srcW) {
                img.setAttribute('width', srcW);
              }
              if (srcH) {
                img.setAttribute('height', srcH);
              }
              if (srcStyleWidth || srcW) {
                img.style.height = 'auto';
              }
              selectImage(img);
            }
          } catch (_) {
            /* ignore */
          }
          scheduleSave();
        }, 0);
      } catch (err) {
        console.error('Image move failed:', err);
      }
    },
    true
  ); // capture to intercept before other handlers
}

function insertTable() {
  if (!quill) {
    return;
  }
  const rowsRaw = window.prompt('Number of rows:', '3');
  if (rowsRaw === null) {
    return;
  }
  const colsRaw = window.prompt('Number of columns:', '3');
  if (colsRaw === null) {
    return;
  }
  const rows = Math.min(20, Math.max(1, parseInt(rowsRaw, 10) || 0));
  const cols = Math.min(10, Math.max(1, parseInt(colsRaw, 10) || 0));
  if (!rows || !cols) {
    return;
  }
  const table = quill.getModule('table');
  if (table && typeof table.insertTable === 'function') {
    table.insertTable(rows, cols);
    quill.focus();
    scheduleSave();
  } else {
    // Fallback: insert a basic HTML table
    const range = getCurrentRange() || { index: quill.getLength() - 1, length: 0 };
    let html = '<table><tbody>';
    for (let r = 0; r < rows; r++) {
      html += '<tr>';
      for (let c = 0; c < cols; c++) {
        html += r === 0 ? '<td><strong>Header</strong></td>' : '<td><br></td>';
      }
      html += '</tr>';
    }
    html += '</tbody></table><p><br></p>';
    quill.clipboard.dangerouslyPasteHTML(range.index, html, 'user');
    scheduleSave();
  }
}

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
    deselectImage();
    const safe =
      content && typeof content === 'object' && Array.isArray(content.ops)
        ? normalizeDeltaSizes(content)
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

  // Use style-based size so we can support arbitrary px values (including numeric input).
  const Size = Quill.import('attributors/style/size');
  Size.whitelist = FONT_SIZE_WHITELIST.slice();
  Quill.register(Size, true);

  const editor = new Quill('#editor', {
    theme: 'snow',
    placeholder: 'Write your talking points here...',
    modules: {
      toolbar: {
        container: '#toolbar',
        handlers: {
          // Override default link handler to preserve selection better
          link: function (value) {
            if (value) {
              const range = this.quill.getSelection();
              if (!range) {
                return;
              }
              if (range.length === 0) {
                const preview = window.prompt('Enter link URL:', 'https://');
                if (!preview) {
                  return;
                }
                this.quill.insertText(range.index, preview, { link: preview }, 'user');
                this.quill.setSelection(range.index + preview.length, 0, 'silent');
                return;
              }
              const href = window.prompt('Enter link URL:', 'https://');
              if (!href) {
                return;
              }
              this.quill.format('link', href, 'user');
            } else {
              this.quill.format('link', false, 'user');
            }
          },
        },
      },
      history: { delay: 1000, maxStack: 200, userOnly: true },
      table: true,
      clipboard: {
        // Keep pasted content but preserve formatting; Quill handles this well by default.
        // matchVisual can cause weird spacing; leave default.
      },
    },
  });

  // Track selection so toolbar actions can use it even if focus momentarily shifts.
  editor.on('selection-change', (range) => {
    if (range) {
      savedRange = range;
      syncToolbarToSelection(range);
    }
  });

  editor.on('text-change', (_delta, _old, source) => {
    if (isHydrating) {
      return;
    }
    if (source === 'user') {
      scheduleSave();
    }
    // Rebind image handlers when content changes (new images may appear)
    attachImageHandlers();
  });

  // Prevent toolbar mousedown from stealing focus/selection (main cause of "have to try multiple times").
  const toolbar = document.getElementById('toolbar');
  if (toolbar) {
    toolbar.addEventListener('mousedown', (e) => {
      const target = e.target;
      if (!target) {
        return;
      }
      // Allow the numeric font size input (and any explicit text/number inputs) to focus normally.
      if (target.closest('input[type="number"], input[type="text"], input[type="color"]')) {
        // but still save selection before focus moves
        const sel = editor.getSelection();
        if (sel) {
          savedRange = sel;
        }
        return;
      }
      // For selects, buttons, pickers: prevent focus steal.
      if (
        target.closest(
          'button, select, .ql-picker, .ql-picker-label, .ql-picker-item, .ql-color-picker, .ql-stroke, .ql-fill'
        )
      ) {
        e.preventDefault();
        // Ensure we keep a selection snapshot
        const sel = editor.getSelection();
        if (sel) {
          savedRange = sel;
        }
      }
    });

    // When a picker item is clicked, restore selection before Quill applies format.
    toolbar.addEventListener('click', (e) => {
      const pickerItem = e.target.closest('.ql-picker-item, button.ql-color, button.ql-background');
      if (pickerItem && savedRange) {
        // Quill's handlers will run after; ensure range is current.
        // If selection was lost, restore it.
        const current = editor.getSelection();
        if (!current && savedRange) {
          editor.setSelection(savedRange.index, savedRange.length, 'silent');
        }
      }
    });
  }

  // When the size dropdown changes (Quill's own picker), also sync numeric input.
  editor.on(Quill.events.EDITOR_CHANGE, (eventName, ...args) => {
    if (eventName === Quill.events.SELECTION_CHANGE) {
      const [range] = args;
      if (range) {
        syncToolbarToSelection(range);
      }
    }
  });

  // Plain-text paste: preserve current inline formats (so highlight/size/color "go with present change").
  // For rich HTML paste we keep source formatting (default Quill behavior).
  editor.clipboard.addMatcher(Node.TEXT_NODE, (node, delta) => {
    const sel = editor.getSelection();
    const formats = sel ? editor.getFormat(sel.index, sel.length || 0) : {};
    // Only apply when there are active inline formats and the delta is plain text inserts.
    const inlineKeys = [
      'bold',
      'italic',
      'underline',
      'strike',
      'color',
      'background',
      'size',
      'font',
      'code',
      'link',
    ];
    const active = {};
    inlineKeys.forEach((k) => {
      if (formats[k]) {
        active[k] = formats[k];
      }
    });
    if (Object.keys(active).length === 0) {
      return delta;
    }
    // Apply active formats to inserted text ops that don't already carry them
    if (delta && Array.isArray(delta.ops)) {
      delta.ops = delta.ops.map((op) => {
        if (typeof op.insert === 'string') {
          const attrs = { ...(op.attributes || {}) };
          inlineKeys.forEach((k) => {
            if (active[k] && (attrs[k] === null || attrs[k] === undefined)) {
              attrs[k] = active[k];
            }
          });
          return { ...op, attributes: Object.keys(attrs).length ? attrs : op.attributes };
        }
        return op;
      });
    }
    return delta;
  });

  // Setup image interactions
  setupImageDnD();
  setupImageMoveDrop();
  ensureImageOverlay();
  attachImageHandlers();

  // Deselect image when clicking elsewhere in editor
  editor.root.addEventListener('click', (e) => {
    const img = e.target.closest('img');
    if (!img) {
      deselectImage();
    }
  });
  // Reposition overlay on scroll/resize
  editor.root.addEventListener('scroll', () => {
    if (selectedImage) {
      positionImageOverlay(selectedImage);
    }
  });
  window.addEventListener('resize', () => {
    if (selectedImage) {
      positionImageOverlay(selectedImage);
    }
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
      const raw = active ? active.content : { ops: [{ insert: '\n' }] };
      const content = normalizeDeltaSizes(raw);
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

  // --- Font size (numeric) ---
  const fontSizeNumber = document.getElementById('fontSizeNumber');
  if (fontSizeNumber) {
    const commitFontSize = () => {
      const sizePx = `${clampFontSize(fontSizeNumber.value)}px`;
      fontSizeNumber.value = String(parseInt(sizePx, 10));
      // restore selection before applying
      if (savedRange) {
        const current = quill && quill.getSelection();
        if (!current) {
          quill.setSelection(savedRange.index, savedRange.length, 'silent');
        }
      }
      applyFontSize(sizePx, 'user');
    };
    fontSizeNumber.addEventListener('change', commitFontSize);
    fontSizeNumber.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        e.preventDefault();
        commitFontSize();
      }
    });
    // Prevent editor from losing track when interacting
    fontSizeNumber.addEventListener('focus', () => {
      if (quill) {
        const sel = quill.getSelection();
        if (sel) {
          savedRange = sel;
        }
      }
    });
  }

  // Sync numeric input when Quill's size picker is used
  // (Quill emits selection-change/text-change; we also listen for toolbar format changes)
  const sizeSelect = document.querySelector('#toolbar .ql-size');
  if (sizeSelect) {
    sizeSelect.addEventListener('change', () => {
      // after Quill applies it, sync the numeric box
      setTimeout(() => {
        if (!quill) {
          return;
        }
        const range = getCurrentRange();
        if (!range) {
          return;
        }
        const fmt = quill.getFormat(range.index, range.length || 0);
        syncFontSizeControls(fmt.size);
      }, 0);
    });
  }

  // --- Table insert ---
  const insertTableBtn = document.getElementById('insertTableBtn');
  if (insertTableBtn) {
    insertTableBtn.addEventListener('click', (e) => {
      e.preventDefault();
      insertTable();
    });
  }

  // --- Image insert ---
  const insertImageBtn = document.getElementById('insertImageBtn');
  const imageFileInput = document.getElementById('imageFileInput');
  if (insertImageBtn && imageFileInput) {
    insertImageBtn.addEventListener('click', (e) => {
      e.preventDefault();
      // Save selection before dialog steals focus
      if (quill) {
        const sel = quill.getSelection();
        if (sel) {
          savedRange = sel;
        }
      }
      imageFileInput.value = '';
      imageFileInput.click();
    });
    imageFileInput.addEventListener('change', () => {
      const file = imageFileInput.files && imageFileInput.files[0];
      if (file) {
        insertImageFromFile(file);
      }
      imageFileInput.value = '';
    });
  }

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
