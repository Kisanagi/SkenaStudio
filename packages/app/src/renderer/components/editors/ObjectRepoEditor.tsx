import { SelectorTypeSchema, type SelectorType, type TestObject } from '@skena/schema';
import { Crosshair, Plus, Trash2 } from 'lucide-react';
import { useMemo, useState } from 'react';
import { DraftTestObjectSchema } from '../../lib/editor-drafts.js';
import { mergeRepickedSelectors, parsePlaywrightLocator } from '../../lib/locator-parser.js';
import { useIdeStore } from '../../store/useIdeStore.js';

interface Props {
  content: string;
  onChange: (next: string) => void;
}

const SELECTOR_TYPES = SelectorTypeSchema.options;

export function ObjectRepoEditor({ content, onChange }: Props) {
  const openRepickModal = useIdeStore((s) => s.openRepickModal);
  const [notice, setNotice] = useState<string | null>(null);
  const parsed = useMemo(() => {
    try {
      return { ok: true as const, data: DraftTestObjectSchema.parse(JSON.parse(content)) };
    } catch (err) {
      return { ok: false as const, error: err instanceof Error ? err.message : String(err) };
    }
  }, [content]);

  if (!parsed.ok) {
    return <div style={{ color: 'var(--danger)' }}>Invalid Test Object JSON: {parsed.error}</div>;
  }

  const update = (updater: (obj: TestObject) => TestObject) => {
    onChange(`${JSON.stringify(updater(parsed.data), null, 2)}\n`);
  };

  const hasEmptyRequiredField =
    !parsed.data.id.trim() ||
    !parsed.data.name.trim() ||
    parsed.data.selectors.some((s) => !s.value.trim());

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
      <div style={{ display: 'flex', gap: 12 }}>
        <div className="field" style={{ flex: 1 }}>
          <label>Object ID</label>
          <input
            value={parsed.data.id}
            onChange={(e) => update((o) => ({ ...o, id: e.target.value }))}
          />
        </div>
        <div className="field" style={{ flex: 1 }}>
          <label>Name</label>
          <input
            value={parsed.data.name}
            onChange={(e) => update((o) => ({ ...o, name: e.target.value }))}
          />
        </div>
        <div className="field" style={{ flex: 1 }}>
          <label>Frame Selector (optional)</label>
          <input
            value={parsed.data.frame ?? ''}
            placeholder="iframe#main"
            onChange={(e) => update((o) => ({ ...o, frame: e.target.value || null }))}
          />
        </div>
      </div>

      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <strong>Selector Candidates</strong>
        <div style={{ display: 'flex', gap: 6 }}>
          <button
            className="btn"
            onClick={() =>
              openRepickModal(parsed.data.id, (el) => {
                update((o) => ({
                  ...o,
                  frame: el.frame ?? o.frame,
                  selectors: mergeRepickedSelectors(o.selectors, el.selectors),
                }));
                setNotice(
                  `Updated "${parsed.data.id}" dari Web Spy (${el.selectors.length} selector baru).`,
                );
              })
            }
          >
            <Crosshair size={14} /> Re-pick Element
          </button>
          <button
            className="btn btn-primary"
            onClick={() =>
              update((o) => ({
                ...o,
                selectors: [...o.selectors, { type: 'css', value: '', score: 0.7 }],
              }))
            }
          >
            <Plus size={14} /> Add Selector
          </button>
        </div>
      </div>

      {notice && <div style={{ fontSize: 12, color: 'var(--success)' }}>{notice}</div>}
      {hasEmptyRequiredField && (
        <div style={{ fontSize: 12, color: 'var(--warning)' }}>
          Lengkapi Object ID, Name, dan semua Selector Value sebelum menyimpan dan menjalankan test.
        </div>
      )}

      <table className="grid">
        <thead>
          <tr>
            <th style={{ width: 140 }}>Type</th>
            <th>Value</th>
            <th style={{ width: 90 }}>Score (0–1)</th>
            <th style={{ width: 50 }}></th>
          </tr>
        </thead>
        <tbody>
          {parsed.data.selectors.map((sel, idx) => (
            <tr key={idx}>
              <td>
                <select
                  style={{ width: '100%' }}
                  value={sel.type}
                  onChange={(e) =>
                    update((o) => ({
                      ...o,
                      selectors: o.selectors.map((s, i) =>
                        i === idx ? { ...s, type: e.target.value as SelectorType } : s,
                      ),
                    }))
                  }
                >
                  {SELECTOR_TYPES.map((t) => (
                    <option key={t} value={t}>
                      {t}
                    </option>
                  ))}
                </select>
              </td>
              <td>
                <input
                  style={{
                    width: '100%',
                    borderColor: !sel.value.trim() ? 'var(--warning)' : undefined,
                  }}
                  value={sel.value}
                  placeholder='CSS, XPath, atau paste page.get_by_role("button", name="...")'
                  onChange={(e) => {
                    const converted = parsePlaywrightLocator(e.target.value);
                    if (converted) {
                      setNotice(`Auto-converted ke ${converted.type}: ${converted.value}`);
                    }
                    update((o) => ({
                      ...o,
                      selectors: o.selectors.map((s, i) =>
                        i === idx
                          ? converted
                            ? { ...s, type: converted.type, value: converted.value }
                            : { ...s, value: e.target.value }
                          : s,
                      ),
                    }));
                  }}
                />
              </td>
              <td>
                <input
                  type="number"
                  step="0.05"
                  min="0"
                  max="1"
                  style={{ width: '100%' }}
                  value={sel.score}
                  onChange={(e) =>
                    update((o) => ({
                      ...o,
                      selectors: o.selectors.map((s, i) =>
                        i === idx ? { ...s, score: Number(e.target.value) } : s,
                      ),
                    }))
                  }
                />
              </td>
              <td>
                <button
                  className="btn-icon"
                  disabled={parsed.data.selectors.length <= 1}
                  onClick={() =>
                    update((o) => ({
                      ...o,
                      selectors: o.selectors.filter((_, i) => i !== idx),
                    }))
                  }
                >
                  <Trash2 size={14} />
                </button>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
