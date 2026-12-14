import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import type { DesktopUiNode } from './sidecar-client.js';

const execFileAsync = promisify(execFile);

export interface DesktopAgentBridge {
  readonly platform: string;
  start: (onRecord?: (node: DesktopUiNode) => void) => void;
  send: <T = unknown>(
    cmd: string,
    payload?: Record<string, unknown>,
    timeoutMs?: number,
  ) => Promise<T>;
  stop: () => Promise<void>;
}

export function buildMacOsJxaScript(cmd: string): string {
  // Uses JavaScript for Automation (JXA) with System Events Accessibility API.
  // All arguments are passed via `run(argv)` (never interpolated into code).
  switch (cmd) {
    case 'attach':
      return `function run(argv) {
        var titleQuery = (argv[0] || '').toLowerCase();
        var se = Application('System Events');
        var procs = se.applicationProcesses.whose({ backgroundOnly: false })();
        for (var i = 0; i < procs.length; i++) {
          var p = procs[i];
          var pname = String(p.name());
          var wins = p.windows();
          for (var j = 0; j < wins.length; j++) {
            var w = wins[j];
            var wname = String(w.name() || pname);
            if (!titleQuery || wname.toLowerCase().indexOf(titleQuery) >= 0 || pname.toLowerCase().indexOf(titleQuery) >= 0) {
              return JSON.stringify({
                name: wname,
                automationId: pname,
                controlType: 'Window',
                className: 'AXWindow',
                pid: Number(p.unixId()),
                isEnabled: true,
                bounds: null
              });
            }
          }
        }
        throw new Error('No matching macOS window found for "' + titleQuery + '"');
      }`;
    case 'inspect':
      return `function run(argv) {
        var procName = argv[0] || '';
        var maxNodes = Math.min(Number(argv[1] || 80), 200);
        var se = Application('System Events');
        var proc = se.applicationProcesses.byName(procName);
        var win = proc.windows[0];
        var out = [];
        var queue = win.entireContents();
        for (var i = 0; i < queue.length && out.length < maxNodes; i++) {
          try {
            var el = queue[i];
            var role = String(el.role() || 'AXElement');
            var name = String(el.title() || el.description() || el.name() || '');
            var pos = el.position ? el.position() : null;
            var sz = el.size ? el.size() : null;
            out.push({
              name: name,
              automationId: String(el.name() || ''),
              controlType: role,
              className: role,
              pid: Number(proc.unixId()),
              isEnabled: Boolean(el.enabled ? el.enabled() : true),
              bounds: pos && sz ? { x: pos[0], y: pos[1], width: sz[0], height: sz[1] } : null
            });
          } catch (e) {}
        }
        return JSON.stringify(out);
      }`;
    case 'click':
      return `function run(argv) {
        var procName = argv[0];
        var needle = (argv[1] || '').toLowerCase();
        var se = Application('System Events');
        var proc = se.applicationProcesses.byName(procName);
        proc.frontmost = true;
        var items = proc.windows[0].entireContents();
        for (var i = 0; i < items.length; i++) {
          try {
            var el = items[i];
            var label = String(el.title() || el.description() || el.name() || '').toLowerCase();
            if (label && label.indexOf(needle) >= 0) {
              el.click();
              return JSON.stringify({ clicked: true });
            }
          } catch (e) {}
        }
        throw new Error('macOS AX element not found: ' + needle);
      }`;
    case 'setText':
      return `function run(argv) {
        var procName = argv[0];
        var needle = (argv[1] || '').toLowerCase();
        var value = argv[2] || '';
        var se = Application('System Events');
        var proc = se.applicationProcesses.byName(procName);
        proc.frontmost = true;
        var items = proc.windows[0].entireContents();
        for (var i = 0; i < items.length; i++) {
          try {
            var el = items[i];
            var label = String(el.title() || el.description() || el.name() || el.role() || '').toLowerCase();
            if (!needle || label.indexOf(needle) >= 0) {
              el.focused = true;
              el.value = value;
              return JSON.stringify({ ok: true });
            }
          } catch (e) {}
        }
        throw new Error('macOS AX text field not found: ' + needle);
      }`;
    case 'getText':
      return `function run(argv) {
        var procName = argv[0];
        var needle = (argv[1] || '').toLowerCase();
        var se = Application('System Events');
        var proc = se.applicationProcesses.byName(procName);
        var items = proc.windows[0].entireContents();
        for (var i = 0; i < items.length; i++) {
          try {
            var el = items[i];
            var label = String(el.title() || el.description() || el.name() || el.role() || '').toLowerCase();
            if (!needle || label.indexOf(needle) >= 0) {
              var txt = String(el.value() || el.title() || el.name() || '');
              return JSON.stringify({ text: txt });
            }
          } catch (e) {}
        }
        throw new Error('macOS AX text element not found: ' + needle);
      }`;
    default:
      throw new Error(`Unsupported macOS Accessibility command: ${cmd}`);
  }
}

export class MacOsAccessibilityClient implements DesktopAgentBridge {
  readonly platform = 'darwin';
  private activeProcessName = '';

  start(): void {
    if (process.platform !== 'darwin') {
      throw new Error('macOS Accessibility automation requires macOS (darwin).');
    }
  }

  async send<T = unknown>(
    cmd: string,
    payload: Record<string, unknown> = {},
    timeoutMs = 15000,
  ): Promise<T> {
    if (process.platform !== 'darwin') {
      throw new Error('macOS Accessibility automation requires macOS (darwin).');
    }

    if (cmd === 'shutdown') {
      this.activeProcessName = '';
      return { ok: true } as T;
    }

    if (cmd === 'recordStart') {
      return { ok: true } as T;
    }

    if (cmd === 'launch') {
      const appPath = String(payload.appPath ?? '');
      if (!appPath)
        throw new Error(
          'launch requires appPath (e.g. "TextEdit" or "/Applications/Calculator.app")',
        );
      await execFileAsync('open', ['-a', appPath], { timeout: timeoutMs });
      await new Promise((r) => setTimeout(r, 700));
      const titleHint = String(
        payload.windowTitleContains ??
          appPath
            .replace(/\.app$/i, '')
            .split('/')
            .pop() ??
          '',
      );
      return this.send<T>('attach', { windowTitleContains: titleHint }, timeoutMs);
    }

    const script = buildMacOsJxaScript(cmd);
    let args: string[] = [];
    if (cmd === 'attach') {
      args = [String(payload.windowTitleContains ?? '')];
    } else if (cmd === 'inspect') {
      args = [this.activeProcessName, String(payload.maxNodes ?? 80)];
    } else if (cmd === 'click' || cmd === 'getText') {
      const needle = String(payload.automationId ?? payload.name ?? payload.controlType ?? '');
      args = [this.activeProcessName, needle];
    } else if (cmd === 'setText') {
      const needle = String(payload.automationId ?? payload.name ?? payload.controlType ?? '');
      args = [this.activeProcessName, needle, String(payload.text ?? '')];
    }

    const { stdout } = await execFileAsync(
      'osascript',
      ['-l', 'JavaScript', '-e', script, ...args],
      {
        timeout: timeoutMs,
      },
    );
    const parsed = JSON.parse(stdout.trim()) as T;
    if (cmd === 'attach' && parsed && typeof parsed === 'object' && 'automationId' in parsed) {
      this.activeProcessName = String((parsed as { automationId: string }).automationId);
    }
    return parsed;
  }

  async stop(): Promise<void> {
    this.activeProcessName = '';
  }
}
