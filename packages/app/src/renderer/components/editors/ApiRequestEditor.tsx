import { HttpMethodSchema, type ApiAuth, type ApiRequest, type HttpMethod } from '@skena/schema';
import { Braces, Check, Copy, Plus, Send, Trash2 } from 'lucide-react';
import { useMemo, useState } from 'react';
import type { ApiResponseResult } from '../../../shared/ipc.js';
import {
  buildUrlWithQueryParams,
  contentTypeForBodyMode,
  findHeaderKeyCaseInsensitive,
  inferBodyMode,
  isValidJsonBody,
  parseCurlCommand,
  parseFormUrlEncoded,
  parseQueryParamsFromUrl,
  serializeFormUrlEncoded,
  setHeaderCaseInsensitive,
  type BodyMode,
  type KeyValueRow,
} from '../../lib/api-editor-utils.js';
import { DraftApiRequestSchema } from '../../lib/editor-drafts.js';
import { useIdeStore } from '../../store/useIdeStore.js';

interface Props {
  content: string;
  onChange: (next: string) => void;
}

type RequestTab = 'params' | 'headers' | 'auth' | 'body';
type ResponseTab = 'body' | 'headers';

const HTTP_METHODS = HttpMethodSchema.options;

const BODY_MODES: Array<{ id: BodyMode; label: string }> = [
  { id: 'none', label: 'None' },
  { id: 'json', label: 'JSON' },
  { id: 'form-urlencoded', label: 'Form URL-Encoded' },
  { id: 'xml', label: 'XML' },
  { id: 'text', label: 'Raw Text' },
];

function formatBytes(text: string): string {
  const bytes = new TextEncoder().encode(text).length;
  if (bytes < 1024) return `${bytes} B`;
  return `${(bytes / 1024).toFixed(1)} KB`;
}

