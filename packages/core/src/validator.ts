import type { TestCase, TestStep } from '@skena/schema';
import { CONTROL_FLOW_KEYWORDS } from './control-flow-metadata.js';

export interface ValidationIssue {
  severity: 'error' | 'warning';
  file: string;
  stepId?: string;
  field?: string;
  message: string;
}

export interface StaticValidationContext {
  file?: string;
  knownKeywords?: readonly string[];
  objectIds?: readonly string[];
  apiRequestIds?: readonly string[];
  checkpointIds?: readonly string[];
  profileVariableNames?: readonly string[];
}

const WEB_TARGET_KEYWORDS = new Set([
  'click',
  'doubleClick',
  'setText',
  'sendKeys',
  'selectOption',
  'check',
  'uncheck',
  'hover',
  'uploadFile',
  'verifyElementPresent',
  'verifyElementVisible',
  'verifyText',
  'verifyAttribute',
  'waitForElementVisible',
  'waitForElementPresent',
]);

const MOBILE_TARGET_KEYWORDS = new Set([
  'tap',
  'mobileSetText',
  'mobileVerifyText',
  'mobileVerifyElementVisible',
]);

const DESKTOP_TARGET_KEYWORDS = new Set(['desktopClick', 'desktopSetText', 'desktopVerifyText']);

const REQUIRED_ARGS_BY_KEYWORD: Record<string, readonly string[]> = {
  navigateTo: ['url'],
  setText: ['text'],
  sendKeys: ['keys'],
  uploadFile: ['filePath'],
  verifyText: ['expected'],
  verifyUrl: ['expected'],
  verifyAttribute: ['attribute', 'expected'],
  delay: ['ms'],
  executeJS: ['script'],
  switchTab: ['index'],
  verifyStatusCode: ['expected'],
  verifyJsonPath: ['path', 'expected'],
  verifySchema: ['schema'],
  verifyXmlPath: ['path', 'expected'],
  verifyCheckpoint: ['checkpointId'],
  startApplication: ['deviceName'],
  mobileSetText: ['text'],
  mobileVerifyText: ['expected'],
  launchWindowsApp: ['appPath'],
  launchDesktopApp: ['appPath'],
  desktopSetText: ['text'],
  desktopVerifyText: ['expected'],
  setVariable: ['name'],
  if: ['condition'],
  while: ['condition'],
  callTestCase: ['testCase'],
  verifyVisualSnapshot: ['name'],
  mockNetwork: ['urlPattern'],
  waitForNetworkRequest: ['urlContains'],
  extractJsonPath: ['path', 'saveAs'],
  extractHeader: ['headerName', 'saveAs'],
  dbQuery: ['sql'],
  dbVerifyRowCount: ['expected'],
  dbVerifyCellValue: ['column', 'expected'],
};

function hasValue(val: unknown): boolean {
  if (val === undefined || val === null) return false;
  if (typeof val === 'string') return val.trim().length > 0;
  return true;
}

function isPlaceholder(val: unknown): boolean {
  return typeof val === 'string' && (/\$\{[^}]+\}/.test(val) || /GlobalVariable\./.test(val));
}

function extractVariableRefs(value: unknown, out = new Set<string>()): Set<string> {
  if (typeof value === 'string') {
    for (const match of value.matchAll(/\$\{([A-Za-z0-9_]+)\}/g)) {
      if (match[1]) out.add(match[1]);
    }
    for (const match of value.matchAll(/\bGlobalVariable\.([A-Za-z0-9_]+)\b/g)) {
      if (match[1]) out.add(match[1]);
    }
  } else if (Array.isArray(value)) {
    for (const item of value) extractVariableRefs(item, out);
  } else if (value && typeof value === 'object') {
    for (const v of Object.values(value as Record<string, unknown>)) {
      extractVariableRefs(v, out);
    }
  }
  return out;
}

