import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { publishToTracker, sendRunNotification, type SuiteRunResult } from '@skena/core';
import { ProjectConfigSchema } from '@skena/schema';
import { slugify } from '../shared/slug.js';
import {
  listProjectReports,
  readProjectFile,
  safeResolve,
  writeProjectFile,
} from './project-service.js';
import { getSecret } from './secrets.js';
import { loadSettings } from './settings.js';

export async function updateProjectPluginList(
  projectDir: string,
  plugins: string[],
): Promise<void> {
  const rawCfg = await readProjectFile(projectDir, 'project.json');
  const parsedCfg = ProjectConfigSchema.parse(JSON.parse(rawCfg));
  const updated = { ...parsedCfg, plugins };
  await writeProjectFile(projectDir, 'project.json', `${JSON.stringify(updated, null, 2)}\n`);
}

export async function createStarterProjectPlugin(
  projectDir: string,
  name: string,
): Promise<string> {
  const slug = slugify(name, 'my-plugin');
  const relPath = `Plugins/${slug}.ts`;
  const fullPath = safeResolve(projectDir, relPath);
  await mkdir(dirname(fullPath), { recursive: true });
  const escapedName = name.replace(/'/g, "\\'");
  const starterSource = `// Skena Custom Plugin: ${name}
export default {
  id: 'plugin-${slug}',
  name: '${escapedName}',
  version: '0.1.0',
  description: 'Custom Skena plugin',
  register(registry: { register: (def: unknown) => void }) {
    registry.register({
      name: '${slug}.ping',
      category: 'custom',
      description: 'Sample keyword from ${escapedName}',
      argsSchema: { parse: (v: unknown) => v },
      async execute(ctx: { log: (lvl: string, msg: string) => void }, args: Record<string, unknown>) {
        const msg = String(args.message ?? 'pong');
        ctx.log('info', \`[${slug}.ping] \${msg}\`);
        return { status: 'passed' as const, message: msg };
      },
    });
  },
};
`;
  await writeFile(fullPath, starterSource, 'utf-8');
  return relPath;
}

export async function sendTestNotification(): Promise<{ ok: boolean; message: string }> {
  const settings = await loadSettings();
  const apiKey = (await getSecret('integration_notify_api_key')) ?? undefined;
  const now = new Date().toISOString();
  const sample: SuiteRunResult = {
    suiteId: 'test-notification',
    suiteName: 'Skena Notification Test',
    projectName: 'Skena IDE',
    browser: 'chromium',
    profile: 'default',
    status: 'passed',
    startedAt: now,
    finishedAt: now,
    durationMs: 120,
    cases: [
      {
        caseId: 'tc-ping',
        caseName: 'Webhook Connectivity Check',
        status: 'passed',
        durationMs: 120,
        attempts: 1,
        steps: [],
      },
    ],
  };
  const res = await sendRunNotification(
    {
      channel: settings.notifyChannel,
      webhookUrl: settings.notifyWebhookUrl,
      apiKey,
      emailFrom: settings.notifyEmailFrom || undefined,
      emailTo: settings.notifyEmailTo || undefined,
    },
    sample,
  );
  return { ok: res.ok, message: res.message };
}

export async function sendPostRunNotificationIfEnabled(reportDir: string): Promise<void> {
  try {
    const settings = await loadSettings();
    if (!settings.notifyEnabled || !settings.notifyWebhookUrl.trim()) return;
    const jsonPath = join(reportDir, 'report.json');
    const rep = JSON.parse(await readFile(jsonPath, 'utf-8')) as SuiteRunResult;
    if (settings.notifyOnlyOnFailure && rep.status === 'passed') return;
    const apiKey = (await getSecret('integration_notify_api_key')) ?? undefined;
    await sendRunNotification(
      {
        channel: settings.notifyChannel,
        webhookUrl: settings.notifyWebhookUrl,
        apiKey,
        emailFrom: settings.notifyEmailFrom || undefined,
        emailTo: settings.notifyEmailTo || undefined,
      },
      rep,
    );
  } catch {
    // Non-blocking post-run webhook delivery.
  }
}

export async function publishReportToTracker(
  projectDir: string,
  reportRelPath?: string,
): Promise<{ ok: boolean; message: string }> {
  const settings = await loadSettings();
  const token = (await getSecret('integration_tracker_token')) ?? '';
  if (!settings.trackerBaseUrl.trim() || !token) {
    throw new Error('Lengkapi Base URL dan Token Tracker di Settings → Notifikasi & Tracker.');
  }
  const reports = await listProjectReports(projectDir);
  const targetReport = reportRelPath
    ? reports.find((r) => r.relPath === reportRelPath)
    : reports[0];
  if (!targetReport) {
    throw new Error('Belum ada laporan eksekusi untuk dikirim ke tracker.');
  }
  const runDir = dirname(targetReport.htmlPath);
  const reportJson = JSON.parse(
    await readFile(join(runDir, 'report.json'), 'utf-8'),
  ) as SuiteRunResult;
  let junitXml: string | undefined;
  try {
    junitXml = await readFile(join(runDir, 'junit.xml'), 'utf-8');
  } catch {
    // Optional JUnit XML file
  }
  const res = await publishToTracker(
    {
      provider: settings.trackerProvider,
      baseUrl: settings.trackerBaseUrl,
      username: settings.trackerUsername || undefined,
      token,
      projectKey: settings.trackerProjectKey || undefined,
      testRailRunId: settings.trackerTestRailRunId || undefined,
      azureProject: settings.trackerProjectKey || undefined,
    },
    reportJson,
    junitXml,
  );
  return { ok: res.ok, message: res.message };
}
