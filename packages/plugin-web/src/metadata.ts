export interface WebKeywordMeta {
  name: string;
  category: 'navigation' | 'action' | 'verification' | 'utility';
  description: string;
  argNames: string[];
}

export const webKeywordMetadata: WebKeywordMeta[] = [
  {
    name: 'openBrowser',
    category: 'navigation',
    description: 'Launch browser and optionally navigate to a URL',
    argNames: ['url'],
  },
  {
    name: 'navigateTo',
    category: 'navigation',
    description: 'Navigate active page to a URL',
    argNames: ['url'],
  },
  {
    name: 'closeBrowser',
    category: 'navigation',
    description: 'Close the active browser session',
    argNames: [],
  },
  {
    name: 'refresh',
    category: 'navigation',
    description: 'Reload the current page',
    argNames: [],
  },
  {
    name: 'back',
    category: 'navigation',
    description: 'Navigate back in browser history',
    argNames: [],
  },
  {
    name: 'click',
    category: 'action',
    description: 'Click an element',
    argNames: ['objectId', 'selector'],
  },
  {
    name: 'doubleClick',
    category: 'action',
    description: 'Double-click an element',
    argNames: ['objectId', 'selector'],
  },
  {
    name: 'setText',
    category: 'action',
    description: 'Fill text into an input element',
    argNames: ['objectId', 'selector', 'text', 'clear'],
  },
  {
    name: 'sendKeys',
    category: 'action',
    description: 'Press a keyboard key on an element',
    argNames: ['objectId', 'selector', 'keys'],
  },
  {
    name: 'selectOption',
    category: 'action',
    description: 'Select an option in a <select> element',
    argNames: ['objectId', 'selector', 'value', 'label', 'index'],
  },
  {
    name: 'check',
    category: 'action',
    description: 'Check a checkbox or radio button',
    argNames: ['objectId', 'selector'],
  },
  {
    name: 'uncheck',
    category: 'action',
    description: 'Uncheck a checkbox',
    argNames: ['objectId', 'selector'],
  },
  {
    name: 'hover',
    category: 'action',
    description: 'Hover pointer over an element',
    argNames: ['objectId', 'selector'],
  },
  {
    name: 'uploadFile',
    category: 'action',
    description: 'Upload a file to an <input type="file"> element',
    argNames: ['objectId', 'selector', 'filePath'],
  },
  {
    name: 'verifyElementPresent',
    category: 'verification',
    description: 'Verify an element exists in the DOM',
    argNames: ['objectId', 'selector', 'timeoutMs'],
  },
  {
    name: 'verifyElementVisible',
    category: 'verification',
    description: 'Verify an element is visible',
    argNames: ['objectId', 'selector', 'timeoutMs'],
  },
  {
    name: 'verifyText',
    category: 'verification',
    description: 'Verify the text content of an element matches expected text',
    argNames: ['objectId', 'selector', 'expected', 'exact', 'timeoutMs'],
  },
  {
    name: 'verifyUrl',
    category: 'verification',
    description: 'Verify current page URL matches expected value',
    argNames: ['expected', 'contains'],
  },
  {
    name: 'verifyAttribute',
    category: 'verification',
    description: 'Verify an element attribute equals expected value',
    argNames: ['objectId', 'selector', 'attribute', 'expected'],
  },
  {
    name: 'waitForElementVisible',
    category: 'verification',
    description: 'Wait until an element becomes visible',
    argNames: ['objectId', 'selector', 'timeoutMs'],
  },
  {
    name: 'waitForElementPresent',
    category: 'verification',
    description: 'Wait until an element is attached in DOM',
    argNames: ['objectId', 'selector', 'timeoutMs'],
  },
  {
    name: 'takeScreenshot',
    category: 'utility',
    description: 'Capture a screenshot of the current page',
    argNames: ['fileName', 'fullPage'],
  },
  {
    name: 'delay',
    category: 'utility',
    description: 'Wait for a fixed number of milliseconds',
    argNames: ['ms'],
  },
  {
    name: 'executeJS',
    category: 'utility',
    description: 'Execute a JavaScript expression in the page context',
    argNames: ['script'],
  },
  {
    name: 'switchFrame',
    category: 'utility',
    description: 'Switch active frame locator (pass null to return to main frame)',
    argNames: ['selector'],
  },
  {
    name: 'switchTab',
    category: 'utility',
    description: 'Switch active browser tab by 0-based index',
    argNames: ['index'],
  },
  {
    name: 'handleAlert',
    category: 'utility',
    description: 'Configure how the next browser dialog (alert/confirm/prompt) is handled',
    argNames: ['action', 'promptText'],
  },
  {
    name: 'verifyVisualSnapshot',
    category: 'verification',
    description: 'Compare page/element screenshot against baseline PNG in Visual Baselines/',
    argNames: ['name', 'objectId', 'selector', 'fullPage', 'threshold', 'updateBaseline'],
  },
  {
    name: 'mockNetwork',
    category: 'utility',
    description: 'Intercept matching browser network requests and fulfill with mock response',
    argNames: ['urlPattern', 'status', 'body', 'contentType', 'headers'],
  },
  {
    name: 'clearNetworkMocks',
    category: 'utility',
    description: 'Clear active network request mocks registered by mockNetwork',
    argNames: ['urlPattern'],
  },
  {
    name: 'waitForNetworkRequest',
    category: 'verification',
    description: 'Wait for a network response matching urlContains and optionally save it',
    argNames: ['urlContains', 'method', 'status', 'timeoutMs', 'saveAs'],
  },
  {
    name: 'getNetworkLog',
    category: 'utility',
    description: 'Save captured browser HTTP responses from this session into a variable',
    argNames: ['urlContains', 'saveAs'],
  },
];
