import {
  Check,
  ChevronDown,
  ChevronRight,
  FileCode2,
  FileJson,
  FileText,
  Folder,
  Play,
  Plus,
  Trash2,
  X,
} from 'lucide-react';
import { useState } from 'react';
import type { TreeNode } from '../../shared/ipc.js';
import { t } from '../lib/i18n.js';
import { useIdeStore } from '../store/useIdeStore.js';

function InlineDeleteControl({
  label,
  disabled,
  onConfirm,
}: {
  label: string;
  disabled?: boolean;
  onConfirm: () => void;
}) {
  const [confirming, setConfirming] = useState(false);

  return (
    <span
      style={{ display: 'inline-flex', alignItems: 'center', gap: 2, flexShrink: 0 }}
      onClick={(e) => e.stopPropagation()}
    >
      {confirming ? (
        <>
          <button
            className="btn-icon"
            title={`Konfirmasi hapus ${label}`}
            style={{ color: 'var(--danger)' }}
            disabled={disabled}
            onClick={() => {
              setConfirming(false);
              onConfirm();
            }}
          >
            <Check size={13} />
          </button>
          <button className="btn-icon" title="Batal" onClick={() => setConfirming(false)}>
            <X size={13} />
          </button>
        </>
      ) : (
        <button
          className="btn-icon"
          title={`Hapus ${label}`}
          disabled={disabled}
          onClick={() => setConfirming(true)}
        >
          <Trash2 size={12} />
        </button>
      )}
    </span>
  );
}

function countFiles(node: TreeNode): number {
  if (node.kind === 'file') return 1;
  return (node.children ?? []).reduce((sum, child) => sum + countFiles(child), 0);
}

function TreeItem({ node, depth }: { node: TreeNode; depth: number }) {
  const [expanded, setExpanded] = useState(true);
  const { activeTabPath, isRunning, openFile, deleteFile, startCaseRun } = useIdeStore();

  if (node.kind === 'folder') {
    const fileCount = countFiles(node);
    const canDeleteFolder = depth > 0;
    return (
      <div>
        <div
          className="tree-row"
          style={{ paddingLeft: 8 + depth * 14, justifyContent: 'space-between' }}
          onClick={() => setExpanded(!expanded)}
        >
          <span
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: 6,
              minWidth: 0,
              overflow: 'hidden',
            }}
          >
            {expanded ? <ChevronDown size={14} /> : <ChevronRight size={14} />}
            <Folder size={14} />
            <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
              {node.name}
            </span>
            {fileCount > 0 && (
              <span style={{ fontSize: 11, color: 'var(--text-secondary)' }}>({fileCount})</span>
            )}
          </span>
          {canDeleteFolder && (
            <InlineDeleteControl
              label={`folder ${node.name}`}
              onConfirm={() => void deleteFile(node.relPath)}
            />
          )}
        </div>
        {expanded &&
          node.children?.map((child) => (
            <TreeItem key={child.relPath} node={child} depth={depth + 1} />
          ))}
      </div>
    );
  }

  const canDelete = node.relPath !== 'project.json';

  return (
    <div
      className={`tree-row ${activeTabPath === node.relPath ? 'active' : ''}`}
      style={{ paddingLeft: 24 + depth * 14, justifyContent: 'space-between' }}
      onClick={() => void openFile(node.relPath)}
    >
      <span
        style={{
          display: 'inline-flex',
          alignItems: 'center',
          gap: 6,
          minWidth: 0,
          overflow: 'hidden',
        }}
      >
        {node.name.endsWith('.json') ? <FileJson size={14} /> : <FileCode2 size={14} />}
        <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
          {node.name}
        </span>
      </span>

      <span
        style={{ display: 'inline-flex', alignItems: 'center', gap: 2, flexShrink: 0 }}
        onClick={(e) => e.stopPropagation()}
      >
        {node.name.endsWith('.tc.json') && (
          <button
            className="btn-icon"
            title={`Jalankan ${node.name}`}
            disabled={isRunning}
            onClick={() => void startCaseRun(node.relPath)}
          >
            <Play size={12} />
          </button>
        )}
        {canDelete && (
          <InlineDeleteControl label={node.name} onConfirm={() => void deleteFile(node.relPath)} />
        )}
      </span>
    </div>
  );
}

