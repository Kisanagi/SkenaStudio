export interface DesktopKeywordMeta {
  name: string;
  category: 'action' | 'verification' | 'utility';
  description: string;
  argNames: string[];
}

export const desktopKeywordMetadata: DesktopKeywordMeta[] = [
  {
    name: 'launchWindowsApp',
    category: 'action',
    description: 'Launch a native Windows desktop application via UI Automation sidecar',
    argNames: ['appPath', 'arguments', 'windowTitleContains', 'timeoutMs'],
  },
  {
    name: 'attachWindowsApp',
    category: 'action',
    description: 'Attach to an already running Windows desktop application window',
    argNames: ['windowTitleContains', 'pid', 'timeoutMs'],
  },
  {
    name: 'desktopClick',
    category: 'action',
    description: 'Click or invoke a native Windows UI Automation control',
    argNames: ['objectId', 'automationId', 'name', 'controlType'],
  },
  {
    name: 'desktopSetText',
    category: 'action',
    description: 'Enter text into a native Windows UI Automation control',
    argNames: ['objectId', 'automationId', 'name', 'controlType', 'text'],
  },
  {
    name: 'desktopVerifyText',
    category: 'verification',
    description: 'Verify text of a native Windows UI Automation control',
    argNames: ['objectId', 'automationId', 'name', 'controlType', 'expected', 'exact'],
  },
  {
    name: 'desktopInspectTree',
    category: 'utility',
    description: 'Inspect the UI Automation element tree of the active Windows application',
    argNames: ['maxNodes'],
  },
  {
    name: 'closeWindowsApp',
    category: 'action',
    description: 'Close the active desktop application and platform agent',
    argNames: [],
  },
  {
    name: 'launchDesktopApp',
    category: 'action',
    description:
      'Launch a native desktop app across Windows (UIA), macOS (AX), and Linux (AT-SPI2)',
    argNames: ['appPath', 'arguments', 'windowTitleContains', 'timeoutMs'],
  },
  {
    name: 'attachDesktopApp',
    category: 'action',
    description: 'Attach to an already running desktop app across Windows, macOS, and Linux',
    argNames: ['windowTitleContains', 'pid', 'timeoutMs'],
  },
];
