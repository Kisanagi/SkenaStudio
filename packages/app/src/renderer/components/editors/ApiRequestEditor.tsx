import {
  ApiRequestSchema,
  HttpMethodSchema,
  type ApiAuth,
  type ApiRequest,
  type HttpMethod,
} from '@skena/schema';
import { Plus, Send, Trash2 } from 'lucide-react';
import { useMemo, useState } from 'react';
import type { ApiResponseResult } from '../../../shared/ipc.js';
import { useIdeStore } from '../../store/useIdeStore.js';

interface Props {
  content: string;
  onChange: (next: string) => void;
}

const HTTP_METHODS = HttpMethodSchema.options;

export function ApiRequestEditor({ content, onChange }: Props) {
  const { project, selectedProfile } = useIdeStore();
  const [sending, setSending] = useState(false);
  const [response, setResponse] = useState<ApiResponseResult | null>(null);
  const [newHeaderKey, setNewHeaderKey] = useState('');
  const [newHeaderVal, setNewHeaderVal] = useState('');

  const parsed = useMemo(() => {
    try {
      return { ok: true as const, data: ApiRequestSchema.parse(JSON.parse(content)) };
    } catch (err) {
      return { ok: false as const, error: err instanceof Error ? err.message : String(err) };
    }
  }, [content]);

  if (!parsed.ok) {
    return <div style={{ color: 'var(--danger)' }}>Invalid API Request JSON: {parsed.error}</div>;
  }

  const req = parsed.data;
  const update = (updater: (r: ApiRequest) => ApiRequest) => {
    onChange(`${JSON.stringify(updater(req), null, 2)}\n`);
  };

  const handleSend = async () => {
    if (!project) return;
    setSending(true);
    setResponse(null);
    try {
      const res = await window.skena?.sendApiRequest({
        projectDir: project.rootDir,
        profileName: selectedProfile,
        request: req,
      });
      if (res) setResponse(res);
    } finally {
      setSending(false);
    }
  };

  const setAuthType = (type: ApiAuth['type']) => {
    let auth: ApiAuth;
    if (type === 'bearer') auth = { type: 'bearer', token: '' };
    else if (type === 'basic') auth = { type: 'basic', username: '', password: '' };
    else if (type === 'apiKey') auth = { type: 'apiKey', headerName: 'X-API-Key', value: '' };
    else auth = { type: 'none' };
    update((r) => ({ ...r, auth }));
  };

  const addHeader = () => {
    const k = newHeaderKey.trim();
    if (!k) return;
    update((r) => ({ ...r, headers: { ...r.headers, [k]: newHeaderVal } }));
    setNewHeaderKey('');
    setNewHeaderVal('');
  };

  const formatResponseBody = (body: string) => {
    try {
      return JSON.stringify(JSON.parse(body), null, 2);
    } catch {
      return body;
    }
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
      <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
        <select
          value={req.protocol}
          onChange={(e) => update((r) => ({ ...r, protocol: e.target.value as 'rest' | 'soap' }))}
        >
          <option value="rest">REST</option>
          <option value="soap">SOAP</option>
        </select>

        <select
          value={req.method}
          onChange={(e) => update((r) => ({ ...r, method: e.target.value as HttpMethod }))}
        >
          {HTTP_METHODS.map((m) => (
            <option key={m} value={m}>
              {m}
            </option>
          ))}
        </select>

        <input
          value={req.url}
          onChange={(e) => update((r) => ({ ...r, url: e.target.value }))}
          placeholder="https://api.example.com/v1/users"
          style={{ flex: 1 }}
        />

        <button className="btn btn-primary" disabled={sending} onClick={() => void handleSend()}>
          <Send size={14} /> {sending ? 'Sending…' : 'Send'}
        </button>
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
        <div className="field">
          <label>Auth Type</label>
          <select
            value={req.auth.type}
            onChange={(e) => setAuthType(e.target.value as ApiAuth['type'])}
          >
            <option value="none">None</option>
            <option value="bearer">Bearer Token</option>
            <option value="basic">Basic Auth</option>
            <option value="apiKey">API Key Header</option>
          </select>
        </div>

        {req.auth.type === 'bearer' && (
          <div className="field">
            <label>Bearer Token</label>
            <input
              value={req.auth.token}
              onChange={(e) =>
                update((r) => ({ ...r, auth: { type: 'bearer', token: e.target.value } }))
              }
            />
          </div>
        )}

        {req.auth.type === 'basic' && (
          <div style={{ display: 'flex', gap: 8 }}>
            <div className="field" style={{ flex: 1 }}>
              <label>Username</label>
              <input
                value={req.auth.username}
                onChange={(e) =>
                  update((r) => ({
                    ...r,
                    auth: {
                      type: 'basic',
                      username: e.target.value,
                      password: r.auth.type === 'basic' ? r.auth.password : '',
                    },
                  }))
                }
              />
            </div>
            <div className="field" style={{ flex: 1 }}>
              <label>Password</label>
              <input
                type="password"
                value={req.auth.password}
                onChange={(e) =>
                  update((r) => ({
                    ...r,
                    auth: {
                      type: 'basic',
                      username: r.auth.type === 'basic' ? r.auth.username : '',
                      password: e.target.value,
                    },
                  }))
                }
              />
            </div>
          </div>
        )}

        {req.auth.type === 'apiKey' && (
          <div style={{ display: 'flex', gap: 8 }}>
            <div className="field" style={{ flex: 1 }}>
              <label>Header Name</label>
              <input
                value={req.auth.headerName}
                onChange={(e) =>
                  update((r) => ({
                    ...r,
                    auth: {
                      type: 'apiKey',
                      headerName: e.target.value,
                      value: r.auth.type === 'apiKey' ? r.auth.value : '',
                    },
                  }))
                }
              />
            </div>
            <div className="field" style={{ flex: 1 }}>
              <label>Value</label>
              <input
                value={req.auth.value}
                onChange={(e) =>
                  update((r) => ({
                    ...r,
                    auth: {
                      type: 'apiKey',
                      headerName: r.auth.type === 'apiKey' ? r.auth.headerName : 'X-API-Key',
                      value: e.target.value,
                    },
                  }))
                }
              />
            </div>
          </div>
        )}
      </div>

      <div>
        <strong>Headers</strong>
        <table className="grid" style={{ marginTop: 6 }}>
          <thead>
            <tr>
              <th style={{ width: 200 }}>Header</th>
              <th>Value</th>
              <th style={{ width: 44 }}></th>
            </tr>
          </thead>
          <tbody>
            {Object.entries(req.headers).map(([k, v]) => (
              <tr key={k}>
                <td>
                  <code>{k}</code>
                </td>
                <td>
                  <input
                    style={{ width: '100%' }}
                    value={v}
                    onChange={(e) =>
                      update((r) => ({ ...r, headers: { ...r.headers, [k]: e.target.value } }))
                    }
                  />
                </td>
                <td>
                  <button
                    className="btn-icon"
                    onClick={() =>
                      update((r) => {
                        const next = { ...r.headers };
                        delete next[k];
                        return { ...r, headers: next };
                      })
                    }
                  >
                    <Trash2 size={13} />
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        <div style={{ display: 'flex', gap: 8, marginTop: 6 }}>
          <input
            placeholder="Header name"
            value={newHeaderKey}
            onChange={(e) => setNewHeaderKey(e.target.value)}
          />
          <input
            placeholder="Header value"
            value={newHeaderVal}
            onChange={(e) => setNewHeaderVal(e.target.value)}
            style={{ flex: 1 }}
          />
          <button className="btn" onClick={addHeader}>
            <Plus size={13} /> Add Header
          </button>
        </div>
      </div>

      <div className="field">
        <label>Request Body ({req.protocol === 'soap' ? 'XML/SOAP' : 'JSON / Text'})</label>
        <textarea
          rows={6}
          style={{ fontFamily: 'Consolas, monospace' }}
          value={req.body ?? ''}
          onChange={(e) => update((r) => ({ ...r, body: e.target.value || undefined }))}
        />
      </div>

      {response && (
        <div
          style={{
            border: '1px solid var(--border)',
            borderRadius: 6,
            padding: 12,
            background: 'var(--bg-surface)',
          }}
        >
          {response.ok ? (
            <>
              <div style={{ display: 'flex', gap: 10, alignItems: 'center', marginBottom: 8 }}>
                <strong>Response</strong>
                <span className={`badge ${response.status < 400 ? 'passed' : 'failed'}`}>
                  {response.status} {response.statusText}
                </span>
                <span style={{ color: 'var(--text-secondary)', fontSize: 12 }}>
                  {response.durationMs} ms
                </span>
              </div>
              <pre
                style={{
                  margin: 0,
                  padding: 10,
                  background: 'var(--bg-elevated)',
                  borderRadius: 4,
                  maxHeight: 260,
                  overflow: 'auto',
                  fontSize: 12,
                }}
              >
                {formatResponseBody(response.body)}
              </pre>
            </>
          ) : (
            <div style={{ color: 'var(--danger)' }}>Request error: {response.error}</div>
          )}
        </div>
      )}
    </div>
  );
}
