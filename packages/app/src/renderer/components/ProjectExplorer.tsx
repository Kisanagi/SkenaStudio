import {
  Check,
  ChevronDown,
  ChevronRight,
  Copy,
  FileCode2,
  FileJson,
  FileSearch,
  FileText,
  Folder,
  FolderPlus,
  PanelLeftClose,
  PanelLeftOpen,
  Pencil,
  Play,
  Plus,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import type { TreeNode } from '../../shared/ipc.js';
import { t } from '../lib/i18n.js';
import { useIdeStore } from '../store/useIdeStore.js';

interface ContextMenuState {
  x: number;
  y: number;
  node: TreeNode;
  depth: number;
}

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

function deriveUsageQuery(node: TreeNode): string {
  if (node.name.endsWith('.obj.json')) return node.name.slice(0, -'.obj.json'.length);
  if (node.name.endsWith('.api.json')) return node.name.slice(0, -'.api.json'.length);
  return node.relPath;
}

function TreeItem({
  node,
  depth,
  onOpenContextMenu,
}: {
  node: TreeNode;
  depth: number;
  onOpenContextMenu: (e: React.MouseEvent, node: TreeNode, depth: number) => void;
}) {
  const [expanded, setExpanded] = useState(true);
  const { activeTabPath, isRunning, openFile, deleteFile, startCaseRun } = useIdeStore();

  if (node.kind === 'folder') {
    const fileCount = countFiles(node);
    const canDeleteFolder = depth > 0;
    return (
      <div>
        <div
          role="button"
          tabIndex={0}
          aria-expanded={expanded}
          className="tree-row"
          style={{ paddingLeft: 8 + depth * 14, justifyContent: 'space-between' }}
          onClick={() => setExpanded(!expanded)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault();
              setExpanded(!expanded);
            }
          }}
          onContextMenu={(e) => onOpenContextMenu(e, node, depth)}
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
            <TreeItem
              key={child.relPath}
              node={child}
              depth={depth + 1}
              onOpenContextMenu={onOpenContextMenu}
            />
          ))}
      </div>
    );
  }

  const canDelete = node.relPath !== 'project.json';
  const isObjectFile = node.name.endsWith('.obj.json');
  const objectId = isObjectFile ? node.name.slice(0, -'.obj.json'.length) : '';

  return (
    <div
      role="button"
      tabIndex={0}
      className={`tree-row ${activeTabPath === node.relPath ? 'active' : ''}`}
      style={{ paddingLeft: 24 + depth * 14, justifyContent: 'space-between' }}
      draggable={isObjectFile}
      title={isObjectFile ? 'Drag ke step di Manual Mode untuk mengisi objectId' : node.relPath}
      onDragStart={(e) => {
        if (isObjectFile) {
          e.dataTransfer.setData('application/x-skena-object-id', objectId);
          e.dataTransfer.effectAllowed = 'copy';
        }
      }}
      onClick={() => void openFile(node.relPath)}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          void openFile(node.relPath);
        }
      }}
      onContextMenu={(e) => onOpenContextMenu(e, node, depth)}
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
            aria-label={`Jalankan ${node.name}`}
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

