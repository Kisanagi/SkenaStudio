import { Crosshair } from 'lucide-react';
import { useState } from 'react';
import { parsePlaywrightLocator, validateSelectorString } from '../../lib/locator-parser.js';

interface StepArgsEditorProps {
  stepId: string;
  argKeys: string[];
  args: Record<string, unknown>;
  objectIds: string[];
  testCases: string[];
  compact?: boolean;
  onChangeArgs: (nextArgs: Record<string, unknown>) => void;
  onRepickObject: (objectId: string) => void;
}

export function StepArgsEditor({
  argKeys,
  args,
  objectIds,
  testCases,
  compact = false,
  onChangeArgs,
  onRepickObject,
}: StepArgsEditorProps) {
  const [preferredMode, setPreferredMode] = useState<'object' | 'selector' | null>(null);

  if (argKeys.length === 0) {
    return compact ? null : <span style={{ color: 'var(--text-secondary)' }}>—</span>;
  }

  const hasDualTarget = argKeys.includes('objectId') && argKeys.includes('selector');
  const hasObjectId = Boolean(args.objectId);
  const hasSelector = Boolean(args.selector);
  const activeTargetMode: 'object' | 'selector' = hasObjectId
    ? 'object'
    : hasSelector
      ? 'selector'
      : (preferredMode ?? (objectIds.length > 0 ? 'object' : 'selector'));

  const visibleKeys = hasDualTarget
    ? argKeys.filter((k) => (activeTargetMode === 'object' ? k !== 'selector' : k !== 'objectId'))
    : argKeys;

  const labelGap = compact ? 3 : 4;
  const fontSize = compact ? 11 : undefined;

  return (
    <>
      {hasDualTarget && (
        <div
          style={{
            display: 'inline-flex',
            border: '1px solid var(--border)',
            borderRadius: 4,
            overflow: 'hidden',
          }}
        >
          <button
            type="button"
            className="btn-icon"
            title="Pakai Object Repository"
            style={{
              padding: '2px 6px',
              fontSize: 11,
              borderRadius: 0,
              background: activeTargetMode === 'object' ? 'var(--accent)' : 'transparent',
              color: activeTargetMode === 'object' ? '#fff' : 'var(--text-secondary)',
            }}
            onClick={() => {
              const nextArgs = { ...args };
              delete nextArgs.selector;
              setPreferredMode('object');
              onChangeArgs(nextArgs);
            }}
          >
            Obj
          </button>
          <button
            type="button"
            className="btn-icon"
            title="Pakai Selector langsung"
            style={{
              padding: '2px 6px',
              fontSize: 11,
              borderRadius: 0,
              background: activeTargetMode === 'selector' ? 'var(--accent)' : 'transparent',
              color: activeTargetMode === 'selector' ? '#fff' : 'var(--text-secondary)',
            }}
            onClick={() => {
              const nextArgs = { ...args };
              delete nextArgs.objectId;
              setPreferredMode('selector');
              onChangeArgs(nextArgs);
            }}
          >
            Sel
          </button>
        </div>
      )}

      {visibleKeys.map((argKey) => {
        const rawVal = args[argKey];
        const strVal =
          rawVal === undefined
            ? ''
            : typeof rawVal === 'object'
              ? JSON.stringify(rawVal)
              : String(rawVal);

        if (argKey === 'objectId' && objectIds.length > 0) {
          return (
            <label
              key={argKey}
              style={{ display: 'inline-flex', alignItems: 'center', gap: labelGap }}
            >
              <span style={{ fontSize, color: 'var(--text-secondary)' }}>{argKey}:</span>
              <select
                value={strVal}
                onChange={(e) => {
                  const nextArgs = { ...args };
                  if (e.target.value) nextArgs[argKey] = e.target.value;
                  else delete nextArgs[argKey];
                  onChangeArgs(nextArgs);
                }}
              >
                <option value="">(none)</option>
                {objectIds.map((oid) => (
                  <option key={oid} value={oid}>
                    {oid}
                  </option>
                ))}
              </select>
              {strVal && (
                <button
                  type="button"
                  className="btn-icon"
                  title={`Re-pick "${strVal}" di browser`}
                  onClick={() => onRepickObject(strVal)}
                >
                  <Crosshair size={compact ? 12 : 13} />
                </button>
              )}
            </label>
          );
        }

        if (argKey === 'testCase' && testCases.length > 0) {
          return (
            <label
              key={argKey}
              style={{ display: 'inline-flex', alignItems: 'center', gap: labelGap }}
            >
              <span style={{ fontSize, color: 'var(--text-secondary)' }}>{argKey}:</span>
              <select
                value={strVal}
                onChange={(e) => {
                  const nextArgs = { ...args };
                  if (e.target.value) nextArgs[argKey] = e.target.value;
                  else delete nextArgs[argKey];
                  onChangeArgs(nextArgs);
                }}
              >
                <option value="">(pilih test case)</option>
                {testCases.map((tcPath) => (
                  <option key={tcPath} value={tcPath}>
                    {tcPath}
                  </option>
                ))}
              </select>
            </label>
          );
        }

        const selectorWarning = argKey === 'selector' ? validateSelectorString(strVal) : null;

        return (
          <label
            key={argKey}
            style={{ display: 'inline-flex', alignItems: 'center', gap: labelGap }}
          >
            <span style={{ fontSize, color: 'var(--text-secondary)' }}>{argKey}:</span>
            <input
              style={{
                width: argKey === 'selector' ? (compact ? 160 : 200) : compact ? 120 : 140,
                borderColor: selectorWarning ? 'var(--danger)' : undefined,
              }}
              placeholder={
                argKey === 'selector' ? 'CSS, role=..., atau paste Playwright' : undefined
              }
              title={selectorWarning ?? undefined}
              value={strVal}
              onChange={(e) => {
                const nextArgs = { ...args };
                const raw = e.target.value;
                const val =
                  argKey === 'selector' ? (parsePlaywrightLocator(raw)?.selector ?? raw) : raw;
                if (val === '') delete nextArgs[argKey];
                else nextArgs[argKey] = val;
                onChangeArgs(nextArgs);
              }}
            />
            {selectorWarning && (
              <span style={{ fontSize: 11, color: 'var(--danger)' }} title={selectorWarning}>
                ⚠
              </span>
            )}
          </label>
        );
      })}

      {hasDualTarget && hasObjectId && hasSelector && (
        <span
          style={{
            fontSize: 11,
            color: 'var(--warning)',
            display: 'inline-flex',
            alignItems: 'center',
            gap: 4,
          }}
        >
          ⚠ selector lama tersimpan &amp; diabaikan saat objectId aktif
          <button
            type="button"
            className="btn-icon"
            style={{ fontSize: 11, textDecoration: 'underline' }}
            onClick={() => {
              const nextArgs = { ...args };
              delete nextArgs.objectId;
              setPreferredMode('selector');
              onChangeArgs(nextArgs);
            }}
          >
            Pakai Selector
          </button>
        </span>
      )}
    </>
  );
}
