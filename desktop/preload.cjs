const { contextBridge } = require('electron');

// Deliberately expose no Node APIs to the game renderer.
contextBridge.exposeInMainWorld('tnrDesktop', Object.freeze({
  platform: process.platform,
  desktop: true
}));