export function ProjectExplorer({
  collapsed = false,
  onToggleCollapse,
}: {
  collapsed?: boolean;
  onToggleCollapse?: () => void;
} = {}) {
  const {
    settings,
    project,
    reports,
    activeReportRelPath,
    createItem,
    deleteFile,
    renameFile,
    duplicateFile,
    createFolder,
    deleteAllReports,
    openFile,
    openReportHtml,
    openSearchModal,
    startCaseRun,
    startRun,
  } = useIdeStore();
  const lang = settings.language;
  const [addingKind, setAddingKind] = useState<
    | 'testCase'
    | 'object'
    | 'api'
    | 'suite'
    | 'collection'
    | 'profile'
    | 'keyword'
    | 'listener'
    | 'dataFile'
    | null
  >(null);
  const [newName, setNewName] = useState('');
  const [contextMenu, setContextMenu] = useState<ContextMenuState | null>(null);
  const [promptAction, setPromptAction] = useState<
    | { type: 'rename'; relPath: string; value: string }
    | { type: 'subfolder'; parentRelPath: string; value: string }
    | null
  >(null);

  useEffect(() => {
    const closeMenu = () => setContextMenu(null);
    window.addEventListener('click', closeMenu);
    return () => window.removeEventListener('click', closeMenu);
  }, []);

  if (collapsed) {
    return (
      <aside className="sidebar-collapsed-rail">
        <button className="btn-icon" title="Perbesar Explorer" onClick={onToggleCollapse}>
          <PanelLeftOpen size={15} />
        </button>
        <span
          className="sidebar-collapsed-label"
          style={{ cursor: 'pointer' }}
          onClick={onToggleCollapse}
        >
          {t(lang, 'explorer')}
        </span>
      </aside>
    );
  }

  if (!project) {
    return (
      <aside className="sidebar">
        <div className="sidebar-header">
          <span>{t(lang, 'explorer')}</span>
          {onToggleCollapse && (
            <button className="btn-icon" title="Perkecil Explorer" onClick={onToggleCollapse}>
              <PanelLeftClose size={14} />
            </button>
          )}
        </div>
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

  const handlePromptConfirm = async () => {
    if (!promptAction || !promptAction.value.trim()) return;
    if (promptAction.type === 'rename') {
      await renameFile(promptAction.relPath, promptAction.value);
    } else {
      await createFolder(promptAction.parentRelPath, promptAction.value);
    }
    setPromptAction(null);
  };

  const openContextMenu = (e: React.MouseEvent, node: TreeNode, depth: number) => {
    e.preventDefault();
    e.stopPropagation();
    setContextMenu({ x: e.clientX, y: e.clientY, node, depth });
  };

  return (
    <aside className="sidebar">
      <div className="sidebar-header">
        <span>{t(lang, 'explorer')}</span>
        <div style={{ display: 'flex', gap: 2 }}>
          <button
            className="btn-icon"
            title="Cari di Proyek (Ctrl+Shift+F)"
            onClick={() => openSearchModal('', 'search')}
          >
            <Search size={14} />
          </button>
          <button
            className="btn-icon"
            title="New Test Case"
            onClick={() => setAddingKind('testCase')}
          >
            <Plus size={14} />
          </button>
          {onToggleCollapse && (
            <button className="btn-icon" title="Perkecil Explorer" onClick={onToggleCollapse}>
              <PanelLeftClose size={14} />
            </button>
          )}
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
        <button className="btn" onClick={() => setAddingKind('collection')}>
          + Coll
        </button>
        <button className="btn" onClick={() => setAddingKind('dataFile')}>
          + Data
        </button>
        <button className="btn" onClick={() => setAddingKind('profile')}>
          + Profile
        </button>
        <button className="btn" onClick={() => setAddingKind('keyword')}>
          + Keyword
        </button>
        <button className="btn" onClick={() => setAddingKind('listener')}>
          + Listener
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

      {promptAction && (
        <div
          style={{
            padding: 8,
            borderBottom: '1px solid var(--border)',
            display: 'flex',
            flexDirection: 'column',
            gap: 4,
            background: 'var(--bg-elevated)',
          }}
        >
          <span style={{ fontSize: 11, color: 'var(--text-secondary)' }}>
            {promptAction.type === 'rename'
              ? `Rename "${promptAction.relPath}"`
              : `Subfolder baru di "${promptAction.parentRelPath}"`}
          </span>
          <div style={{ display: 'flex', gap: 4 }}>
            <input
              autoFocus
              value={promptAction.value}
              onChange={(e) => setPromptAction({ ...promptAction, value: e.target.value })}
              onKeyDown={(e) => {
                if (e.key === 'Enter') void handlePromptConfirm();
                if (e.key === 'Escape') setPromptAction(null);
              }}
              style={{ flex: 1 }}
            />
            <button className="btn btn-primary" onClick={() => void handlePromptConfirm()}>
              OK
            </button>
            <button className="btn-icon" onClick={() => setPromptAction(null)}>
              <X size={13} />
            </button>
          </div>
        </div>
      )}

      <div className="sidebar-tree">
        {project.tree.map((node) => (
          <TreeItem key={node.relPath} node={node} depth={0} onOpenContextMenu={openContextMenu} />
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
                role="button"
                tabIndex={0}
                className={`tree-row ${activeReportRelPath === rep.relPath ? 'active' : ''}`}
                style={{ paddingLeft: 14, justifyContent: 'space-between' }}
                onClick={() => void openReportHtml(rep.relPath)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    void openReportHtml(rep.relPath);
                  }
                }}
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

      {contextMenu && (
        <div
          className="context-menu"
          style={{
            position: 'fixed',
            top: contextMenu.y,
            left: contextMenu.x,
            zIndex: 9999,
            background: 'var(--bg-surface)',
            border: '1px solid var(--border)',
            borderRadius: 6,
            boxShadow: '0 8px 24px rgba(0,0,0,0.35)',
            padding: 4,
            minWidth: 170,
            display: 'flex',
            flexDirection: 'column',
            gap: 2,
          }}
          onClick={(e) => e.stopPropagation()}
        >
          {contextMenu.node.kind === 'file' && (
            <button
              className="btn"
              style={{ justifyContent: 'flex-start', border: 'none' }}
              onClick={() => {
                void openFile(contextMenu.node.relPath);
                setContextMenu(null);
              }}
            >
              <FileCode2 size={13} /> Buka
            </button>
          )}
          {contextMenu.node.kind === 'file' && contextMenu.node.name.endsWith('.tc.json') && (
            <button
              className="btn"
              style={{ justifyContent: 'flex-start', border: 'none' }}
              onClick={() => {
                void startCaseRun(contextMenu.node.relPath);
                setContextMenu(null);
              }}
            >
              <Play size={13} /> Jalankan Case
            </button>
          )}
          {contextMenu.node.kind === 'file' &&
            (contextMenu.node.name.endsWith('.suite.json') ||
              contextMenu.node.name.endsWith('.collection.json')) && (
              <button
                className="btn"
                style={{ justifyContent: 'flex-start', border: 'none' }}
                onClick={() => {
                  void startRun(contextMenu.node.relPath);
                  setContextMenu(null);
                }}
              >
                <Play size={13} /> Jalankan Suite/Collection
              </button>
            )}
          {contextMenu.node.kind === 'folder' && (
            <button
              className="btn"
              style={{ justifyContent: 'flex-start', border: 'none' }}
              onClick={() => {
                setPromptAction({
                  type: 'subfolder',
                  parentRelPath: contextMenu.node.relPath,
                  value: '',
                });
                setContextMenu(null);
              }}
            >
              <FolderPlus size={13} /> Subfolder Baru
            </button>
          )}
          {contextMenu.node.relPath !== 'project.json' &&
            (contextMenu.node.kind === 'file' || contextMenu.depth > 0) && (
              <button
                className="btn"
                style={{ justifyContent: 'flex-start', border: 'none' }}
                onClick={() => {
                  setPromptAction({
                    type: 'rename',
                    relPath: contextMenu.node.relPath,
                    value: contextMenu.node.name,
                  });
                  setContextMenu(null);
                }}
              >
                <Pencil size={13} /> Rename
              </button>
            )}
          {contextMenu.node.kind === 'file' && contextMenu.node.relPath !== 'project.json' && (
            <button
              className="btn"
              style={{ justifyContent: 'flex-start', border: 'none' }}
              onClick={() => {
                void duplicateFile(contextMenu.node.relPath);
                setContextMenu(null);
              }}
            >
              <Copy size={13} /> Duplicate
            </button>
          )}
          {contextMenu.node.kind === 'file' && (
            <button
              className="btn"
              style={{ justifyContent: 'flex-start', border: 'none' }}
              onClick={() => {
                openSearchModal(deriveUsageQuery(contextMenu.node), 'usages');
                setContextMenu(null);
              }}
            >
              <FileSearch size={13} /> Find Usages
            </button>
          )}
          {contextMenu.node.relPath !== 'project.json' &&
            (contextMenu.node.kind === 'file' || contextMenu.depth > 0) && (
              <button
                className="btn"
                style={{ justifyContent: 'flex-start', border: 'none', color: 'var(--danger)' }}
                onClick={() => {
                  void deleteFile(contextMenu.node.relPath);
                  setContextMenu(null);
                }}
              >
                <Trash2 size={13} /> Hapus
              </button>
            )}
        </div>
      )}
    </aside>
  );
}
