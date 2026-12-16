import type { SelectorCandidate, TestCase, TestObject, TestStep } from '@skena/schema';

export type PythonExportStyle = 'pytest' | 'standalone';

export interface PythonExportOptions {
  style?: PythonExportStyle;
  headless?: boolean;
}

const PYTHON_RESERVED_WORDS = new Set([
  'False',
  'None',
  'True',
  'and',
  'as',
  'assert',
  'async',
  'await',
  'break',
  'class',
  'continue',
  'def',
  'del',
  'elif',
  'else',
  'except',
  'finally',
  'for',
  'from',
  'global',
  'if',
  'import',
  'in',
  'is',
  'lambda',
  'nonlocal',
  'not',
  'or',
  'pass',
  'raise',
  'return',
  'try',
  'while',
  'with',
  'yield',
]);

function pyStr(value: unknown): string {
  return JSON.stringify(String(value ?? ''));
}

export function pyLiteral(value: unknown): string {
  if (value === null || value === undefined) return 'None';
  if (typeof value === 'boolean') return value ? 'True' : 'False';
  if (typeof value === 'number') return Number.isFinite(value) ? String(value) : 'None';
  if (typeof value === 'string') return pyStr(value);
  if (Array.isArray(value)) {
    return `[${value.map((item) => pyLiteral(item)).join(', ')}]`;
  }
  if (typeof value === 'object') {
    const entries = Object.entries(value as Record<string, unknown>).map(
      ([k, v]) => `${pyStr(k)}: ${pyLiteral(v)}`,
    );
    return `{${entries.join(', ')}}`;
  }
  return pyStr(value);
}

export function sanitizePythonIdentifier(name: string): string {
  const cleaned = name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '');
  if (!cleaned) return 'exported_case';
  const safeStart = /^[0-9]/.test(cleaned) ? `case_${cleaned}` : cleaned;
  return PYTHON_RESERVED_WORDS.has(safeStart) ? `${safeStart}_` : safeStart;
}

export function suggestedPythonFilename(testCaseName: string): string {
  const slug = sanitizePythonIdentifier(testCaseName).replace(/_+$/, '') || 'exported_case';
  return slug.startsWith('test_') ? `${slug}.py` : `test_${slug}.py`;
}

