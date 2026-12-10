const { app, BrowserWindow, dialog } = require('electron');
const path = require('node:path');

app.setAppUserModelId('com.tokyonightrun.desktop');

// Keep Chromium's normal GPU selection. Do not force software rendering or
// bypass the GPU blocklist; either can make WebGL less stable on real PCs.
app.commandLine.appendSwitch('enable-gpu-rasterization');
app.commandLine.appendSwitch('enable-zero-copy');
app.commandLine.appendSwitch('disable-renderer-backgrounding');
app.commandLine.appendSwitch('disable-background-timer-throttling');

let mainWindow = null;
let crashDialogOpen = false;

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1600,
    height: 900,
    minWidth: 960,
    minHeight: 600,
    show: false,
    backgroundColor: '#080d17',
    autoHideMenuBar: true,
    title: 'Tokyo Night Run',
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      webSecurity: true,
      backgroundThrottling: false
    }
  });

  mainWindow.once('ready-to-show', () => mainWindow?.show());
  mainWindow.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  mainWindow.webContents.on('render-process-gone', (_event, details) => {
    if (crashDialogOpen) return;
    crashDialogOpen = true;
    dialog.showMessageBox(mainWindow, {
      type: 'error',
      title: 'Tokyo Night Run stopped',
      message: 'The game renderer stopped unexpectedly.',
      detail: `Reason: ${details.reason || 'unknown'}${details.exitCode !== undefined ? ` (exit ${details.exitCode})` : ''}. Restart the game after closing this message.`,
      buttons: ['OK']
    }).finally(() => { crashDialogOpen = false; });
  });
  mainWindow.on('closed', () => { mainWindow = null; });
  mainWindow.loadFile(path.join(__dirname, '..', 'dist', 'index.html'));
}

app.whenReady().then(() => {
  createWindow();
  app.on('activate', () => { if (BrowserWindow.getAllWindows().length === 0) createWindow(); });
});
app.on('window-all-closed', () => { if (process.platform !== 'darwin') app.quit(); });
app.on('child-process-gone', (_event, details) => {
  if (details.type === 'GPU' || details.type === 'Utility') {
    console.error('Tokyo Night Run child process exited:', details.type, details.reason, details.exitCode);
  }
});
