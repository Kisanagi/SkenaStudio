import type { EngineEvent } from './events.js';

const SENSITIVE_KEY_RE =
  /(password|passwd|pwd|secret|token|api[-_]?key|auth|bearer|credential|private[-_]?key|access[-_]?key)/i;
const MIN_SECRET_LENGTH = 3;
export const MASKED_PLACEHOLDER = '***';

export function isSensitiveKey(key: string): boolean {
  return SENSITIVE_KEY_RE.test(key);
}

export function collectSecretValues(
  records: Array<Record<string, unknown> | undefined>,
  extraSecrets?: Iterable<string>,
): Set<string> {
  const secrets = new Set<string>();
  if (extraSecrets) {
    for (const s of extraSecrets) {
      if (s && s.length >= MIN_SECRET_LENGTH) secrets.add(s);
    }
  }

  const visit = (obj: Record<string, unknown>) => {
    for (const [k, v] of Object.entries(obj)) {
      if (isSensitiveKey(k) && typeof v === 'string' && v.trim().length >= MIN_SECRET_LENGTH) {
        secrets.add(v);
      } else if (v && typeof v === 'object' && !Array.isArray(v)) {
        visit(v as Record<string, unknown>);
      }
    }
  };

  for (const rec of records) {
    if (rec) visit(rec);
  }
  return secrets;
}

export function maskSecretsInString(text: string, secrets: ReadonlySet<string>): string {
  if (!text || secrets.size === 0) return text;
  let out = text;
  // Sort longest-first so shorter substrings don't break masking of longer secrets
  const ordered = Array.from(secrets).sort((a, b) => b.length - a.length);
  for (const secret of ordered) {
    if (secret.length >= MIN_SECRET_LENGTH && out.includes(secret)) {
      out = out.split(secret).join(MASKED_PLACEHOLDER);
    }
  }
  return out;
}

export function maskSecretVariables(
  vars: Record<string, unknown>,
  secrets: ReadonlySet<string>,
): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(vars)) {
    if (isSensitiveKey(k) && v !== undefined && v !== null && String(v).length > 0) {
      out[k] = MASKED_PLACEHOLDER;
    } else if (typeof v === 'string') {
      out[k] = maskSecretsInString(v, secrets);
    } else {
      out[k] = v;
    }
  }
  return out;
}

export function maskSecretsInEvent(event: EngineEvent, secrets: ReadonlySet<string>): EngineEvent {
  if (secrets.size === 0 && event.type !== 'debug:paused') return event;
  switch (event.type) {
    case 'log':
      return { ...event, message: maskSecretsInString(event.message, secrets) };
    case 'step:pass':
      return event.message
        ? { ...event, message: maskSecretsInString(event.message, secrets) }
        : event;
    case 'step:fail':
      return { ...event, error: maskSecretsInString(event.error, secrets) };
    case 'debug:paused':
      return {
        ...event,
        variables: maskSecretVariables(event.variables, secrets),
        profileVariables: maskSecretVariables(event.profileVariables, secrets),
      };
    default:
      return event;
  }
}
