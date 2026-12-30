import Editor from '@monaco-editor/react';
import { typeScriptToSteps } from '@skena/core/script-codec';
import { TestObjectSchema, type TestCase, type TestObject } from '@skena/schema';
import { Check, Copy, Download, X } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import type { TreeNode } from '../../../shared/ipc.js';
import {
  suggestedPythonFilename,
  testCaseToPythonPlaywright,
  type PythonExportStyle,
} from '../../lib/python-playwright-exporter.js';
import { useIdeStore } from '../../store/useIdeStore.js';

function collectObjectFilePaths(nodes: readonly TreeNode[]): string[] {
  const result: string[] = [];
  for (const node of nodes) {
    if (node.kind === 'file' && node.name.endsWith('.obj.json')) {
      result.push(node.relPath);
    } else if (node.children) {
      result.push(...collectObjectFilePaths(node.children));
    }
  }
  return result;
}

interface PythonExportModalProps {
  testCase: TestCase;
  isScriptView: boolean;
  theme: 'dark' | 'light';
  onClose: () => void;
}

export function PythonExportModal({
  testCase,
  isScriptView,
  theme,
  onClose,
}: PythonExportModalProps) {
  const project = useIdeStore((s) => s.project);
  const [style, setStyle] = useState<PythonExportStyle>('pytest');
  const [exportedObjects, setExportedObjects] = useState<Record<string, TestObject>>({});
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    let cancelled = false;
    const loadObjects = async () => {
      const loaded: Record<string, TestObject> = {};
      const api = window.skena;
      if (project && api) {
        const objPaths = collectObjectFilePaths(project.tree);
        await Promise.all(
          objPaths.map(async (objRelPath) => {
            try {
              const readRes = await api.readFile({
                projectDir: project.rootDir,
                relPath: objRelPath,
              });
              if (!readRes.ok || !readRes.data) return;
              const res = TestObjectSchema.safeParse(JSON.parse(readRes.data));
              if (res.success) loaded[res.data.id] = res.data;
            } catch {
              // Skip malformed object files.
            }
          }),
        );
      }
      for (const tab of useIdeStore.getState().openTabs) {
        if (tab.relPath.endsWith('.obj.json')) {
          try {
            const res = TestObjectSchema.safeParse(JSON.parse(tab.content));
            if (res.success) loaded[res.data.id] = res.data;
          } catch {
            // Skip unsaved invalid JSON tab.
          }
        }
      }
      if (!cancelled) {
        setExportedObjects(loaded);
      }
    };
    void loadObjects();
    return () => {
      cancelled = true;
    };
  }, [project]);

  const code = useMemo(() => {
    let effectiveCase = testCase;
    if ((isScriptView || testCase.mode === 'script') && testCase.script) {
      const converted = typeScriptToSteps(testCase.script);
      if (converted.ok && converted.steps.length > 0) {
        effectiveCase = { ...testCase, steps: converted.steps };
      }
    }
    return testCaseToPythonPlaywright(effectiveCase, exportedObjects, { style });
  }, [testCase, isScriptView, exportedObjects, style]);

  const filename = suggestedPythonFilename(testCase.name || testCase.id);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

  const copyCode = async () => {
    if (!code) return;
    try {
      await navigator.clipboard.writeText(code);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      // Clipboard API unavailable.
    }
  };

  const downloadFile = () => {
    if (!code) return;
    const blob = new Blob([code], { type: 'text/x-python;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = filename;
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div
        className="modal"
        style={{ width: 760, maxWidth: '94vw' }}
        onClick={(e) => e.stopPropagation()}
      >
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            marginBottom: 12,
          }}
        >
          <h2 style={{ margin: 0 }}>Export Python Playwright ({filename})</h2>
          <button className="btn-icon" aria-label="Tutup" onClick={onClose}>
            <X size={16} />
          </button>
        </div>

        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 8,
            flexWrap: 'wrap',
            marginBottom: 10,
          }}
        >
          <div style={{ display: 'flex', gap: 6 }}>
            <button
              className={`btn ${style === 'pytest' ? 'btn-primary' : ''}`}
              onClick={() => setStyle('pytest')}
            >
              pytest-playwright (Recommended)
            </button>
            <button
              className={`btn ${style === 'standalone' ? 'btn-primary' : ''}`}
              onClick={() => setStyle('standalone')}
            >
              Standalone (sync_playwright)
            </button>
          </div>
          <div style={{ display: 'flex', gap: 6 }}>
            <button className="btn" onClick={() => void copyCode()}>
              {copied ? <Check size={13} /> : <Copy size={13} />}
              {copied ? 'Tersalin' : 'Copy Code'}
            </button>
            <button className="btn btn-primary" onClick={downloadFile}>
              <Download size={13} /> Simpan .py
            </button>
          </div>
        </div>

        <div style={{ height: 380, border: '1px solid var(--border)', borderRadius: 6 }}>
          <Editor
            height="100%"
            language="python"
            theme={theme === 'dark' ? 'vs-dark' : 'light'}
            value={code}
            options={{
              readOnly: true,
              minimap: { enabled: false },
              fontSize: 13,
              tabSize: 4,
            }}
          />
        </div>

        <div style={{ marginTop: 10, fontSize: 11, color: 'var(--text-secondary)' }}>
          Cara jalankan:{' '}
          <code>
            {style === 'pytest'
              ? `pip install pytest-playwright && playwright install && pytest ${filename}`
              : `pip install playwright && playwright install && python ${filename}`}
          </code>
        </div>
      </div>
    </div>
  );
}
