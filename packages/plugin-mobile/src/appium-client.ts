const ELEMENT_KEY_W3C = 'element-6066-11e4-a52e-4f735466cecf';
const DEFAULT_SWIPE_DURATION_MS = 350;

export interface AppiumCapabilities {
  platformName: 'Android' | 'iOS';
  deviceName: string;
  automationName?: string;
  app?: string;
  appPackage?: string;
  appActivity?: string;
  bundleId?: string;
  platformVersion?: string;
  udid?: string;
  xcodeOrgId?: string;
  xcodeSigningId?: string;
  wdaLocalPort?: number;
}

export type AppiumLocatorStrategy =
  | 'accessibility id'
  | 'id'
  | 'xpath'
  | 'class name'
  | '-android uiautomator'
  | '-ios predicate string';

export class AppiumClient {
  private readonly baseUrl: string;
  private sessionId: string | null = null;

  constructor(serverUrl = 'http://127.0.0.1:4723') {
    this.baseUrl = serverUrl.replace(/\/+$/, '');
  }

  getSessionId(): string | null {
    return this.sessionId;
  }

  private async request<T>(method: string, path: string, body?: unknown): Promise<T> {
    const res = await fetch(`${this.baseUrl}${path}`, {
      method,
      headers: { 'Content-Type': 'application/json' },
      body: body !== undefined ? JSON.stringify(body) : undefined,
    });
    const text = await res.text();
    let parsed: { value?: unknown } = {};
    if (text) {
      try {
        parsed = JSON.parse(text) as { value?: unknown };
      } catch {
        // Non-JSON body
      }
    }
    if (!res.ok) {
      const errVal = parsed.value as { message?: string; error?: string } | undefined;
      throw new Error(
        `Appium ${method} ${path} failed (HTTP ${res.status}): ${errVal?.message ?? errVal?.error ?? text}`,
      );
    }
    return parsed.value as T;
  }

  async checkStatus(): Promise<{ ready: boolean; message?: string }> {
    const val = await this.request<{ ready?: boolean; message?: string }>('GET', '/status');
    return { ready: Boolean(val?.ready), message: val?.message };
  }

  async createSession(caps: AppiumCapabilities): Promise<string> {
    const alwaysMatch: Record<string, unknown> = {
      platformName: caps.platformName,
      'appium:deviceName': caps.deviceName,
      'appium:automationName':
        caps.automationName ?? (caps.platformName === 'Android' ? 'UiAutomator2' : 'XCUITest'),
    };
    if (caps.app) alwaysMatch['appium:app'] = caps.app;
    if (caps.appPackage) alwaysMatch['appium:appPackage'] = caps.appPackage;
    if (caps.appActivity) alwaysMatch['appium:appActivity'] = caps.appActivity;
    if (caps.bundleId) alwaysMatch['appium:bundleId'] = caps.bundleId;
    if (caps.platformVersion) alwaysMatch['appium:platformVersion'] = caps.platformVersion;
    if (caps.udid) alwaysMatch['appium:udid'] = caps.udid;
    if (caps.xcodeOrgId) alwaysMatch['appium:xcodeOrgId'] = caps.xcodeOrgId;
    if (caps.xcodeSigningId) alwaysMatch['appium:xcodeSigningId'] = caps.xcodeSigningId;
    if (caps.wdaLocalPort) alwaysMatch['appium:wdaLocalPort'] = caps.wdaLocalPort;

    const val = await this.request<{ sessionId?: string }>('POST', '/session', {
      capabilities: { alwaysMatch },
    });
    const id = val?.sessionId;
    if (!id) {
      throw new Error('Appium did not return a sessionId');
    }
    this.sessionId = id;
    return id;
  }

  private requireSession(): string {
    if (!this.sessionId) {
      throw new Error('No active Appium session. Call "startApplication" first.');
    }
    return this.sessionId;
  }

  async findElement(using: AppiumLocatorStrategy, value: string): Promise<string> {
    const sid = this.requireSession();
    const val = await this.request<Record<string, string>>('POST', `/session/${sid}/element`, {
      using,
      value,
    });
    const elementId = val?.[ELEMENT_KEY_W3C] ?? val?.ELEMENT;
    if (!elementId) {
      throw new Error(`Mobile element not found (${using}: "${value}")`);
    }
    return elementId;
  }

  async clickElement(elementId: string): Promise<void> {
    const sid = this.requireSession();
    await this.request('POST', `/session/${sid}/element/${elementId}/click`, {});
  }

  async setElementText(elementId: string, text: string): Promise<void> {
    const sid = this.requireSession();
    await this.request('POST', `/session/${sid}/element/${elementId}/clear`, {}).catch(
      () => undefined,
    );
    await this.request('POST', `/session/${sid}/element/${elementId}/value`, {
      text,
      value: text.split(''),
    });
  }

  async getElementText(elementId: string): Promise<string> {
    const sid = this.requireSession();
    const val = await this.request<string>('GET', `/session/${sid}/element/${elementId}/text`);
    return typeof val === 'string' ? val : '';
  }

  async isElementDisplayed(elementId: string): Promise<boolean> {
    const sid = this.requireSession();
    const val = await this.request<boolean>(
      'GET',
      `/session/${sid}/element/${elementId}/displayed`,
    );
    return Boolean(val);
  }

  async swipe(
    startX: number,
    startY: number,
    endX: number,
    endY: number,
    durationMs = DEFAULT_SWIPE_DURATION_MS,
  ): Promise<void> {
    const sid = this.requireSession();
    await this.request('POST', `/session/${sid}/actions`, {
      actions: [
        {
          type: 'pointer',
          id: 'finger1',
          parameters: { pointerType: 'touch' },
          actions: [
            { type: 'pointerMove', duration: 0, x: startX, y: startY },
            { type: 'pointerDown', button: 0 },
            { type: 'pointerMove', duration: durationMs, x: endX, y: endY },
            { type: 'pointerUp', button: 0 },
          ],
        },
      ],
    });
  }

  async pressBack(): Promise<void> {
    const sid = this.requireSession();
    await this.request('POST', `/session/${sid}/back`, {});
  }

  async getPageSource(): Promise<string> {
    const sid = this.requireSession();
    const val = await this.request<string>('GET', `/session/${sid}/source`);
    return typeof val === 'string' ? val : '';
  }

  async takeScreenshotBase64(): Promise<string> {
    const sid = this.requireSession();
    const val = await this.request<string>('GET', `/session/${sid}/screenshot`);
    return typeof val === 'string' ? val : '';
  }

  async deleteSession(): Promise<void> {
    if (!this.sessionId) return;
    const sid = this.sessionId;
    this.sessionId = null;
    await this.request('DELETE', `/session/${sid}`).catch(() => undefined);
  }
}
