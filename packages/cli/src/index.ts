import { mkdir, writeFile } from 'node:fs/promises';
import { basename, join, resolve } from 'node:path';
import { EventBus, KeywordRegistry, loadProject, runTestSuite } from '@skena/core';
import { registerApiPlugin } from '@skena/plugin-api';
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

export async function runCli(argv: string[], io: CliIo = defaultIo): Promise<number> {
  let exitCode = 0;

  const program = new Command();
  program.name('skena').description('Skena test automation CLI').version('0.0.1').exitOverride();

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
    .action(async (dir: string) => {
      const projectDir = resolve(dir);
      const project = await loadProject(projectDir);
      const uniqueCases = new Set(project.testCases.values()).size;
      const uniqueSuites = new Set(project.testSuites.values()).size;
      io.stdout(
        `Valid project "${project.config.name}": ${project.profiles.size} profile(s), ${project.objects.size} object(s), ${uniqueCases} test case(s), ${uniqueSuites} suite(s).`,
      );
    });

  program
    .command('run')
    .description('Run a test suite')
    .argument('<suite>', 'Test suite path (relative to project) or suite ID')
    .option('-p, --project <dir>', 'Project directory', '.')
    .option('-b, --browser <browser>', 'Browser: chromium | firefox | webkit')
    .option('--profile <name>', 'Execution profile name')
    .option('--headed', 'Run browser in headed (visible) mode', false)
    .option('-o, --report-dir <dir>', 'Directory to write reports')
    .option('-w, --workers <number>', 'Number of parallel workers')
    .option('--trace', 'Record Playwright trace (.zip) per test case', false)
    .option('--video', 'Record video (.webm) per test case', false)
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
        suiteRef: string,
        opts: {
          project: string;
          browser?: string;
          profile?: string;
          headed: boolean;
          reportDir?: string;
          workers?: string;
          trace: boolean;
          video: boolean;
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

        const registry = new KeywordRegistry();
        registerWebPlugin(registry);
        registerApiPlugin(registry);
        registerMobilePlugin(registry);
        registerDesktopPlugin(registry);

        const eventBus = new EventBus();
        if (opts.ndjson) {
          eventBus.pipeNdjson((line) => io.stdout(line));
        } else {
          eventBus.subscribe((ev) => {
            if (ev.type === 'suite:start') {
              io.stdout(`▶ Suite: ${ev.suiteName}`);
            } else if (ev.type === 'case:start') {
              io.stdout(`  • Case: ${ev.caseName}`);
            } else if (ev.type === 'step:pass') {
              io.stdout(`    ✓ ${ev.stepId} (${ev.durationMs}ms)`);
            } else if (ev.type === 'step:fail') {
              io.stderr(`    ✗ ${ev.stepId}: ${ev.error}`);
            }
          });
        }

        const result = await runTestSuite({
          project,
          suiteRef,
          registry,
          eventBus,
          browser,
          browserExecutablePath: opts.executablePath,
          profileName: opts.profile,
          headless: !opts.headed,
          recordTrace: opts.trace,
          recordVideo: opts.video,
          selfHealing: opts.selfHealing,
          reportDir,
          workers,
          variableOverrides,
        });

        const reports = await writeAllReports(result, reportDir);
        if (!opts.ndjson) {
          io.stdout(
            `Result: ${result.status.toUpperCase()} (${result.durationMs}ms) — HTML report: ${reports.htmlPath}`,
          );
        }

        exitCode = result.status === 'passed' ? 0 : 1;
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
