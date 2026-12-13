import { describe, expect, it } from 'vitest';
import { parseEvent, serializeEvent, type EngineEvent } from './index.js';

describe('@skena/core events', () => {
  it('round-trips NDJSON engine events', () => {
    const event: EngineEvent = {
      type: 'step:pass',
      timestamp: '2026-12-13T03:30:00.000Z',
      caseId: 'tc-login',
      stepId: 's1',
      durationMs: 120,
      message: 'Opened page',
    };

    const line = serializeEvent(event);
    expect(line).not.toContain('\n');
    expect(parseEvent(line)).toEqual(event);
  });

  it('rejects invalid event payloads', () => {
    expect(() => parseEvent('{"type":"unknown"}')).toThrow();
  });
});
