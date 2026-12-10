const { app, BrowserWindow, dialog } = require('electron');
const fs = require('node:fs');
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
const gpuReportPath = path.join(app.getPath('userData'), 'gpu-diagnostics.json');

function writeGpuReport(report) {
  try {
    fs.mkdirSync(path.dirname(gpuReportPath), { recursive: true });
    fs.writeFileSync(gpuReportPath, JSON.stringify(report, null, 2));
    console.info('Tokyo Night Run GPU diagnostics saved:', gpuReportPath);
  } catch (error) {
    console.error('Could not save GPU diagnostics:', error);
  }
}

async function collectGpuDiagnostics() {
  const report = {
    capturedAt: new Date().toISOString(),
    electron: process.versions.electron,
    chromium: process.versions.chrome,
    platform: process.platform,
    architecture: process.arch,
    featureStatus: app.getGPUFeatureStatus(),
    gpuInfo: null,
    gpuInfoError: null
  };
  try {
    report.gpuInfo = await app.getGPUInfo('complete');
  } catch (error) {
    report.gpuInfoError = error?.message || String(error);
  }
  writeGpuReport(report);
  if (mainWindow && !mainWindow.isDestroyed()) {
    const serialized = JSON.stringify(report);
    mainWindow.webContents.executeJavaScript(
      'Object.defineProperty(window, "tnrDesktopGpu", { value: ' + serialized + ', configurable: true });' +
      'console.info("Tokyo Night Run desktop GPU report", window.tnrDesktopGpu);'
    ).catch(error => console.error('Could not publish GPU diagnostics:', error));
  }
}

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
  mainWindow.webContents.on('dom-ready', () => { collectGpuDiagnostics().catch(console.error); });
  mainWindow.webContents.on('render-process-gone', (_event, details) => {
    if (crashDialogOpen) return;
    crashDialogOpen = true;
    const crashReport = {
      capturedAt: new Date().toISOString(),
      type: 'renderer',
      reason: details.reason || 'unknown',
      exitCode: details.exitCode ?? null
    };
    try {
      fs.appendFileSync(gpuReportPath, '\n' + JSON.stringify(crashReport, null, 2) + '\n');
    } catch (error) {
      console.error('Could not append renderer crash report:', error);
    }
    dialog.showMessageBox(mainWindow, {
      type: 'error',
      title: 'Tokyo Night Run stopped',
      message: 'The game renderer stopped unexpectedly.',
      detail: `Reason: ${details.reason || 'unknown'}${details.exitCode !== undefined ? ` (exit ${details.exitCode})` : ''}. Diagnostics: ${gpuReportPath}`,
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
    const report = {
      capturedAt: new Date().toISOString(),
      type: 'child-process',
      processType: details.type,
      reason: details.reason || 'unknown',
      exitCode: details.exitCode ?? null
    };
    try {
      fs.appendFileSync(gpuReportPath, '\n' + JSON.stringify(report, null, 2) + '\n');
    } catch (error) {
      console.error('Could not append GPU process report:', error);
    }
    console.error('Tokyo Night Run child process exited:', details.type, details.reason, details.exitCode);
  }
});
