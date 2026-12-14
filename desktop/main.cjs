const { app, BrowserWindow, shell } = require('electron');
const path = require('node:path');
const { pathToFileURL } = require('node:url');

app.commandLine.appendSwitch('enable-webgl');
app.commandLine.appendSwitch('enable-gpu-rasterization');
app.commandLine.appendSwitch('force_high_performance_gpu');
app.commandLine.appendSwitch('high-dpi-support', '1');

// The Windows CI smoke test uses a deterministic software WebGL device. This
// validates packaged startup without pretending the hosted runner is a GPU benchmark.
if (process.env.TNR_CI_SOFTWARE_RENDERER === '1') {
  app.commandLine.appendSwitch('use-gl', 'angle');
  app.commandLine.appendSwitch('use-angle', 'swiftshader');
  app.commandLine.appendSwitch('enable-unsafe-swiftshader');
  app.commandLine.appendSwitch('disable-gpu-sandbox');
}

app.setAppUserModelId('com.tokyonightrun.desktop');

let mainWindow;

function isPackagedGameUrl(value) {
  try {
    const candidate = new URL(value);
    const expected = pathToFileURL(path.join(__dirname, '..', 'dist', 'index.html'));
    return candidate.protocol === 'file:' && candidate.href === expected.href;
  } catch {
    return false;
  }
}

function createMainWindow() {
  mainWindow = new BrowserWindow({
    width: 1600,
    height: 900,
    minWidth: 1100,
    minHeight: 700,
    show: false,
    backgroundColor: '#050914',
    autoHideMenuBar: true,
    title: 'TOKYO NIGHT RUN',
    webPreferences: {
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      webgl: true,
      spellcheck: false
    }
  });

  mainWindow.removeMenu();
  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    if (url.startsWith('https://') || url.startsWith('mailto:')) {
      void shell.openExternal(url);
    }
    return { action: 'deny' };
  });
  mainWindow.webContents.on('will-navigate', (event, url) => {
    if (!isPackagedGameUrl(url)) event.preventDefault();
  });
  mainWindow.once('ready-to-show', () => mainWindow?.show());
  mainWindow.on('closed', () => { mainWindow = null; });

  const entry = path.join(__dirname, '..', 'dist', 'index.html');
  void mainWindow.loadFile(entry);
}

app.whenReady().then(() => {
  createMainWindow();
  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createMainWindow();
  });
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});

process.on('uncaughtException', error => {
  console.error('[Tokyo Night Run desktop main-process exception]', error);
});
process.on('unhandledRejection', reason => {
  console.error('[Tokyo Night Run desktop main-process rejection]', reason);
});
