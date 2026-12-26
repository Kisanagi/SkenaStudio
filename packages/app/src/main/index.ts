import { join } from 'node:path';
import { app, BrowserWindow } from 'electron';
import { initCrashHandling } from './crash-reporter.js';
import { resolveAppIconPath } from './icon.js';
import { getTitleBarOverlay, registerIpcHandlers } from './ipc.js';
import { installApplicationMenu } from './menu.js';
import { isAllowedWindowNavigation } from './security-utils.js';
import { loadSettings } from './settings.js';
import { initAutoUpdater } from './updater.js';

initCrashHandling();

let mainWindow: BrowserWindow | null = null;

function createMainWindow(theme: 'dark' | 'light'): BrowserWindow {
  const iconPath = resolveAppIconPath();
  const isMac = process.platform === 'darwin';
  const win = new BrowserWindow({
    width: 1360,
    height: 860,
    minWidth: 960,
    minHeight: 640,
    title: 'Skena IDE',
    backgroundColor: theme === 'light' ? '#f3f4f6' : '#0f1117',
    autoHideMenuBar: true,
    titleBarStyle: isMac ? 'hiddenInset' : 'hidden',
    ...(!isMac ? { titleBarOverlay: getTitleBarOverlay(theme) } : {}),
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

app.whenReady().then(async () => {
  initAutoUpdater();
  const { cleanup } = registerIpcHandlers(() => mainWindow);
  installApplicationMenu(() => mainWindow);
  const { theme } = await loadSettings();
  createMainWindow(theme);

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      void loadSettings().then((s) => createMainWindow(s.theme));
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
