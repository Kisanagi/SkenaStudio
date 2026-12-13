#!/usr/bin/env node
import { createInterface } from 'node:readline';
import { BrowserTypeSchema } from '@skena/schema';
import { RecorderSession } from './session.js';

function parseArgs(argv: string[]) {
  let url = 'about:blank';
  let browser: 'chromium' | 'firefox' | 'webkit' = 'chromium';
  let mode: 'record' | 'spy' = 'record';

  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === '--url' && argv[i + 1]) url = argv[++i]!;
    else if (arg === '--browser' && argv[i + 1]) browser = BrowserTypeSchema.parse(argv[++i]);
    else if (arg === '--mode' && (argv[i + 1] === 'record' || argv[i + 1] === 'spy')) {
      mode = argv[++i] as 'record' | 'spy';
    }
  }
  return { url, browser, mode };
}

const opts = parseArgs(process.argv.slice(2));
const session = new RecorderSession();

const writeEvent = (ev: unknown) => {
  process.stdout.write(`${JSON.stringify(ev)}\n`);
};

const rl = createInterface({ input: process.stdin });
rl.on('line', (line) => {
  const cmd = line.trim();
  if (cmd === 'pause') {
    void session.setMode('paused');
  } else if (cmd === 'resume' || cmd === 'mode:record') {
    void session.setMode('record');
  } else if (cmd === 'mode:spy') {
    void session.setMode('spy');
  } else if (cmd === 'stop') {
    void session.stop().then(() => process.exit(0));
  }
});

try {
  await session.start({
    url: opts.url,
    browser: opts.browser,
    mode: opts.mode,
    headless: false,
    onEvent: (ev) => {
      writeEvent(ev);
      if (ev.type === 'closed') {
        process.exit(0);
      }
    },
  });
} catch (err) {
  writeEvent({
    type: 'error',
    message: err instanceof Error ? err.message : String(err),
  });
  process.exit(1);
}