function candidateToLocatorExpr(candidate: SelectorCandidate, rootExpr: string): string {
  const val = candidate.value;
  switch (candidate.type) {
    case 'role': {
      const match = /^([a-zA-Z0-9_-]+)\s*\[\s*name\s*=\s*(['"])(.*)\2\s*\]$/.exec(val.trim());
      if (match) {
        return `${rootExpr}.get_by_role(${pyStr(match[1])}, name=${pyStr(match[3])})`;
      }
      return `${rootExpr}.get_by_role(${pyStr(val.trim())})`;
    }
    case 'testid':
      return `${rootExpr}.get_by_test_id(${pyStr(val)})`;
    case 'id': {
      const cssId = val.startsWith('#') ? val : `#${val}`;
      return `${rootExpr}.locator(${pyStr(cssId)})`;
    }
    case 'label':
      return `${rootExpr}.get_by_label(${pyStr(val)})`;
    case 'placeholder':
      return `${rootExpr}.get_by_placeholder(${pyStr(val)})`;
    case 'text':
      return `${rootExpr}.get_by_text(${pyStr(val)})`;
    case 'xpath': {
      const prefixed = val.startsWith('xpath=') ? val : `xpath=${val}`;
      return `${rootExpr}.locator(${pyStr(prefixed)})`;
    }
    case 'css':
    default:
      return `${rootExpr}.locator(${pyStr(val)})`;
  }
}

function resolveLocatorExpr(
  args: Record<string, unknown>,
  objects: Record<string, TestObject>,
): string {
  const objectId = typeof args.objectId === 'string' ? args.objectId.trim() : '';
  const selector = typeof args.selector === 'string' ? args.selector.trim() : '';

  if (objectId && objects[objectId]) {
    const obj = objects[objectId]!;
    const rootExpr = obj.frame ? `page.frame_locator(${pyStr(obj.frame)})` : 'page';
    const primary = [...obj.selectors]
      .filter((s) => s.value.trim().length > 0)
      .sort((a, b) => b.score - a.score)[0];
    if (primary) {
      return candidateToLocatorExpr(primary, rootExpr);
    }
  }

  if (selector) {
    return `page.locator(${pyStr(selector)})`;
  }

  if (objectId) {
    return `page.locator(${pyStr(objectId)})`;
  }

  return 'page.locator("body")';
}

function convertConditionToPython(raw: string): string {
  return raw
    .replace(/\btrue\b/g, 'True')
    .replace(/\bfalse\b/g, 'False')
    .replace(/\bnull\b/g, 'None')
    .replace(/===/g, '==')
    .replace(/!==/g, '!=')
    .replace(/&&/g, ' and ')
    .replace(/\|\|/g, ' or ');
}

function emitSteps(
  steps: readonly TestStep[],
  objects: Record<string, TestObject>,
  indent: string,
): string[] {
  const lines: string[] = [];

  for (const step of steps) {
    if (!step.enabled) {
      lines.push(`${indent}# [disabled] ${step.keyword}(${JSON.stringify(step.args)})`);
      continue;
    }

    if (step.description?.trim()) {
      lines.push(`${indent}# ${step.description.trim()}`);
    }

    const args = step.args;
    const loc = () => resolveLocatorExpr(args, objects);

    switch (step.keyword) {
      case 'openBrowser': {
        if (typeof args.url === 'string' && args.url.trim()) {
          lines.push(`${indent}page.goto(${pyStr(args.url)})`);
        } else {
          lines.push(`${indent}# openBrowser (browser managed by Playwright fixture)`);
        }
        break;
      }
      case 'navigateTo':
        lines.push(`${indent}page.goto(${pyStr(args.url ?? '')})`);
        break;
      case 'refresh':
        lines.push(`${indent}page.reload()`);
        break;
      case 'back':
        lines.push(`${indent}page.go_back()`);
        break;
      case 'closeBrowser':
        lines.push(`${indent}# closeBrowser (closed automatically at end of test)`);
        break;
      case 'click':
        lines.push(`${indent}${loc()}.click()`);
        break;
      case 'doubleClick':
        lines.push(`${indent}${loc()}.dblclick()`);
        break;
      case 'setText': {
        if (args.clear === false) {
          lines.push(`${indent}${loc()}.press_sequentially(${pyStr(args.text ?? '')})`);
        } else {
          lines.push(`${indent}${loc()}.fill(${pyStr(args.text ?? '')})`);
        }
        break;
      }
      case 'sendKeys':
        lines.push(`${indent}${loc()}.press(${pyStr(args.keys ?? 'Enter')})`);
        break;
      case 'selectOption': {
        if (args.value !== undefined && args.value !== '') {
          lines.push(`${indent}${loc()}.select_option(value=${pyStr(args.value)})`);
        } else if (args.label !== undefined && args.label !== '') {
          lines.push(`${indent}${loc()}.select_option(label=${pyStr(args.label)})`);
        } else if (args.index !== undefined && args.index !== '') {
          lines.push(`${indent}${loc()}.select_option(index=${Number(args.index) || 0})`);
        } else {
          lines.push(`${indent}${loc()}.select_option("")`);
        }
        break;
      }
      case 'check':
        lines.push(`${indent}${loc()}.check()`);
        break;
      case 'uncheck':
        lines.push(`${indent}${loc()}.uncheck()`);
        break;
      case 'hover':
        lines.push(`${indent}${loc()}.hover()`);
        break;
      case 'uploadFile':
        lines.push(`${indent}${loc()}.set_input_files(${pyStr(args.filePath ?? '')})`);
        break;
      case 'verifyElementPresent': {
        const timeout = typeof args.timeoutMs === 'number' ? `timeout=${args.timeoutMs}` : '';
        lines.push(`${indent}expect(${loc()}).to_be_attached(${timeout})`);
        break;
      }
      case 'verifyElementVisible': {
        const timeout = typeof args.timeoutMs === 'number' ? `timeout=${args.timeoutMs}` : '';
        lines.push(`${indent}expect(${loc()}).to_be_visible(${timeout})`);
        break;
      }
      case 'verifyText': {
        const expected = pyStr(args.expected ?? '');
        const exact = args.exact === true;
        const timeout = typeof args.timeoutMs === 'number' ? `, timeout=${args.timeoutMs}` : '';
        const matcher = exact ? 'to_have_text' : 'to_contain_text';
        lines.push(`${indent}expect(${loc()}).${matcher}(${expected}${timeout})`);
        break;
      }
      case 'verifyUrl': {
        const expected = String(args.expected ?? '');
        if (args.contains === true) {
          lines.push(
            `${indent}expect(page).to_have_url(re.compile(re.escape(${pyStr(expected)})))`,
          );
        } else {
          lines.push(`${indent}expect(page).to_have_url(${pyStr(expected)})`);
        }
        break;
      }
      case 'verifyAttribute':
        lines.push(
          `${indent}expect(${loc()}).to_have_attribute(${pyStr(args.attribute ?? '')}, ${pyStr(args.expected ?? '')})`,
        );
        break;
      case 'verifyTitle':
        lines.push(`${indent}expect(page).to_have_title(${pyStr(args.expected ?? '')})`);
        break;
      case 'delay':
      case 'wait':
        lines.push(`${indent}page.wait_for_timeout(${Number(args.ms ?? args.timeoutMs ?? 1000)})`);
        break;
      case 'waitForElementVisible': {
        const timeout = typeof args.timeoutMs === 'number' ? `, timeout=${args.timeoutMs}` : '';
        lines.push(`${indent}${loc()}.wait_for(state="visible"${timeout})`);
        break;
      }
      case 'waitForElementPresent': {
        const timeout = typeof args.timeoutMs === 'number' ? `, timeout=${args.timeoutMs}` : '';
        lines.push(`${indent}${loc()}.wait_for(state="attached"${timeout})`);
        break;
      }
      case 'takeScreenshot': {
        const targetFile = pyStr(args.fileName ?? args.path ?? 'screenshot.png');
        const fullPageArg = args.fullPage === true ? ', full_page=True' : '';
        lines.push(`${indent}page.screenshot(path=${targetFile}${fullPageArg})`);
        break;
      }
      case 'executeJS':
        lines.push(`${indent}page.evaluate(${pyStr(args.script ?? '')})`);
        break;
      case 'switchTab':
        lines.push(`${indent}page = page.context.pages[${Number(args.index ?? 0)}]`);
        break;
      case 'handleAlert': {
        const action = String(args.action ?? 'accept').toLowerCase();
        if (action === 'dismiss') {
          lines.push(`${indent}page.once("dialog", lambda dialog: dialog.dismiss())`);
        } else if (args.promptText !== undefined && args.promptText !== '') {
          lines.push(
            `${indent}page.once("dialog", lambda dialog: dialog.accept(${pyStr(args.promptText)}))`,
          );
        } else {
          lines.push(`${indent}page.once("dialog", lambda dialog: dialog.accept())`);
        }
        break;
      }
      case 'mockNetwork': {
        const pattern = pyStr(args.urlPattern ?? '**/*');
        const status = Number(args.status ?? 200);
        const body = pyStr(args.body ?? '');
        const ct = pyStr(args.contentType ?? 'application/json');
        lines.push(
          `${indent}page.route(${pattern}, lambda route: route.fulfill(status=${status}, content_type=${ct}, body=${body}))`,
        );
        break;
      }
      case 'clearNetworkMocks': {
        if (typeof args.urlPattern === 'string' && args.urlPattern.trim()) {
          lines.push(`${indent}page.unroute(${pyStr(args.urlPattern)})`);
        } else {
          lines.push(`${indent}page.unroute_all()`);
        }
        break;
      }
      case 'setVariable': {
        const varName = sanitizePythonIdentifier(String(args.name ?? 'var_1'));
        lines.push(`${indent}${varName} = ${pyLiteral(args.value ?? '')}`);
        break;
      }
      case 'if': {
        const cond = convertConditionToPython(String(args.condition ?? 'True'));
        lines.push(`${indent}if ${cond}:`);
        const thenLines = emitSteps(step.steps ?? [], objects, `${indent}    `);
        lines.push(...(thenLines.length > 0 ? thenLines : [`${indent}    pass`]));
        if (step.elseSteps && step.elseSteps.length > 0) {
          lines.push(`${indent}else:`);
          const elseLines = emitSteps(step.elseSteps, objects, `${indent}    `);
          lines.push(...(elseLines.length > 0 ? elseLines : [`${indent}    pass`]));
        }
        break;
      }
      case 'for': {
        const variable = sanitizePythonIdentifier(String(args.variable ?? 'item'));
        if (args.items !== undefined && args.items !== '') {
          const listItems =
            typeof args.items === 'string'
              ? args.items.split(',').map((v) => v.trim())
              : args.items;
          lines.push(`${indent}for ${variable} in ${pyLiteral(listItems)}:`);
        } else {
          const start = Number(args.start ?? 0);
          const end = Number(args.end ?? 3);
          const stepNum = Number(args.step ?? 1) || 1;
          lines.push(`${indent}for ${variable} in range(${start}, ${end}, ${stepNum}):`);
        }
        const loopLines = emitSteps(step.steps ?? [], objects, `${indent}    `);
        lines.push(...(loopLines.length > 0 ? loopLines : [`${indent}    pass`]));
        break;
      }
      case 'while': {
        const cond = convertConditionToPython(String(args.condition ?? 'False'));
        lines.push(`${indent}while ${cond}:`);
        const loopLines = emitSteps(step.steps ?? [], objects, `${indent}    `);
        lines.push(...(loopLines.length > 0 ? loopLines : [`${indent}    pass`]));
        break;
      }
      case 'try': {
        lines.push(`${indent}try:`);
        const tryLines = emitSteps(step.steps ?? [], objects, `${indent}    `);
        lines.push(...(tryLines.length > 0 ? tryLines : [`${indent}    pass`]));
        if (step.catchSteps && step.catchSteps.length > 0) {
          lines.push(`${indent}except Exception as err:`);
          const catchLines = emitSteps(step.catchSteps, objects, `${indent}    `);
          lines.push(...(catchLines.length > 0 ? catchLines : [`${indent}    pass`]));
        }
        if (step.finallySteps && step.finallySteps.length > 0) {
          lines.push(`${indent}finally:`);
          const finallyLines = emitSteps(step.finallySteps, objects, `${indent}    `);
          lines.push(...(finallyLines.length > 0 ? finallyLines : [`${indent}    pass`]));
        }
        break;
      }
      default:
        lines.push(`${indent}# Skena keyword "${step.keyword}": ${JSON.stringify(args)}`);
        break;
    }
  }

  return lines;
}

export function testCaseToPythonPlaywright(
  testCase: TestCase,
  objects: Record<string, TestObject> = {},
  options: PythonExportOptions = {},
): string {
  const style = options.style ?? 'pytest';
  const headless = options.headless ?? false;
  const fnSlug =
    sanitizePythonIdentifier(testCase.name || testCase.id).replace(/_+$/, '') || 'case';
  const fnName = fnSlug.startsWith('test_') ? fnSlug : `test_${fnSlug}`;

  if (style === 'standalone') {
    const bodyLines = emitSteps(testCase.steps, objects, '            ');
    const usesRegex = bodyLines.some((line) => line.includes('re.compile('));
    const safeBody = bodyLines.length > 0 ? bodyLines : ['            pass'];
    return [
      '# Generated by Skena IDE — Standalone Python Playwright script',
      ...(usesRegex ? ['import re'] : []),
      'from playwright.sync_api import sync_playwright, expect',
      '',
      '',
      `def ${fnName}() -> None:`,
      '    with sync_playwright() as p:',
      `        browser = p.chromium.launch(headless=${headless ? 'True' : 'False'})`,
      '        context = browser.new_context()',
      '        page = context.new_page()',
      '        try:',
      ...safeBody,
      '        finally:',
      '            browser.close()',
      '',
      '',
      'if __name__ == "__main__":',
      `    ${fnName}()`,
      '',
    ].join('\n');
  }

  const bodyLines = emitSteps(testCase.steps, objects, '    ');
  const usesRegex = bodyLines.some((line) => line.includes('re.compile('));
  const safeBody = bodyLines.length > 0 ? bodyLines : ['    pass'];
  return [
    '# Generated by Skena IDE — pytest-playwright script',
    ...(usesRegex ? ['import re'] : []),
    'from playwright.sync_api import Page, expect',
    '',
    '',
    `def ${fnName}(page: Page) -> None:`,
    ...safeBody,
    '',
  ].join('\n');
}