export function ApiRequestEditor({ content, onChange }: Props) {
  const { project, selectedProfile } = useIdeStore();
  const [sending, setSending] = useState(false);
  const [response, setResponse] = useState<ApiResponseResult | null>(null);
  const [activeReqTab, setActiveReqTab] = useState<RequestTab>('body');
  const [activeResTab, setActiveResTab] = useState<ResponseTab>('body');
  const [newHeaderKey, setNewHeaderKey] = useState('');
  const [newHeaderVal, setNewHeaderVal] = useState('');
  const [newParamKey, setNewParamKey] = useState('');
  const [newParamVal, setNewParamVal] = useState('');
  const [newFormKey, setNewFormKey] = useState('');
  const [newFormVal, setNewFormVal] = useState('');
  const [importNotice, setImportNotice] = useState<string | null>(null);
  const [copiedResponse, setCopiedResponse] = useState(false);

  const parsed = useMemo(() => {
    try {
      return { ok: true as const, data: DraftApiRequestSchema.parse(JSON.parse(content)) };
    } catch (err) {
      return { ok: false as const, error: err instanceof Error ? err.message : String(err) };
    }
  }, [content]);

  if (!parsed.ok) {
    return <div style={{ color: 'var(--danger)' }}>Invalid API Request JSON: {parsed.error}</div>;
  }

  const req = parsed.data;
  const bodyMode = inferBodyMode(req);
  const queryParams = parseQueryParamsFromUrl(req.url);
  const formRows = bodyMode === 'form-urlencoded' ? parseFormUrlEncoded(req.body) : [];
  const headerEntries = Object.entries(req.headers);
  const hasExplicitContentType = Boolean(findHeaderKeyCaseInsensitive(req.headers, 'Content-Type'));
  const willAutoApplyJsonContentType =
    req.protocol === 'rest' &&
    !hasExplicitContentType &&
    !['GET', 'HEAD'].includes(req.method) &&
    isValidJsonBody(req.body);

  const update = (updater: (r: ApiRequest) => ApiRequest) => {
    onChange(`${JSON.stringify(updater(req), null, 2)}\n`);
  };

  const applyCurlImport = (rawText: string): ApiRequest | null => {
    const imported = parseCurlCommand(rawText);
    if (!imported) return null;

    const nextReq: ApiRequest = {
      ...req,
      url: imported.url,
      method: imported.method ?? req.method,
      headers: { ...req.headers, ...imported.headers },
      body: imported.body !== undefined ? imported.body : req.body,
      auth: imported.auth ?? req.auth,
    };
    onChange(`${JSON.stringify(nextReq, null, 2)}\n`);

    const summary: string[] = [nextReq.method];
    const hdrCount = Object.keys(imported.headers).length;
    if (hdrCount > 0) summary.push(`${hdrCount} header`);
    if (imported.auth) summary.push(`auth ${imported.auth.type}`);
    if (imported.body !== undefined) summary.push('body');
    setImportNotice(`cURL berhasil diimpor (${summary.join(', ')}).`);
    return nextReq;
  };

  const commitPendingDrafts = (baseReq: ApiRequest): ApiRequest => {
    let next = baseReq;
    let changed = false;

    const trimmedCurl = parseCurlCommand(next.url);
    if (trimmedCurl) {
      next = {
        ...next,
        url: trimmedCurl.url,
        method: trimmedCurl.method ?? next.method,
        headers: { ...next.headers, ...trimmedCurl.headers },
        body: trimmedCurl.body !== undefined ? trimmedCurl.body : next.body,
        auth: trimmedCurl.auth ?? next.auth,
      };
      changed = true;
    }

    const pendingHeader = newHeaderKey.trim();
    if (pendingHeader) {
      next = {
        ...next,
        headers: setHeaderCaseInsensitive(next.headers, pendingHeader, newHeaderVal),
      };
      setNewHeaderKey('');
      setNewHeaderVal('');
      changed = true;
    }

    const pendingParam = newParamKey.trim();
    if (pendingParam) {
      const nextParams = [
        ...parseQueryParamsFromUrl(next.url),
        { key: pendingParam, value: newParamVal },
      ];
      next = { ...next, url: buildUrlWithQueryParams(next.url, nextParams) };
      setNewParamKey('');
      setNewParamVal('');
      changed = true;
    }

    const pendingForm = newFormKey.trim();
    if (pendingForm && inferBodyMode(next) === 'form-urlencoded') {
      const nextForm = [...parseFormUrlEncoded(next.body), { key: pendingForm, value: newFormVal }];
      next = { ...next, body: serializeFormUrlEncoded(nextForm) || undefined };
      setNewFormKey('');
      setNewFormVal('');
      changed = true;
    }

    if (changed) {
      onChange(`${JSON.stringify(next, null, 2)}\n`);
    }
    return next;
  };

  const handleSend = async () => {
    if (!project) return;
    const requestToSend = commitPendingDrafts(req);
    setSending(true);
    setResponse(null);
    setCopiedResponse(false);
    try {
      const res = await window.skena?.sendApiRequest({
        projectDir: project.rootDir,
        profileName: selectedProfile,
        request: requestToSend,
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
    update((r) => ({ ...r, headers: setHeaderCaseInsensitive(r.headers, k, newHeaderVal) }));
    setNewHeaderKey('');
    setNewHeaderVal('');
  };

  const updateQueryParams = (rows: KeyValueRow[]) => {
    update((r) => ({ ...r, url: buildUrlWithQueryParams(r.url, rows) }));
  };

  const addParam = () => {
    const k = newParamKey.trim();
    if (!k) return;
    updateQueryParams([...queryParams, { key: k, value: newParamVal }]);
    setNewParamKey('');
    setNewParamVal('');
  };

  const updateFormRows = (rows: KeyValueRow[]) => {
    update((r) => ({ ...r, body: serializeFormUrlEncoded(rows) || undefined }));
  };

  const addFormRow = () => {
    const k = newFormKey.trim();
    if (!k) return;
    updateFormRows([...formRows, { key: k, value: newFormVal }]);
    setNewFormKey('');
    setNewFormVal('');
  };

  const selectBodyMode = (mode: BodyMode) => {
    const ct = contentTypeForBodyMode(mode, req.protocol);
    update((r) => {
      let nextHeaders = { ...r.headers };
      if (ct) {
        nextHeaders = setHeaderCaseInsensitive(nextHeaders, 'Content-Type', ct);
      } else {
        const existingCt = findHeaderKeyCaseInsensitive(nextHeaders, 'Content-Type');
        if (existingCt) delete nextHeaders[existingCt];
      }
      return {
        ...r,
        headers: nextHeaders,
        body: mode === 'none' ? undefined : r.body,
      };
    });
  };

  const formatRequestJson = () => {
    if (!req.body) return;
    try {
      const formatted = JSON.stringify(JSON.parse(req.body), null, 2);
      update((r) => ({ ...r, body: formatted }));
    } catch {
      // Ignore invalid JSON when formatting
    }
  };

  const formatResponseBody = (body: string) => {
    try {
      return JSON.stringify(JSON.parse(body), null, 2);
    } catch {
      return body;
    }
  };

  const copyResponseBody = async () => {
    if (!response || !response.ok) return;
    try {
      await navigator.clipboard.writeText(formatResponseBody(response.body));
      setCopiedResponse(true);
      window.setTimeout(() => setCopiedResponse(false), 1800);
    } catch {
      // Clipboard API may be unavailable
    }
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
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
          onChange={(e) => {
            setImportNotice(null);
            update((r) => ({ ...r, url: e.target.value }));
          }}
          onPaste={(e) => {
            const pasted = e.clipboardData.getData('text');
            if (/^\s*curl(\.exe)?\s+/i.test(pasted)) {
              e.preventDefault();
              applyCurlImport(pasted);
            }
          }}
          onKeyDown={(e) => {
            if (e.key === 'Enter') void handleSend();
          }}
          placeholder="https://api.example.com/v1/users (atau paste perintah cURL)"
          style={{ flex: 1 }}
        />

        <button className="btn btn-primary" disabled={sending} onClick={() => void handleSend()}>
          <Send size={14} /> {sending ? 'Sending…' : 'Send'}
        </button>
      </div>

      {importNotice && (
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            padding: '6px 10px',
            borderRadius: 6,
            background: 'rgba(34, 197, 94, 0.12)',
            border: '1px solid var(--success)',
            fontSize: 12,
          }}
        >
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
            <Check size={13} color="var(--success)" />
            {importNotice}
          </span>
          <button
            className="btn-icon"
            aria-label="Tutup notifikasi"
            onClick={() => setImportNotice(null)}
          >
            ✕
          </button>
        </div>
      )}

      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          gap: 4,
          borderBottom: '1px solid var(--border)',
        }}
      >
        <button
          className={`bottom-tab ${activeReqTab === 'params' ? 'active' : ''}`}
          onClick={() => setActiveReqTab('params')}
        >
          Params ({queryParams.length})
        </button>
        <button
          className={`bottom-tab ${activeReqTab === 'headers' ? 'active' : ''}`}
          onClick={() => setActiveReqTab('headers')}
        >
          Headers ({headerEntries.length + (willAutoApplyJsonContentType ? 1 : 0)})
        </button>
        <button
          className={`bottom-tab ${activeReqTab === 'auth' ? 'active' : ''}`}
          onClick={() => setActiveReqTab('auth')}
        >
          Auth {req.auth.type !== 'none' ? `(${req.auth.type})` : ''}
        </button>
        <button
          className={`bottom-tab ${activeReqTab === 'body' ? 'active' : ''}`}
          onClick={() => setActiveReqTab('body')}
        >
          Body {bodyMode !== 'none' ? `(${bodyMode})` : ''}
        </button>
      </div>

      {activeReqTab === 'params' && (
        <div>
          <table className="grid">
            <thead>
              <tr>
                <th style={{ width: 220 }}>Key</th>
                <th>Value</th>
                <th style={{ width: 44 }}></th>
              </tr>
            </thead>
            <tbody>
              {queryParams.map((row, idx) => (
                <tr key={`${idx}-${row.key}`}>
                  <td>
                    <input
                      style={{ width: '100%' }}
                      value={row.key}
                      onChange={(e) =>
                        updateQueryParams(
                          queryParams.map((item, i) =>
                            i === idx ? { ...item, key: e.target.value } : item,
                          ),
                        )
                      }
                    />
                  </td>
                  <td>
                    <input
                      style={{ width: '100%' }}
                      value={row.value}
                      onChange={(e) =>
                        updateQueryParams(
                          queryParams.map((item, i) =>
                            i === idx ? { ...item, value: e.target.value } : item,
                          ),
                        )
                      }
                    />
                  </td>
                  <td>
                    <button
                      className="btn-icon"
                      title="Hapus param"
                      onClick={() => updateQueryParams(queryParams.filter((_, i) => i !== idx))}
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
              placeholder="Param key (misal: page)"
              value={newParamKey}
              onChange={(e) => setNewParamKey(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') addParam();
              }}
            />
            <input
              placeholder="Param value"
              value={newParamVal}
              onChange={(e) => setNewParamVal(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') addParam();
              }}
              style={{ flex: 1 }}
            />
            <button className="btn" onClick={addParam}>
              <Plus size={13} /> Add Param
            </button>
          </div>
        </div>
      )}

      {activeReqTab === 'headers' && (
        <div>
          <table className="grid">
            <thead>
              <tr>
                <th style={{ width: 220 }}>Header</th>
                <th>Value</th>
                <th style={{ width: 44 }}></th>
              </tr>
            </thead>
            <tbody>
              {willAutoApplyJsonContentType && (
                <tr style={{ opacity: 0.75 }}>
                  <td>
                    <code>Content-Type</code>{' '}
                    <span className="badge running" style={{ fontSize: 10 }}>
                      Auto
                    </span>
                  </td>
                  <td>
                    <code>application/json</code>
                  </td>
                  <td />
                </tr>
              )}
              {headerEntries.map(([k, v]) => (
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
                      title={`Hapus header ${k}`}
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
              placeholder="Header name (misal: Content-Type)"
              value={newHeaderKey}
              onChange={(e) => setNewHeaderKey(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') addHeader();
              }}
            />
            <input
              placeholder="Header value (tekan Enter atau langsung Send)"
              value={newHeaderVal}
              onChange={(e) => setNewHeaderVal(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') addHeader();
              }}
              style={{ flex: 1 }}
            />
            <button className="btn" onClick={addHeader}>
              <Plus size={13} /> Add Header
            </button>
          </div>
        </div>
      )}

      {activeReqTab === 'auth' && (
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
                placeholder="${GlobalVariable.token}"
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
      )}

      {activeReqTab === 'body' && (
        <div className="field" style={{ marginBottom: 0 }}>
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: 8,
              flexWrap: 'wrap',
              marginBottom: 6,
            }}
          >
            <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
              {BODY_MODES.map((m) => (
                <button
                  key={m.id}
                  className={`btn ${bodyMode === m.id ? 'btn-primary' : ''}`}
                  style={{ padding: '3px 9px' }}
                  onClick={() => selectBodyMode(m.id)}
                >
                  {m.label}
                </button>
              ))}
            </div>
            {bodyMode === 'json' && (
              <div style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}>
                {req.body?.trim() && (
                  <span
                    style={{
                      fontSize: 11,
                      color: isValidJsonBody(req.body) ? 'var(--success)' : 'var(--warning)',
                    }}
                  >
                    {isValidJsonBody(req.body) ? 'JSON valid' : 'Format JSON belum valid'}
                  </span>
                )}
                <button
                  className="btn"
                  style={{ padding: '3px 8px' }}
                  disabled={!isValidJsonBody(req.body)}
                  onClick={formatRequestJson}
                >
                  <Braces size={12} /> Format JSON
                </button>
              </div>
            )}
          </div>

          {bodyMode === 'none' && (
            <div style={{ fontSize: 12, color: 'var(--text-secondary)', padding: '8px 2px' }}>
              Request ini tidak mengirim body. Pilih <strong>JSON</strong>,{' '}
              <strong>Form URL-Encoded</strong>, <strong>XML</strong>, atau{' '}
              <strong>Raw Text</strong> di atas jika ingin menambahkan payload.
            </div>
          )}

          {bodyMode === 'form-urlencoded' && (
            <div>
              <table className="grid">
                <thead>
                  <tr>
                    <th style={{ width: 220 }}>Field</th>
                    <th>Value</th>
                    <th style={{ width: 44 }}></th>
                  </tr>
                </thead>
                <tbody>
                  {formRows.map((row, idx) => (
                    <tr key={`${idx}-${row.key}`}>
                      <td>
                        <input
                          style={{ width: '100%' }}
                          value={row.key}
                          onChange={(e) =>
                            updateFormRows(
                              formRows.map((item, i) =>
                                i === idx ? { ...item, key: e.target.value } : item,
                              ),
                            )
                          }
                        />
                      </td>
                      <td>
                        <input
                          style={{ width: '100%' }}
                          value={row.value}
                          onChange={(e) =>
                            updateFormRows(
                              formRows.map((item, i) =>
                                i === idx ? { ...item, value: e.target.value } : item,
                              ),
                            )
                          }
                        />
                      </td>
                      <td>
                        <button
                          className="btn-icon"
                          title="Hapus field"
                          onClick={() => updateFormRows(formRows.filter((_, i) => i !== idx))}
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
                  placeholder="Field key (misal: from)"
                  value={newFormKey}
                  onChange={(e) => setNewFormKey(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') addFormRow();
                  }}
                />
                <input
                  placeholder="Field value (misal: KIX)"
                  value={newFormVal}
                  onChange={(e) => setNewFormVal(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') addFormRow();
                  }}
                  style={{ flex: 1 }}
                />
                <button className="btn" onClick={addFormRow}>
                  <Plus size={13} /> Add Field
                </button>
              </div>
            </div>
          )}

          {(bodyMode === 'json' || bodyMode === 'xml' || bodyMode === 'text') && (
            <textarea
              rows={7}
              style={{ fontFamily: 'Consolas, monospace' }}
              placeholder={
                bodyMode === 'json'
                  ? '{\n  "from": "KIX",\n  "to": "NRT"\n}'
                  : bodyMode === 'xml'
                    ? '<Envelope>...</Envelope>'
                    : 'Masukkan request body...'
              }
              value={req.body ?? ''}
              onChange={(e) => update((r) => ({ ...r, body: e.target.value || undefined }))}
            />
          )}
        </div>
      )}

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
              <div
                style={{
                  display: 'flex',
                  gap: 10,
                  alignItems: 'center',
                  marginBottom: 8,
                  flexWrap: 'wrap',
                }}
              >
                <strong>Response</strong>
                <span className={`badge ${response.status < 400 ? 'passed' : 'failed'}`}>
                  {response.status} {response.statusText}
                </span>
                <span style={{ color: 'var(--text-secondary)', fontSize: 12 }}>
                  {response.durationMs} ms
                </span>
                <span style={{ color: 'var(--text-secondary)', fontSize: 12 }}>
                  {formatBytes(response.body)}
                </span>
                <div style={{ marginLeft: 'auto', display: 'inline-flex', gap: 4 }}>
                  <button
                    className={`bottom-tab ${activeResTab === 'body' ? 'active' : ''}`}
                    onClick={() => setActiveResTab('body')}
                  >
                    Body
                  </button>
                  <button
                    className={`bottom-tab ${activeResTab === 'headers' ? 'active' : ''}`}
                    onClick={() => setActiveResTab('headers')}
                  >
                    Headers ({Object.keys(response.headers).length})
                  </button>
                  <button
                    className="btn"
                    style={{ padding: '2px 8px', marginLeft: 4 }}
                    onClick={() => void copyResponseBody()}
                  >
                    {copiedResponse ? <Check size={12} /> : <Copy size={12} />}
                    {copiedResponse ? 'Tersalin' : 'Copy'}
                  </button>
                </div>
              </div>

              {activeResTab === 'body' ? (
                <pre
                  style={{
                    margin: 0,
                    padding: 10,
                    background: 'var(--bg-elevated)',
                    borderRadius: 4,
                    maxHeight: 280,
                    overflow: 'auto',
                    fontSize: 12,
                  }}
                >
                  {formatResponseBody(response.body)}
                </pre>
              ) : (
                <table className="grid">
                  <thead>
                    <tr>
                      <th style={{ width: 220 }}>Header</th>
                      <th>Value</th>
                    </tr>
                  </thead>
                  <tbody>
                    {Object.entries(response.headers).map(([k, v]) => (
                      <tr key={k}>
                        <td>
                          <code>{k}</code>
                        </td>
                        <td style={{ wordBreak: 'break-all' }}>{v}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </>
          ) : (
            <div style={{ color: 'var(--danger)' }}>Request error: {response.error}</div>
          )}
        </div>
      )}
    </div>
  );
}
