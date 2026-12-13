import {
  SelectorTypeSchema,
  TestObjectSchema,
  type SelectorType,
  type TestObject,
} from '@skena/schema';
import { Plus, Trash2 } from 'lucide-react';
import { useMemo } from 'react';

interface Props {
  content: string;
  onChange: (next: string) => void;
}

const SELECTOR_TYPES = SelectorTypeSchema.options;

export function ObjectRepoEditor({ content, onChange }: Props) {
  const parsed = useMemo(() => {
    try {
      return { ok: true as const, data: TestObjectSchema.parse(JSON.parse(content)) };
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
                  style={{ width: '100%' }}
                  value={sel.value}
                  onChange={(e) =>
                    update((o) => ({
                      ...o,
                      selectors: o.selectors.map((s, i) =>
                        i === idx ? { ...s, value: e.target.value } : s,
                      ),
                    }))
                  }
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
