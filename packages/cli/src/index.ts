import { mkdir, writeFile } from 'node:fs/promises';
import { basename, join, resolve } from 'node:path';
import { createInterface, type Interface as ReadlineInterface } from 'node:readline';
import {
  controlFlowKeywordMetadata,
  DebugController,
  discoverCustomKeywordMetadata,
  EventBus,
  KeywordRegistry,
  loadProject,
  parseDebugCommand,
  runSingleTestCase,
  runTestSuite,
  runTestSuiteCollection,
  validateProjectStatic,
} from '@skena/core';
import { registerApiPlugin } from '@skena/plugin-api';
import { registerDbPlugin } from '@skena/plugin-db';
import { registerDesktopPlugin } from '@skena/plugin-desktop';
import { registerMobilePlugin } from '@skena/plugin-mobile';
import { registerWebPlugin } from '@skena/plugin-web';
import { writeAllReports } from '@skena/reporter';
import { BrowserTypeSchema, ProjectConfigSchema } from '@skena/schema';
import { Command } from 'commander';

export interface CliIo {
  stdout: (line: string) => void;
  stderr: (line: string) => void;
}

const defaultIo: CliIo = {
  stdout: (line) => process.stdout.write(`${line}\n`),
  stderr: (line) => process.stderr.write(`${line}\n`),
};

function parseVars(rawVars: string[]): Record<string, string> {
  const result: Record<string, string> = {};
  for (const item of rawVars) {
    const idx = item.indexOf('=');
    if (idx <= 0) {
      throw new Error(`Invalid --var format "${item}". Expected key=value`);
    }
    const key = item.slice(0, idx).trim();
    const val = item.slice(idx + 1);
    result[key] = val;
  }
  return result;
}

function buildFullRegistry(): KeywordRegistry {
  const registry = new KeywordRegistry();
  registerWebPlugin(registry);
  registerApiPlugin(registry);
  registerDbPlugin(registry);
  registerMobilePlugin(registry);
  registerDesktopPlugin(registry);
  return registry;
}

function parseCsvList(raw?: string): string[] {
  if (!raw) return [];
  return raw
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
}

