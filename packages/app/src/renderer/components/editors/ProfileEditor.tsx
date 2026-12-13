import { ProfileSchema, type Profile, type ProfileValue } from '@skena/schema';
import { Plus, Trash2 } from 'lucide-react';
import { useMemo, useState } from 'react';

interface Props {
  content: string;
  onChange: (next: string) => void;
}

export function ProfileEditor({ content, onChange }: Props) {
  const [newKey, setNewKey] = useState('');
  const [newVal, setNewVal] = useState('');

  const parsed = useMemo(() => {
    try {
      return { ok: true as const, data: ProfileSchema.parse(JSON.parse(content)) };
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
      variables: { ...p.variables, [key]: newVal },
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
            <th style={{ width: 220 }}>Variable Name</th>
            <th>Value</th>
            <th style={{ width: 50 }}></th>
          </tr>
        </thead>
        <tbody>
          {entries.map(([key, value]) => (
            <tr key={key}>
              <td>
                <code>{key}</code>
              </td>
              <td>
                <input
                  style={{ width: '100%' }}
                  value={String(value)}
                  onChange={(e) => {
                    const nextVal: ProfileValue = e.target.value;
                    update((p) => ({
                      ...p,
                      variables: { ...p.variables, [key]: nextVal },
                    }));
                  }}
                />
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
          ))}
        </tbody>
      </table>

      <div style={{ display: 'flex', gap: 8 }}>
        <input
          placeholder="New variable key"
          value={newKey}
          onChange={(e) => setNewKey(e.target.value)}
        />
        <input
          placeholder="Value"
          value={newVal}
          onChange={(e) => setNewVal(e.target.value)}
          style={{ flex: 1 }}
        />
        <button className="btn btn-primary" onClick={addVariable}>
          <Plus size={14} /> Add Variable
        </button>
      </div>
    </div>
  );
}
