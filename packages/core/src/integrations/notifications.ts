import type { SuiteRunResult } from '../types.js';

export type NotificationChannel = 'slack' | 'teams' | 'discord' | 'email';

export interface NotificationConfig {
  channel: NotificationChannel;
  webhookUrl: string;
  /** Optional Bearer / API key (used for email webhook services such as Resend/Mailgun/custom relay). */
  apiKey?: string;
  emailFrom?: string;
  emailTo?: string;
}

export interface NotificationDispatchResult {
  channel: NotificationChannel;
  ok: boolean;
  status: number;
  message: string;
}

export function buildNotificationPayload(
  config: NotificationConfig,
  result: SuiteRunResult,
): { headers: Record<string, string>; body: Record<string, unknown> } {
  const passed = result.cases.filter((c) => c.status === 'passed').length;
  const failed = result.cases.filter((c) => c.status === 'failed').length;
  const total = result.cases.length;
  const icon = result.status === 'passed' ? '✅' : '❌';
  const headline = `${icon} Skena: ${result.suiteName} — ${result.status.toUpperCase()}`;
  const detail = `Project: ${result.projectName} | Passed: ${passed}/${total} | Failed: ${failed} | Browser: ${result.browser} | Profile: ${result.profile} | Duration: ${result.durationMs}ms`;

  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  if (config.apiKey) {
    headers.Authorization = `Bearer ${config.apiKey}`;
  }

  switch (config.channel) {
    case 'slack':
      return {
        headers,
        body: {
          text: `${headline}\n${detail}`,
          blocks: [
            { type: 'header', text: { type: 'plain_text', text: headline } },
            { type: 'section', text: { type: 'mrkdwn', text: detail } },
          ],
        },
      };
    case 'teams':
      return {
        headers,
        body: {
          '@type': 'MessageCard',
          '@context': 'http://schema.org/extensions',
          themeColor: result.status === 'passed' ? '12B76A' : 'EF4444',
          summary: headline,
          title: headline,
          text: detail,
        },
      };
    case 'discord':
      return {
        headers,
        body: {
          content: headline,
          embeds: [
            {
              title: result.suiteName,
              description: detail,
              color: result.status === 'passed' ? 0x12b76a : 0xef4444,
              timestamp: result.finishedAt,
            },
          ],
        },
      };
    case 'email':
      return {
        headers,
        body: {
          from: config.emailFrom ?? 'skena-bot@localhost',
          to: (config.emailTo ?? '')
            .split(',')
            .map((s) => s.trim())
            .filter(Boolean),
          subject: headline,
          text: `${headline}\n\n${detail}`,
        },
      };
  }
}

const NOTIFICATION_HTTP_TIMEOUT_MS = 15000;

export async function sendRunNotification(
  config: NotificationConfig,
  result: SuiteRunResult,
): Promise<NotificationDispatchResult> {
  if (!config.webhookUrl.trim()) {
    throw new Error(`Notification channel "${config.channel}" requires a webhookUrl.`);
  }
  const { headers, body } = buildNotificationPayload(config, result);
  const res = await fetch(config.webhookUrl, {
    method: 'POST',
    headers,
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(NOTIFICATION_HTTP_TIMEOUT_MS),
  });
  const text = await res.text().catch(() => '');
  return {
    channel: config.channel,
    ok: res.ok,
    status: res.status,
    message: res.ok
      ? `Notification delivered via ${config.channel} (HTTP ${res.status})`
      : `${config.channel} webhook failed (HTTP ${res.status}): ${text}`,
  };
}
