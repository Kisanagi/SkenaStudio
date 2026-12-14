import { join } from 'node:path';
import { app, BrowserWindow } from 'electron';
import { initCrashHandling } from './crash-reporter.js';
import { resolveAppIconPath } from './icon.js';
import { registerIpcHandlers } from './ipc.js';
import { installApplicationMenu } from './menu.js';
import { isAllowedWindowNavigation } from './security-utils.js';
import { initAutoUpdater } from './updater.js';

initCrashHandling();

let mainWindow: BrowserWindow | null = null;

function createMainWindow(): BrowserWindow {
  const iconPath = resolveAppIconPath();
  const win = new BrowserWindow({
    width: 1360,
    height: 860,
    minWidth: 960,
    minHeight: 640,
    title: 'Skena IDE',
    ...(iconPath ? { icon: iconPath } : {}),
    webPreferences: {
      preload: join(__dirname, '../preload/index.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      webviewTag: false,
    },
  });

  const devServerUrl = process.env['ELECTRON_RENDERER_URL'];
  const allowedDevOrigin = devServerUrl ? new URL(devServerUrl).origin : null;
  const prodIndexHtmlPath = join(__dirname, '../renderer/index.html');

  // Block any popup windows or untrusted top-level navigations from acquiring preload access.
  win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  win.webContents.on('will-attach-webview', (event) => {
    event.preventDefault();
  });
  win.webContents.on('will-navigate', (event, navigationUrl) => {
    if (!isAllowedWindowNavigation(navigationUrl, allowedDevOrigin, prodIndexHtmlPath)) {
      event.preventDefault();
    }
  });

  if (devServerUrl) {
    void win.loadURL(devServerUrl);
  } else {
    void win.loadFile(prodIndexHtmlPath);
  }

  win.on('closed', () => {
    mainWindow = null;
  });

  mainWindow = win;
  return win;
}

app.whenReady().then(() => {
  initAutoUpdater();
  const { cleanup } = registerIpcHandlers(() => mainWindow);
  installApplicationMenu(() => mainWindow);
  createMainWindow();

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      createMainWindow();
    }
  });

  app.on('before-quit', () => {
    cleanup();
  });
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit();
  }
});
