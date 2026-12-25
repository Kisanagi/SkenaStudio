import type { Profile } from '@skena/schema';
import { Plus, Trash2 } from 'lucide-react';
import { useMemo, useState } from 'react';
import {
  coerceProfileVarValue,
  detectProfileVarKind,
  DraftProfileSchema,
  type ProfileVarKind,
} from '../../lib/editor-drafts.js';

interface Props {
  content: string;
  onChange: (next: string) => void;
}

export function ProfileEditor({ content, onChange }: Props) {
  const [newKey, setNewKey] = useState('');
  const [newKind, setNewKind] = useState<ProfileVarKind>('string');
  const [newVal, setNewVal] = useState('');

  const parsed = useMemo(() => {
    try {
      return { ok: true as const, data: DraftProfileSchema.parse(JSON.parse(content)) };
    } catch (err) {
      return { ok: false as const, error: err instanceof Error ? err.message : String(err) };
    }
  }, [content]);

  if (!parsed.ok) {
    return <div style={{ color: 'var(--danger)' }}>Invalid Profile JSON: {parsed.error}</div>;
  }

  const update = (updater: (p: Profile) => Profile) => {
    onChange(`${JSON.stringify(updater(parsed.data), null, 2)}\n`);
  };

  const entries = Object.entries(parsed.data.variables);

  const addVariable = () => {
    const key = newKey.trim();
    if (!key) return;
    update((p) => ({
      ...p,
      variables: {
        ...p.variables,
        [key]: coerceProfileVarValue(newKind === 'boolean' && !newVal ? 'false' : newVal, newKind),
      },
    }));
    setNewKey('');
    setNewVal('');
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
      <div style={{ display: 'flex', gap: 12 }}>
        <div className="field" style={{ flex: 1 }}>
          <label>Profile Name</label>
          <input
            value={parsed.data.name}
            onChange={(e) => update((p) => ({ ...p, name: e.target.value }))}
          />
        </div>
        <div className="field" style={{ flex: 2 }}>
          <label>Description</label>
          <input
            value={parsed.data.description ?? ''}
            onChange={(e) => update((p) => ({ ...p, description: e.target.value }))}
          />
        </div>
      </div>

      <table className="grid">
        <thead>
          <tr>
            <th style={{ width: 200 }}>Variable Name</th>
            <th style={{ width: 110 }}>Type</th>
            <th>Value</th>
            <th style={{ width: 50 }}></th>
          </tr>
        </thead>
        <tbody>
          {entries.map(([key, value]) => {
            const kind = detectProfileVarKind(value);
            return (
              <tr key={key}>
                <td>
                  <code>{key}</code>
                </td>
                <td>
                  <select
                    style={{ width: '100%' }}
                    value={kind}
                    onChange={(e) => {
                      const nextKind = e.target.value as ProfileVarKind;
                      update((p) => ({
                        ...p,
                        variables: {
                          ...p.variables,
                          [key]: coerceProfileVarValue(String(value), nextKind),
                        },
                      }));
                    }}
                  >
                    <option value="string">string</option>
                    <option value="number">number</option>
                    <option value="boolean">boolean</option>
                  </select>
                </td>
                <td>
                  {kind === 'boolean' ? (
                    <select
                      style={{ width: '100%' }}
                      value={String(value)}
                      onChange={(e) =>
                        update((p) => ({
                          ...p,
                          variables: { ...p.variables, [key]: e.target.value === 'true' },
                        }))
                      }
                    >
                      <option value="true">true</option>
                      <option value="false">false</option>
                    </select>
                  ) : (
                    <input
                      type={kind === 'number' ? 'number' : 'text'}
                      style={{ width: '100%' }}
                      value={String(value)}
                      onChange={(e) => {
                        const nextVal = coerceProfileVarValue(e.target.value, kind);
                        update((p) => ({
                          ...p,
                          variables: { ...p.variables, [key]: nextVal },
                        }));
                      }}
                    />
                  )}
                </td>
                <td>
                  <button
                    className="btn-icon"
                    onClick={() =>
                      update((p) => {
                        const next = { ...p.variables };
                        delete next[key];
                        return { ...p, variables: next };
                      })
                    }
                  >
                    <Trash2 size={14} />
                  </button>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>

      <div style={{ display: 'flex', gap: 8 }}>
        <input
          placeholder="New variable key"
          value={newKey}
          onChange={(e) => setNewKey(e.target.value)}
        />
        <select
          value={newKind}
          onChange={(e) => {
            const k = e.target.value as ProfileVarKind;
            setNewKind(k);
            if (k === 'boolean') setNewVal('true');
          }}
        >
          <option value="string">string</option>
          <option value="number">number</option>
          <option value="boolean">boolean</option>
        </select>
        {newKind === 'boolean' ? (
          <select value={newVal || 'true'} onChange={(e) => setNewVal(e.target.value)}>
            <option value="true">true</option>
            <option value="false">false</option>
          </select>
        ) : (
          <input
            type={newKind === 'number' ? 'number' : 'text'}
            placeholder="Value"
            value={newVal}
            onChange={(e) => setNewVal(e.target.value)}
            style={{ flex: 1 }}
          />
        )}
        <button className="btn btn-primary" onClick={addVariable}>
          <Plus size={14} /> Add Variable
        </button>
      </div>
    </div>
  );
}