export function validateTestCaseStatic(
  testCase: TestCase,
  ctx: StaticValidationContext = {},
): ValidationIssue[] {
  const file = ctx.file ?? testCase.id;
  const issues: ValidationIssue[] = [];
  const knownSet = ctx.knownKeywords ? new Set(ctx.knownKeywords) : null;
  const objectSet = ctx.objectIds ? new Set(ctx.objectIds) : null;
  const apiSet = ctx.apiRequestIds ? new Set(ctx.apiRequestIds) : null;
  const checkpointSet = ctx.checkpointIds ? new Set(ctx.checkpointIds) : null;
  const profileVarSet = ctx.profileVariableNames ? new Set(ctx.profileVariableNames) : null;

  const enabledSteps = testCase.steps.filter((s) => s.enabled);
  const hasScriptCode =
    testCase.mode === 'script' &&
    (Boolean(testCase.script?.trim()) || Boolean(testCase.scriptPath));
  if (enabledSteps.length === 0 && !hasScriptCode) {
    issues.push({
      severity: 'warning',
      file,
      message: 'Test Case belum memiliki step aktif yang akan dijalankan.',
    });
  }

  const seenStepIds = new Set<string>();

  const validateStepList = (steps: readonly TestStep[]) => {
    for (const step of steps) {
      if (seenStepIds.has(step.id)) {
        issues.push({
          severity: 'warning',
          file,
          stepId: step.id,
          field: 'id',
          message: `ID step "${step.id}" duplikat (dapat membingungkan breakpoint & laporan).`,
        });
      }
      seenStepIds.add(step.id);

      if (!step.enabled) continue;

      if (knownSet && !knownSet.has(step.keyword) && !CONTROL_FLOW_KEYWORDS.has(step.keyword)) {
        issues.push({
          severity: 'error',
          file,
          stepId: step.id,
          field: 'keyword',
          message: `Keyword "${step.keyword}" tidak terdaftar.`,
        });
        continue;
      }

      const args = step.args;

      if (hasValue(args.objectId) && !isPlaceholder(args.objectId) && objectSet) {
        const objId = String(args.objectId).trim();
        if (!objectSet.has(objId)) {
          issues.push({
            severity: 'error',
            file,
            stepId: step.id,
            field: 'objectId',
            message: `Test Object "${objId}" tidak ditemukan di Object Repository.`,
          });
        }
      }

      if (hasValue(args.requestId) && !isPlaceholder(args.requestId) && apiSet) {
        const reqId = String(args.requestId).trim();
        if (!apiSet.has(reqId)) {
          issues.push({
            severity: 'error',
            file,
            stepId: step.id,
            field: 'requestId',
            message: `API Request "${reqId}" tidak ditemukan di folder API Requests.`,
          });
        }
      }

      if (hasValue(args.checkpointId) && !isPlaceholder(args.checkpointId) && checkpointSet) {
        const cpId = String(args.checkpointId).trim();
        if (!checkpointSet.has(cpId)) {
          issues.push({
            severity: 'error',
            file,
            stepId: step.id,
            field: 'checkpointId',
            message: `Checkpoint "${cpId}" tidak ditemukan di folder Checkpoints.`,
          });
        }
      }

      if (WEB_TARGET_KEYWORDS.has(step.keyword)) {
        if (!hasValue(args.objectId) && !hasValue(args.selector)) {
          issues.push({
            severity: 'error',
            file,
            stepId: step.id,
            field: 'objectId',
            message: `Keyword "${step.keyword}" memerlukan argumen "objectId" atau "selector".`,
          });
        }
      } else if (MOBILE_TARGET_KEYWORDS.has(step.keyword)) {
        const hasRawLocator = hasValue(args.using) && hasValue(args.value);
        if (!hasValue(args.objectId) && !hasRawLocator) {
          issues.push({
            severity: 'error',
            file,
            stepId: step.id,
            field: 'objectId',
            message: `Keyword "${step.keyword}" memerlukan "objectId" atau pasangan "using" + "value".`,
          });
        }
      } else if (DESKTOP_TARGET_KEYWORDS.has(step.keyword)) {
        if (
          !hasValue(args.objectId) &&
          !hasValue(args.automationId) &&
          !hasValue(args.name) &&
          !hasValue(args.controlType)
        ) {
          issues.push({
            severity: 'error',
            file,
            stepId: step.id,
            field: 'objectId',
            message: `Keyword "${step.keyword}" memerlukan "objectId", "automationId", "name", atau "controlType".`,
          });
        }
      }

      if (step.keyword === 'sendRequest' && !hasValue(args.requestId) && !hasValue(args.url)) {
        issues.push({
          severity: 'error',
          file,
          stepId: step.id,
          field: 'url',
          message: 'Keyword "sendRequest" memerlukan "requestId" atau "url".',
        });
      }

      if (
        step.keyword === 'selectOption' &&
        !hasValue(args.value) &&
        !hasValue(args.label) &&
        !hasValue(args.index)
      ) {
        issues.push({
          severity: 'error',
          file,
          stepId: step.id,
          field: 'value',
          message: 'Keyword "selectOption" memerlukan "value", "label", atau "index".',
        });
      }

      if (
        (step.keyword === 'attachWindowsApp' || step.keyword === 'attachDesktopApp') &&
        !hasValue(args.windowTitleContains) &&
        !hasValue(args.pid)
      ) {
        issues.push({
          severity: 'error',
          file,
          stepId: step.id,
          field: 'windowTitleContains',
          message: `Keyword "${step.keyword}" memerlukan "windowTitleContains" atau "pid".`,
        });
      }

      const requiredArgs = REQUIRED_ARGS_BY_KEYWORD[step.keyword];
      if (requiredArgs) {
        for (const reqField of requiredArgs) {
          if (!hasValue(args[reqField])) {
            issues.push({
              severity: 'error',
              file,
              stepId: step.id,
              field: reqField,
              message: `Argumen wajib "${reqField}" kosong pada keyword "${step.keyword}".`,
            });
          }
        }
      }

      if (profileVarSet) {
        const refs = extractVariableRefs(args);
        for (const varName of refs) {
          if (!profileVarSet.has(varName)) {
            issues.push({
              severity: 'warning',
              file,
              stepId: step.id,
              message: `Variabel "\${${varName}}" belum ada di profil aktif (pastikan terisi via Test Data atau --var).`,
            });
          }
        }
      }

      if (step.steps?.length) validateStepList(step.steps);
      if (step.elseSteps?.length) validateStepList(step.elseSteps);
      if (step.catchSteps?.length) validateStepList(step.catchSteps);
      if (step.finallySteps?.length) validateStepList(step.finallySteps);
    }
  };

  validateStepList(testCase.steps);

  return issues;
}
