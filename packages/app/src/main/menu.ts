import {
  app,
  BrowserWindow,
  dialog,
  Menu,
  nativeImage,
  type MenuItemConstructorOptions,
} from 'electron';
import { IpcChannels } from '../shared/channels.js';
import type { MenuAction } from '../shared/ipc.js';
import { resolveAppIconPath } from './icon.js';
import { checkForAppUpdates } from './updater.js';

export function installApplicationMenu(getMainWindow: () => BrowserWindow | null): void {
  const sendAction = (action: MenuAction) => {
    const win = getMainWindow();
    if (win && !win.isDestroyed()) {
      win.webContents.send(IpcChannels.EVENT_MENU_ACTION, action);
    }
  };

  const template: MenuItemConstructorOptions[] = [
    {
      label: '&File',
      submenu: [
        {
          label: 'New / Open Project…',
          accelerator: 'CmdOrCtrl+O',
          click: () => sendAction('file:openProject'),
        },
        {
          label: 'New',
          submenu: [
            {
              label: 'Test Case',
              accelerator: 'CmdOrCtrl+Shift+T',
              click: () => sendAction('file:newTestCase'),
            },
            { label: 'Test Object', click: () => sendAction('file:newObject') },
            { label: 'API Request', click: () => sendAction('file:newApi') },
            { label: 'Test Suite', click: () => sendAction('file:newSuite') },
            { label: 'Test Suite Collection', click: () => sendAction('file:newCollection') },
            { label: 'Test Data (CSV)', click: () => sendAction('file:newDataFile') },
            { label: 'Profile', click: () => sendAction('file:newProfile') },
            { type: 'separator' },
            { label: 'Custom Keyword (.ts)', click: () => sendAction('file:newKeyword') },
            { label: 'Test Listener (.ts)', click: () => sendAction('file:newListener') },
          ],
        },
        { type: 'separator' },
        {
          label: 'Save',
          accelerator: 'CmdOrCtrl+S',
          click: () => sendAction('file:save'),
        },
        {
          label: 'Save All',
          accelerator: 'CmdOrCtrl+Shift+S',
          click: () => sendAction('file:saveAll'),
        },
        {
          label: 'Close Active Tab',
          accelerator: 'CmdOrCtrl+W',
          click: () => sendAction('file:closeTab'),
        },
        { type: 'separator' },
        {
          label: 'Refresh Project Explorer',
          accelerator: 'CmdOrCtrl+R',
          click: () => sendAction('file:refresh'),
        },
        {
          label: 'Settings…',
          accelerator: 'CmdOrCtrl+,',
          click: () => sendAction('file:settings'),
        },
        { type: 'separator' },
        { role: 'quit', label: 'Exit' },
      ],
    },
    {
      label: '&Edit',
      submenu: [
        { label: 'Undo', accelerator: 'CmdOrCtrl+Z', click: () => sendAction('edit:undo') },
        { label: 'Redo', accelerator: 'CmdOrCtrl+Y', click: () => sendAction('edit:redo') },
        { type: 'separator' },
        {
          label: 'Find in Project…',
          accelerator: 'CmdOrCtrl+Shift+F',
          click: () => sendAction('edit:find'),
        },
        { type: 'separator' },
        { role: 'cut' },
        { role: 'copy' },
        { role: 'paste' },
        { role: 'selectAll' },
      ],
    },
    {
      label: '&Run',
      submenu: [
        {
          label: 'Run Active Test Suite',
          accelerator: 'F5',
          click: () => sendAction('run:start'),
        },
        {
          label: 'Run Active Test Case',
          accelerator: 'CmdOrCtrl+F5',
          click: () => sendAction('run:startCase'),
        },
        {
          label: 'Debug Active Test Case',
          accelerator: 'CmdOrCtrl+Shift+F5',
          click: () => sendAction('run:debugCase'),
        },
        { type: 'separator' },
        {
          label: 'Pause',
          accelerator: 'F6',
          click: () => sendAction('run:debugPause'),
        },
        {
          label: 'Continue / Resume',
          accelerator: 'F8',
          click: () => sendAction('run:debugResume'),
        },
        {
          label: 'Step Over',
          accelerator: 'F10',
          click: () => sendAction('run:debugStepOver'),
        },
        { type: 'separator' },
        {
          label: 'Stop Execution',
          accelerator: 'Shift+F5',
          click: () => sendAction('run:stop'),
        },
      ],
    },
    {
      label: '&Tools',
      submenu: [
        {
          label: 'Web Recorder',
          accelerator: 'CmdOrCtrl+Shift+R',
          click: () => sendAction('tools:recorder'),
        },
        { label: 'Web Spy (Element Inspector)', click: () => sendAction('tools:spy') },
        { label: 'AI Test Generator', click: () => sendAction('tools:ai') },
        { type: 'separator' },
        { label: 'Mobile Device Manager & Spy', click: () => sendAction('tools:mobile') },
        {
          label: 'Desktop Inspector (Windows/macOS/Linux)',
          click: () => sendAction('tools:desktop'),
        },
        { type: 'separator' },
        { label: 'Analytics & Flaky Dashboard', click: () => sendAction('tools:analytics') },
        { label: 'Plugins & Marketplace', click: () => sendAction('tools:plugins') },
        { type: 'separator' },
        { label: 'Git Source Control', click: () => sendAction('tools:git') },
      ],
    },
    {
      label: '&View',
      submenu: [
        { role: 'resetZoom' },
        { role: 'zoomIn' },
        { role: 'zoomOut' },
        { type: 'separator' },
        { role: 'togglefullscreen' },
        { type: 'separator' },
        { role: 'toggleDevTools', accelerator: 'F12' },
      ],
    },
    {
      label: '&Help',
      submenu: [
        {
          label: 'Check for Updates…',
          click: async () => {
            const res = await checkForAppUpdates();
            const win = getMainWindow();
            if (win && !win.isDestroyed()) {
              await dialog.showMessageBox(win, {
                type: 'info',
                title: 'Skena Updates',
                message: res.message,
              });
            }
          },
        },
        { type: 'separator' },
        {
          label: 'About Skena',
          click: async () => {
            const win = getMainWindow();
            const detail = [
              `Version: ${app.getVersion()}`,
              `Electron: ${process.versions.electron}`,
              `Node.js: ${process.versions.node}`,
              'Engines: Web (Playwright), API (REST/SOAP), Mobile (Appium), Windows Desktop (UIA)',
            ].join('\n');
            if (win && !win.isDestroyed()) {
              const iconPath = resolveAppIconPath();
              const icon = iconPath ? nativeImage.createFromPath(iconPath) : undefined;
              await dialog.showMessageBox(win, {
                type: 'info',
                title: 'About Skena',
                message: 'Skena IDE',
                detail,
                ...(icon && !icon.isEmpty() ? { icon } : {}),
              });
            }
          },
        },
      ],
    },
  ];

  Menu.setApplicationMenu(Menu.buildFromTemplate(template));
}
