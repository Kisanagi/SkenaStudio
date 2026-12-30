import Editor from '@monaco-editor/react';
import { Check, Redo2, Save, Trash2, Undo2, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useIdeStore } from '../store/useIdeStore.js';
import { ApiRequestEditor } from './editors/ApiRequestEditor.js';
import { ObjectRepoEditor } from './editors/ObjectRepoEditor.js';
import { ProfileEditor } from './editors/ProfileEditor.js';
import { TestCaseEditor } from './editors/TestCaseEditor.js';
import { TestDataViewer } from './editors/TestDataViewer.js';
import { TestSuiteCollectionEditor } from './editors/TestSuiteCollectionEditor.js';
import { TestSuiteEditor } from './editors/TestSuiteEditor.js';

export function EditorPane() {
  const {
    project,
    openTabs,
    activeTabPath,
    settings,
    openFile,
    updateTabContent,
    undoTab,
    redoTab,
    saveTab,
    closeTab,
    deleteFile,
    createItem,
    setRecorderModalMode,
    setShowWelcomeModal,
  } = useIdeStore();
  const [confirmDeleteTab, setConfirmDeleteTab] = useState(false);

  const activeTab = openTabs.find((t) => t.relPath === activeTabPath) ?? null;

  useEffect(() => {
    setConfirmDeleteTab(false);
  }, [activeTabPath]);

  return (
    <section className="editor-area">
      <div className="tab-bar" role="tablist">
        {openTabs.map((tab) => (
          <div
            key={tab.relPath}
            role="tab"
            tabIndex={0}
            aria-selected={tab.relPath === activeTabPath}
            className={`tab ${tab.relPath === activeTabPath ? 'active' : ''}`}
            onClick={() => void openFile(tab.relPath)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                void openFile(tab.relPath);
              }
            }}
          >
            <span>
              {tab.name}
              {tab.isDirty ? ' •' : ''}
            </span>
            {tab.isDirty && (
              <button
                className="btn-icon"
                aria-label={`Simpan ${tab.name}`}
                title="Save (Ctrl+S)"
                onClick={(e) => {
                  e.stopPropagation();
                  void saveTab(tab.relPath);
                }}
              >
                <Save size={12} />
              </button>
            )}
            <button
              className="btn-icon"
              aria-label={`Tutup tab ${tab.name}`}
              title="Close"
              onClick={(e) => {
                e.stopPropagation();
                closeTab(tab.relPath);
              }}
            >
              <X size={12} />
            </button>
          </div>
        ))}
        <div className="row" style={{ marginLeft: 'auto', marginRight: 8, gap: 6, flexShrink: 0 }}>
          {activeTab && (
            <>
              <button
                className="btn-icon"
                aria-label="Undo"
                title="Undo (Ctrl+Z)"
                disabled={activeTab.undoStack.length === 0}
                onClick={() => undoTab(activeTab.relPath)}
              >
                <Undo2 size={13} />
              </button>
              <button
                className="btn-icon"
                aria-label="Redo"
                title="Redo (Ctrl+Y)"
                disabled={activeTab.redoStack.length === 0}
                onClick={() => redoTab(activeTab.relPath)}
              >
                <Redo2 size={13} />
              </button>
            </>
          )}
          {activeTab?.isDirty && (
            <button
              className="btn btn-primary"
              style={{ padding: '3px 10px' }}
              onClick={() => void saveTab(activeTab.relPath)}
            >
              <Save size={12} /> Simpan (Ctrl+S)
            </button>
          )}
          {activeTab &&
            activeTab.relPath !== 'project.json' &&
            (confirmDeleteTab ? (
              <>
                <button
                  className="btn btn-danger"
                  style={{ padding: '3px 8px' }}
                  onClick={() => {
                    setConfirmDeleteTab(false);
                    void deleteFile(activeTab.relPath);
                  }}
                >
                  <Check size={12} /> Ya, Hapus
                </button>
                <button
                  className="btn"
                  style={{ padding: '3px 8px' }}
                  onClick={() => setConfirmDeleteTab(false)}
                >
                  Batal
                </button>
              </>
            ) : (
              <button
                className="btn"
                style={{ padding: '3px 8px' }}
                title={`Hapus ${activeTab.name}`}
                onClick={() => setConfirmDeleteTab(true)}
              >
                <Trash2 size={12} /> Hapus
              </button>
            ))}
        </div>
      </div>

      <div className="editor-content">
        {!activeTab ? (
          <div className="empty-state">
            <div>
              {project
                ? 'Belum ada file terbuka. Pilih file dari Explorer atau mulai langkah baru.'
                : 'Belum ada proyek terbuka. Buka atau buat proyek untuk mulai menulis test.'}
            </div>
            <div className="row">
              {project ? (
                <>
                  <button
                    className="btn btn-primary"
                    onClick={() =>
                      void createItem('testCase', `Test Case ${Date.now().toString().slice(-4)}`)
                    }
                  >
                    + Test Case Baru
                  </button>
                  <button className="btn" onClick={() => setRecorderModalMode('record')}>
                    Mulai Rekam Browser
                  </button>
                </>
              ) : (
                <button className="btn btn-primary" onClick={() => setShowWelcomeModal(true)}>
                  Buka / Buat Proyek
                </button>
              )}
            </div>
          </div>
        ) : activeTab.relPath.endsWith('.tc.json') ? (
          <TestCaseEditor
            relPath={activeTab.relPath}
            content={activeTab.content}
            onChange={(next) => updateTabContent(activeTab.relPath, next)}
          />
        ) : activeTab.relPath.endsWith('.obj.json') ? (
          <ObjectRepoEditor
            content={activeTab.content}
            onChange={(next) => updateTabContent(activeTab.relPath, next)}
          />
        ) : activeTab.relPath.endsWith('.api.json') ? (
          <ApiRequestEditor
            content={activeTab.content}
            onChange={(next) => updateTabContent(activeTab.relPath, next)}
          />
        ) : activeTab.relPath.endsWith('.suite.json') ? (
          <TestSuiteEditor
            relPath={activeTab.relPath}
            content={activeTab.content}
            onChange={(next) => updateTabContent(activeTab.relPath, next)}
          />
        ) : activeTab.relPath.endsWith('.collection.json') ? (
          <TestSuiteCollectionEditor
            relPath={activeTab.relPath}
            content={activeTab.content}
            onChange={(next) => updateTabContent(activeTab.relPath, next)}
          />
        ) : activeTab.relPath.startsWith('Profiles/') && activeTab.relPath.endsWith('.json') ? (
          <ProfileEditor
            content={activeTab.content}
            onChange={(next) => updateTabContent(activeTab.relPath, next)}
          />
        ) : /\.(csv|xlsx)$/i.test(activeTab.relPath) ? (
          <TestDataViewer
            relPath={activeTab.relPath}
            content={activeTab.content}
            onChange={(next) => updateTabContent(activeTab.relPath, next)}
          />
        ) : (
          <div style={{ height: '100%', minHeight: 320, border: '1px solid var(--border)' }}>
            <Editor
              height="100%"
              defaultLanguage={activeTab.relPath.endsWith('.json') ? 'json' : 'typescript'}
              theme={settings.theme === 'dark' ? 'vs-dark' : 'light'}
              value={activeTab.content}
              onChange={(val) => updateTabContent(activeTab.relPath, val ?? '')}
              options={{ minimap: { enabled: false }, fontSize: 13 }}
            />
          </div>
        )}
      </div>
    </section>
  );
}
