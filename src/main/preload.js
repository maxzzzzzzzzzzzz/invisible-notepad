const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('api', {
  // Notes / tabs
  loadNotes: () => ipcRenderer.invoke('notes:load'),
  saveTab: (payload) => ipcRenderer.invoke('notes:saveTab', payload),
  createTab: (payload) => ipcRenderer.invoke('notes:createTab', payload),
  duplicateTab: (payload) => ipcRenderer.invoke('notes:duplicateTab', payload),
  deleteTab: (payload) => ipcRenderer.invoke('notes:deleteTab', payload),
  restoreTab: (payload) => ipcRenderer.invoke('notes:restoreTab', payload),
  reorderTabs: (payload) => ipcRenderer.invoke('notes:reorderTabs', payload),
  renameTab: (payload) => ipcRenderer.invoke('notes:renameTab', payload),
  setActiveTab: (payload) => ipcRenderer.invoke('notes:setActive', payload),
  exportActive: (payload) => ipcRenderer.invoke('notes:exportActive', payload),
  exportAllJson: () => ipcRenderer.invoke('notes:exportAllJson'),
  importNotes: () => ipcRenderer.invoke('notes:import'),

  // Legacy (kept for safety)
  loadNote: () => ipcRenderer.invoke('note:load'),
  saveNote: (content) => ipcRenderer.invoke('note:save', content),

  // Backup
  backupCreate: () => ipcRenderer.invoke('backup:create'),
  backupList: () => ipcRenderer.invoke('backup:list'),
  backupRestore: (payload) => ipcRenderer.invoke('backup:restore', payload),
  backupOpenFolder: () => ipcRenderer.invoke('backup:openFolder'),

  // Settings / window
  getSettings: () => ipcRenderer.invoke('settings:get'),
  setSettings: (patch) => ipcRenderer.invoke('settings:set', patch),
  setAlwaysOnTop: (value) => ipcRenderer.invoke('window:setAlwaysOnTop', value),
  setContentProtection: (value) => ipcRenderer.invoke('window:setContentProtection', value),
  setOpacity: (value) => ipcRenderer.invoke('window:setOpacity', value),
  setMiniMode: (enabled) => ipcRenderer.invoke('window:setMiniMode', enabled),
  hideWindow: () => ipcRenderer.invoke('window:hide'),
  getAppInfo: () => ipcRenderer.invoke('app:getInfo'),
  onSettingsChanged: (callback) => {
    const listener = (_event, settings) => callback(settings);
    ipcRenderer.on('settings:changed', listener);
    return () => ipcRenderer.removeListener('settings:changed', listener);
  },
});
