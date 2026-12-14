export interface MobileKeywordMeta {
  name: string;
  category: 'action' | 'verification' | 'utility';
  description: string;
  argNames: string[];
}

export const mobileKeywordMetadata: MobileKeywordMeta[] = [
  {
    name: 'startApplication',
    category: 'action',
    description: 'Start a mobile app session via Appium (Android/iOS)',
    argNames: [
      'serverUrl',
      'platformName',
      'deviceName',
      'app',
      'appPackage',
      'appActivity',
      'bundleId',
      'platformVersion',
      'udid',
      'automationName',
    ],
  },
  {
    name: 'tap',
    category: 'action',
    description: 'Tap a mobile UI element',
    argNames: ['objectId', 'using', 'value'],
  },
  {
    name: 'mobileSetText',
    category: 'action',
    description: 'Enter text into a mobile input element',
    argNames: ['objectId', 'using', 'value', 'text'],
  },
  {
    name: 'swipe',
    category: 'action',
    description: 'Perform a touch swipe gesture between two screen coordinates',
    argNames: ['startX', 'startY', 'endX', 'endY', 'durationMs'],
  },
  {
    name: 'pressBack',
    category: 'action',
    description: 'Press the device Back button',
    argNames: [],
  },
  {
    name: 'mobileVerifyText',
    category: 'verification',
    description: 'Verify text of a mobile UI element',
    argNames: ['objectId', 'using', 'value', 'expected', 'exact'],
  },
  {
    name: 'mobileVerifyElementVisible',
    category: 'verification',
    description: 'Verify a mobile UI element is displayed',
    argNames: ['objectId', 'using', 'value'],
  },
  {
    name: 'mobileTakeScreenshot',
    category: 'utility',
    description: 'Capture screenshot of the mobile device screen',
    argNames: ['fileName'],
  },
  {
    name: 'closeApplication',
    category: 'action',
    description: 'Close the active Appium mobile session',
    argNames: [],
  },
];