export async function runCli(argv: string[], io: CliIo = defaultIo): Promise<number> {
  let exitCode = 0;

  const program = new Command();
  program.name('skena').description('Skena test automation CLI').version('0.2.0').exitOverride();

  program
    .command('init')
    .description('Initialize a new Skena project')
    .argument('<dir>', 'Target project directory')
    .option('-n, --name <name>', 'Project name')
    .action(async (dir: string, opts: { name?: string }) => {
      const targetDir = resolve(dir);
      const projectName = opts.name ?? basename(targetDir);

      await Promise.all([
        mkdir(join(targetDir, 'Test Cases'), { recursive: true }),
        mkdir(join(targetDir, 'Object Repository'), { recursive: true }),
        mkdir(join(targetDir, 'Test Suites'), { recursive: true }),
        mkdir(join(targetDir, 'Profiles'), { recursive: true }),
        mkdir(join(targetDir, 'Keywords'), { recursive: true }),
        mkdir(join(targetDir, 'Listeners'), { recursive: true }),
      ]);

      const config = ProjectConfigSchema.parse({ name: projectName });
      await writeFile(
        join(targetDir, 'project.json'),
        `${JSON.stringify(config, null, 2)}\n`,
        'utf-8',
      );
      await writeFile(
        join(targetDir, 'Profiles', 'default.json'),
        `${JSON.stringify({ name: 'default', variables: { baseUrl: 'http://127.0.0.1:3000' } }, null, 2)}\n`,
        'utf-8',
      );

      io.stdout(`Initialized Skena project "${projectName}" in ${targetDir}`);
    });

  program
    .command('validate')
    .description('Validate project configuration, objects, test cases, and suites')
    .argument('[dir]', 'Project directory', '.')
    .option('--profile <name>', 'Profile name for variable checks')
    .action(async (dir: string, opts: { profile?: string }) => {
      const projectDir = resolve(dir);
      const project = await loadProject(projectDir);
      const registry = buildFullRegistry();
      const customMeta = await discoverCustomKeywordMetadata(projectDir);
      const knownKeywords = [
        ...registry.list().map((k) => k.name),
        ...controlFlowKeywordMetadata.map((k) => k.name),
        ...customMeta.map((k) => k.name),
      ];
      const issues = validateProjectStatic(project, knownKeywords, opts.profile);
      const errors = issues.filter((i) => i.severity === 'error');
      const warnings = issues.filter((i) => i.severity === 'warning');

      for (const issue of issues) {
        const prefix = issue.severity === 'error' ? 'ERROR' : 'WARN';
        const loc = issue.stepId ? `${issue.file}#${issue.stepId}` : issue.file;
        const line = `[${prefix}] ${loc}: ${issue.message}`;
        if (issue.severity === 'error') io.stderr(line);
        else io.stdout(line);
      }

      const uniqueCases = new Set(project.testCases.values()).size;
      const uniqueSuites = new Set(project.testSuites.values()).size;
      io.stdout(
        `Validated project "${project.config.name}": ${project.profiles.size} profile(s), ${project.objects.size} object(s), ${uniqueCases} test case(s), ${uniqueSuites} suite(s) — ${errors.length} error(s), ${warnings.length} warning(s).`,
      );
      if (errors.length > 0) {
        exitCode = 1;
      }
    });

  program
    .command('run')
    .description('Run a test suite or a single test case')
    .argument('<target>', 'Test suite or test case path (relative to project) or ID')
    .option('-p, --project <dir>', 'Project directory', '.')
    .option('--case', 'Run target as a single Test Case instead of a Test Suite', false)
    .option('--from-step <stepId>', 'Start execution from a specific step ID (single test case)')
    .option(
      '--steps <stepIds>',
      'Comma-separated list of specific step IDs to execute (single test case)',
    )
    .option('--debug', 'Enable interactive NDJSON debugger over stdin/stdout', false)
    .option('--breakpoints <stepIds>', 'Comma-separated list of breakpoint step IDs')
    .option('--start-paused', 'Pause before the first executable step when debugging', false)
    .option('-b, --browser <browser>', 'Browser: chromium | firefox | webkit')
    .option('--profile <name>', 'Execution profile name')
    .option('--headed', 'Run browser in headed (visible) mode', false)
    .option('-o, --report-dir <dir>', 'Directory to write reports')
    .option('-w, --workers <number>', 'Number of parallel workers')
    .option('--trace', 'Record Playwright trace (.zip) per test case', false)
    .option('--video', 'Record video (.webm) per test case', false)
    .option('--har', 'Record network HAR (.har) archive per test case', false)
    .option(
      '--grid-provider <provider>',
      'Cloud/remote grid: playwright-grid | cdp | browserstack | saucelabs | lambdatest',
    )
    .option('--grid-url <url>', 'Remote WebSocket / CDP endpoint URL')
    .option('--grid-user <user>', 'Cloud grid username')
    .option('--grid-key <key>', 'Cloud grid access key')
    .option('--executable-path <path>', 'Custom browser executable path')
    .option('--no-self-healing', 'Disable automatic runtime selector self-healing')
    .option('--ndjson', 'Stream raw NDJSON engine events to stdout', false)
    .option(
      '--var <key=value>',
      'Override a profile variable (repeatable)',
      (val: string, acc: string[]) => {
        acc.push(val);
        return acc;
      },
      [] as string[],
    )
    .action(
      async (
        targetRef: string,
        opts: {
          project: string;
          case: boolean;
          fromStep?: string;
          steps?: string;
          debug: boolean;
          breakpoints?: string;
          startPaused: boolean;
          browser?: string;
          profile?: string;
          headed: boolean;
          reportDir?: string;
          workers?: string;
          trace: boolean;
          video: boolean;
          har: boolean;
          gridProvider?: 'playwright-grid' | 'cdp' | 'browserstack' | 'saucelabs' | 'lambdatest';
          gridUrl?: string;
          gridUser?: string;
          gridKey?: string;
          executablePath?: string;
          selfHealing: boolean;
          ndjson: boolean;
          var: string[];
        },
      ) => {
        const projectDir = resolve(opts.project);
        const project = await loadProject(projectDir);
        const browser = opts.browser ? BrowserTypeSchema.parse(opts.browser) : undefined;
        const workers = opts.workers ? Number.parseInt(opts.workers, 10) : undefined;
        const variableOverrides = parseVars(opts.var);
        const reportDir = opts.reportDir
          ? resolve(opts.reportDir)
          : join(project.rootDir, 'Reports', new Date().toISOString().replace(/[:.]/g, '-'));

        const registry = buildFullRegistry();
        const eventBus = new EventBus();
        if (opts.ndjson) {
          eventBus.pipeNdjson((line) => io.stdout(line));
        } else {
          eventBus.subscribe((ev) => {
            if (ev.type === 'suite:start') {
              io.stdout(`▶ ${ev.suiteName}`);
            } else if (ev.type === 'case:start') {
              io.stdout(`  • Case: ${ev.caseName}`);
            } else if (ev.type === 'step:pass') {
              io.stdout(`    ✓ ${ev.stepId} (${ev.durationMs}ms)`);
            } else if (ev.type === 'step:fail') {
              io.stderr(`    ✗ ${ev.stepId}: ${ev.error}`);
            } else if (ev.type === 'debug:paused') {
              io.stdout(`    ⏸ Paused at ${ev.stepId} (${ev.keyword}) [${ev.reason}]`);
            }
          });
        }

        const normalizedTarget = targetRef.replace(/\\/g, '/');
        const isCollection =
          !opts.case &&
          (normalizedTarget.endsWith('.collection.json') ||
            Boolean(project.testSuiteCollections?.has(normalizedTarget)));
        const isSingleCase =
          !isCollection &&
          (opts.case ||
            normalizedTarget.endsWith('.tc.json') ||
            (!project.testSuites.has(normalizedTarget) && project.testCases.has(normalizedTarget)));

        let debugController: DebugController | undefined;
        let rl: ReadlineInterface | undefined;
        const abortController = new AbortController();

        if (opts.debug) {
          const initialBreakpoints = parseCsvList(opts.breakpoints);
          debugController = new DebugController(initialBreakpoints, opts.startPaused);
          rl = createInterface({ input: process.stdin, crlfDelay: Infinity });
          rl.on('line', (line) => {
            const trimmed = line.trim();
            if (!trimmed) return;
            try {
              const cmd = parseDebugCommand(trimmed);
              debugController?.handleCommand(cmd);
            } catch (err) {
              eventBus.emit({
                type: 'log',
                timestamp: new Date().toISOString(),
                level: 'warn',
                message: `Invalid debug command: ${err instanceof Error ? err.message : String(err)}`,
              });
            }
          });
          rl.on('close', () => {
            abortController.abort();
            debugController?.abort();
          });
        }

        const grid = opts.gridProvider
          ? {
              provider: opts.gridProvider,
              wsEndpoint: opts.gridUrl,
              username: opts.gridUser,
              accessKey: opts.gridKey ?? process.env.SKENA_GRID_KEY,
            }
          : undefined;

        try {
          const result = isCollection
            ? await runTestSuiteCollection({
                project,
                collectionRef: targetRef,
                registry,
                eventBus,
                browserExecutablePath: opts.executablePath,
                headless: !opts.headed,
                recordTrace: opts.trace,
                recordVideo: opts.video,
                recordHar: opts.har,
                grid,
                selfHealing: opts.selfHealing,
                reportDir,
                variableOverrides,
                signal: abortController.signal,
              })
            : isSingleCase
              ? await runSingleTestCase({
                  project,
                  caseRef: targetRef,
                  registry,
                  eventBus,
                  browser,
                  browserExecutablePath: opts.executablePath,
                  profileName: opts.profile,
                  headless: !opts.headed,
                  recordTrace: opts.trace,
                  recordVideo: opts.video,
                  recordHar: opts.har,
                  grid,
                  selfHealing: opts.selfHealing,
                  reportDir,
                  variableOverrides,
                  fromStepId: opts.fromStep,
                  stepIds: parseCsvList(opts.steps),
                  signal: abortController.signal,
                  debugger: debugController,
                })
              : await runTestSuite({
                  project,
                  suiteRef: targetRef,
                  registry,
                  eventBus,
                  browser,
                  browserExecutablePath: opts.executablePath,
                  profileName: opts.profile,
                  headless: !opts.headed,
                  recordTrace: opts.trace,
                  recordVideo: opts.video,
                  recordHar: opts.har,
                  grid,
                  selfHealing: opts.selfHealing,
                  reportDir,
                  workers,
                  variableOverrides,
                  signal: abortController.signal,
                  debugger: debugController,
                });

          const reports = await writeAllReports(result, reportDir);
          if (!opts.ndjson) {
            io.stdout(
              `Result: ${result.status.toUpperCase()} (${result.durationMs}ms) — HTML report: ${reports.htmlPath}`,
            );
          }

          exitCode = result.status === 'passed' ? 0 : 1;
        } finally {
          rl?.close();
        }
      },
    );

  try {
    await program.parseAsync(argv, { from: 'user' });
    return exitCode;
  } catch (err) {
    if (err && typeof err === 'object' && 'exitCode' in err) {
      const code = (err as { exitCode: number }).exitCode;
      return code === 0 ? 0 : 2;
    }
    io.stderr(`Error: ${err instanceof Error ? err.message : String(err)}`);
    return 2;
  }
}