export function ProjectExplorer() {
  const {
    settings,
    project,
    reports,
    activeReportRelPath,
    createItem,
    deleteFile,
    deleteAllReports,
    openReportHtml,
  } = useIdeStore();
  const lang = settings.language;
  const [addingKind, setAddingKind] = useState<
    'testCase' | 'object' | 'api' | 'suite' | 'profile' | null
  >(null);
  const [newName, setNewName] = useState('');

  if (!project) {
    return (
      <aside className="sidebar">
        <div className="sidebar-header">{t(lang, 'explorer')}</div>
        <div style={{ padding: 12, color: 'var(--text-secondary)' }}>{t(lang, 'noProject')}</div>
      </aside>
    );
  }

  const handleCreate = async () => {
    if (!addingKind || !newName.trim()) return;
    await createItem(addingKind, newName);
    setAddingKind(null);
    setNewName('');
  };

  return (
    <aside className="sidebar">
      <div className="sidebar-header">
        <span>{t(lang, 'explorer')}</span>
        <div style={{ display: 'flex', gap: 2 }}>
          <button
            className="btn-icon"
            title="New Test Case"
            onClick={() => setAddingKind('testCase')}
          >
            <Plus size={14} />
          </button>
        </div>
      </div>

      <div
        style={{
          display: 'flex',
          gap: 4,
          padding: '6px 8px',
          borderBottom: '1px solid var(--border)',
          flexWrap: 'wrap',
        }}
      >
        <button className="btn" onClick={() => setAddingKind('testCase')}>
          + Case
        </button>
        <button className="btn" onClick={() => setAddingKind('object')}>
          + Obj
        </button>
        <button className="btn" onClick={() => setAddingKind('api')}>
          + API
        </button>
        <button className="btn" onClick={() => setAddingKind('suite')}>
          + Suite
        </button>
        <button className="btn" onClick={() => setAddingKind('profile')}>
          + Profile
        </button>
      </div>

      {addingKind && (
        <div
          style={{ padding: 8, borderBottom: '1px solid var(--border)', display: 'flex', gap: 4 }}
        >
          <input
            autoFocus
            placeholder={`New ${addingKind} name...`}
            value={newName}
            onChange={(e) => setNewName(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') void handleCreate();
              if (e.key === 'Escape') setAddingKind(null);
            }}
            style={{ flex: 1 }}
          />
          <button className="btn btn-primary" onClick={() => void handleCreate()}>
            OK
          </button>
          <button
            className="btn-icon"
            title="Batal"
            onClick={() => {
              setAddingKind(null);
              setNewName('');
            }}
          >
            <X size={13} />
          </button>
        </div>
      )}

      <div className="sidebar-tree">
        {project.tree.map((node) => (
          <TreeItem key={node.relPath} node={node} depth={0} />
        ))}

        {reports.length > 0 && (
          <div style={{ marginTop: 12, borderTop: '1px solid var(--border)', paddingTop: 6 }}>
            <div className="sidebar-header" style={{ border: 'none' }}>
              <span>Reports ({reports.length})</span>
              <InlineDeleteControl
                label="semua laporan"
                onConfirm={() => void deleteAllReports()}
              />
            </div>
            {reports.slice(0, 10).map((rep) => (
              <div
                key={rep.relPath}
                className={`tree-row ${activeReportRelPath === rep.relPath ? 'active' : ''}`}
                style={{ paddingLeft: 14, justifyContent: 'space-between' }}
                onClick={() => void openReportHtml(rep.relPath)}
              >
                <span
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: 6,
                    minWidth: 0,
                    overflow: 'hidden',
                  }}
                >
                  <FileText size={14} />
                  <span
                    style={{
                      overflow: 'hidden',
                      textOverflow: 'ellipsis',
                      whiteSpace: 'nowrap',
                    }}
                  >
                    {rep.name}
                  </span>
                </span>
                <InlineDeleteControl
                  label={`laporan ${rep.name}`}
                  onConfirm={() => void deleteFile(rep.relPath)}
                />
              </div>
            ))}
          </div>
        )}
      </div>
    </aside>
  );
}
