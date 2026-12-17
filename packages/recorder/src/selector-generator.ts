import type { SelectorCandidate } from '@skena/schema';
import { z } from 'zod';

export const MatchCountsSchema = z.object({
  testId: z.number().int().min(0).optional(),
  customTestAttr: z.number().int().min(0).optional(),
  id: z.number().int().min(0).optional(),
  role: z.number().int().min(0).optional(),
  label: z.number().int().min(0).optional(),
  placeholder: z.number().int().min(0).optional(),
  name: z.number().int().min(0).optional(),
  cssPath: z.number().int().min(0).optional(),
  text: z.number().int().min(0).optional(),
});

export const ElementSnapshotSchema = z.object({
  tag: z.string().min(1),
  id: z.string().optional(),
  testId: z.string().optional(),
  customTestAttr: z
    .object({
      name: z.string().regex(/^[a-zA-Z0-9_-]+$/),
      value: z.string().min(1),
    })
    .optional(),
  name: z.string().optional(),
  role: z.string().optional(),
  ariaLabel: z.string().optional(),
  placeholder: z.string().optional(),
  labelText: z.string().optional(),
  text: z.string().optional(),
  cssPath: z.string().optional(),
  xpath: z.string().optional(),
  frameSelector: z.string().nullable().default(null),
  inputType: z.string().optional(),
  matchCounts: MatchCountsSchema.optional(),
});

export type ElementSnapshot = z.infer<typeof ElementSnapshotSchema>;

const DYNAMIC_ID_PATTERNS = [
  /^[0-9a-f]{8}-[0-9a-f]{4}-/i, // UUID
  /\d{5,}/, // long numeric suffix
  /^(:r[0-9a-z]+:|ember\d+|react-select-\d+|mui-\d+)$/i,
];

export function isLikelyDynamicId(id: string): boolean {
  return DYNAMIC_ID_PATTERNS.some((re) => re.test(id));
}

function escapeSingleQuotes(val: string): string {
  return val.replace(/\\/g, '\\\\').replace(/'/g, "\\'");
}

function escapeDoubleQuotes(val: string): string {
  return val.replace(/\\/g, '\\\\').replace(/"/g, '\\"');
}

function adjustScoreForUniqueness(score: number, matchCount?: number): number {
  if (matchCount !== undefined && matchCount > 1) {
    return Math.round(Math.min(score * 0.35, 0.35) * 100) / 100;
  }
  return score;
}

function inferRole(snap: ElementSnapshot): string | undefined {
  if (snap.role) return snap.role;
  const tag = snap.tag.toLowerCase();
  if (tag === 'button') return 'button';
  if (tag === 'a') return 'link';
  if (tag === 'select') return 'combobox';
  if (tag === 'textarea') return 'textbox';
  if (tag === 'input') {
    const t = (snap.inputType ?? 'text').toLowerCase();
    if (t === 'checkbox') return 'checkbox';
    if (t === 'radio') return 'radio';
    if (t === 'submit' || t === 'button') return 'button';
    return 'textbox';
  }
  return undefined;
}

export function generateSelectors(snapshot: ElementSnapshot): SelectorCandidate[] {
  const candidates: SelectorCandidate[] = [];
  const seen = new Set<string>();

  const push = (candidate: SelectorCandidate) => {
    const key = `${candidate.type}:${candidate.value}`;
    if (!candidate.value.trim() || seen.has(key)) return;
    seen.add(key);
    candidates.push(candidate);
  };

  const counts = snapshot.matchCounts;

  if (snapshot.testId) {
    push({
      type: 'testid',
      value: snapshot.testId,
      score: adjustScoreForUniqueness(0.98, counts?.testId),
    });
  }

  if (snapshot.customTestAttr) {
    push({
      type: 'css',
      value: `[${snapshot.customTestAttr.name}="${escapeDoubleQuotes(snapshot.customTestAttr.value)}"]`,
      score: adjustScoreForUniqueness(0.97, counts?.customTestAttr),
    });
  }

  const role = inferRole(snapshot);
  const accessibleName = (snapshot.ariaLabel ?? snapshot.labelText ?? snapshot.text ?? '').trim();
  if (role && accessibleName && accessibleName.length <= 60) {
    push({
      type: 'role',
      value: `${role}[name='${escapeSingleQuotes(accessibleName)}']`,
      score: adjustScoreForUniqueness(0.95, counts?.role),
    });
  }

  if (snapshot.id) {
    const dynamic = isLikelyDynamicId(snapshot.id);
    push({
      type: 'id',
      value: snapshot.id,
      score: adjustScoreForUniqueness(dynamic ? 0.55 : 0.9, counts?.id),
    });
  }

  if (snapshot.labelText && snapshot.labelText.trim().length <= 60) {
    push({
      type: 'label',
      value: snapshot.labelText.trim(),
      score: adjustScoreForUniqueness(0.86, counts?.label),
    });
  }

  if (snapshot.placeholder && snapshot.placeholder.trim().length <= 60) {
    push({
      type: 'placeholder',
      value: snapshot.placeholder.trim(),
      score: adjustScoreForUniqueness(0.84, counts?.placeholder),
    });
  }

  if (snapshot.name) {
    push({
      type: 'css',
      value: `${snapshot.tag.toLowerCase()}[name='${escapeSingleQuotes(snapshot.name)}']`,
      score: adjustScoreForUniqueness(0.82, counts?.name),
    });
  }

  if (snapshot.cssPath) {
    push({
      type: 'css',
      value: snapshot.cssPath,
      score: adjustScoreForUniqueness(0.72, counts?.cssPath),
    });
  }

  if (snapshot.text && snapshot.text.trim().length > 0 && snapshot.text.trim().length <= 50) {
    push({
      type: 'text',
      value: snapshot.text.trim(),
      score: adjustScoreForUniqueness(0.68, counts?.text),
    });
  }

  if (snapshot.xpath) {
    push({ type: 'xpath', value: snapshot.xpath, score: 0.55 });
  }

  if (candidates.length === 0) {
    push({ type: 'css', value: snapshot.tag.toLowerCase(), score: 0.2 });
  }

  return candidates.sort((a, b) => b.score - a.score);
}

export function suggestObjectId(snapshot: ElementSnapshot): string {
  const tag = snapshot.tag.toLowerCase();
  const prefix =
    tag === 'button' || snapshot.inputType === 'submit'
      ? 'btn'
      : tag === 'input' || tag === 'textarea'
        ? 'input'
        : tag === 'select'
          ? 'select'
          : tag === 'a'
            ? 'link'
            : 'el';

  const rawLabel =
    snapshot.testId ||
    snapshot.customTestAttr?.value ||
    snapshot.id ||
    snapshot.name ||
    snapshot.ariaLabel ||
    snapshot.labelText ||
    snapshot.text ||
    tag;

  const words = rawLabel
    .replace(/[^a-zA-Z0-9]+/g, ' ')
    .trim()
    .split(/\s+/)
    .slice(0, 4)
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1).toLowerCase())
    .join('');

  return `${prefix}${words || 'Element'}`;
}
