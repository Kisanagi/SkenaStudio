import Editor from '@monaco-editor/react';
import { Check, Save, Trash2, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useIdeStore } from '../store/useIdeStore.js';
import { ApiRequestEditor } from './editors/ApiRequestEditor.js';
import { ObjectRepoEditor } from './editors/ObjectRepoEditor.js';
import { ProfileEditor } from './editors/ProfileEditor.js';
import { TestCaseEditor } from './editors/TestCaseEditor.js';
import { TestSuiteEditor } from './editors/TestSuiteEditor.js';

export function EditorPane() {
  const {
    openTabs,
    activeTabPath,
    settings,
    openFile,
    updateTabContent,
    saveTab,
    closeTab,
    deleteFile,
  } = useIdeStore();
  const [confirmDeleteTab, setConfirmDeleteTab] = useState(false);

  const activeTab = openTabs.find((t) => t.relPath === activeTabPath) ?? null;

  useEffect(() => {
    setConfirmDeleteTab(false);
  }, [activeTabPath]);

  return (
    <section className="editor-area">
      <div className="tab-bar">
        {openTabs.map((tab) => (
          <div
            key={tab.relPath}
            className={`tab ${tab.relPath === activeTabPath ? 'active' : ''}`}
            onClick={() => void openFile(tab.relPath)}
          >
            <span>
              {tab.name}
              {tab.isDirty ? ' •' : ''}
            </span>
            {tab.isDirty && (
              <button
                className="btn-icon"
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
        <div
          style={{
            marginLeft: 'auto',
            marginRight: 8,
            display: 'inline-flex',
            alignItems: 'center',
            gap: 6,
            flexShrink: 0,
          }}
        >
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
          <div style={{ color: 'var(--text-secondary)', padding: 24 }}>
            Pilih Test Case, Test Object, Test Suite, atau Profile dari Explorer di sebelah kiri.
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
        ) : activeTab.relPath.startsWith('Profiles/') && activeTab.relPath.endsWith('.json') ? (
          <ProfileEditor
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
