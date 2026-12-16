import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { createServer, type Server } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { KeywordRegistry, loadProject, runTestSuite } from '@skena/core';
import { ProjectConfigSchema, TestSuiteSchema } from '@skena/schema';
import ExcelJS from 'exceljs';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { evaluatePath } from './client.js';
import { registerApiPlugin } from './index.js';

let server: Server;
let baseUrl: string;

beforeAll(async () => {
  server = createServer((req, res) => {
    const url = req.url ?? '/';
    if (url === '/api/login') {
      res.writeHead(200, {
        'Content-Type': 'application/json',
        'X-Session-Token': 'hdr-secret-abc',
      });
      res.end(JSON.stringify({ auth: { accessToken: 'secret-token' } }));
      return;
    }

    if (url.startsWith('/api/user/')) {
      const auth = req.headers.authorization;
      if (auth !== 'Bearer secret-token') {
        res.writeHead(401, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ error: 'unauthorized' }));
        return;
      }
      const name = decodeURIComponent(url.slice('/api/user/'.length));
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ user: { name, active: true }, roles: ['qa', 'admin'] }));
      return;
    }

    if (url === '/soap/echo') {
      res.writeHead(200, { 'Content-Type': 'text/xml; charset=utf-8' });
      res.end(
        `<soap:Envelope xmlns:soap="http://schemas.xmlsoap.org/soap/envelope/"><soap:Body><EchoResponse><Message>Hello SOAP</Message></EchoResponse></soap:Body></soap:Envelope>`,
      );
      return;
    }

    res.writeHead(404);
    res.end();
  });

  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', () => resolve()));
  const addr = server.address();
  if (!addr || typeof addr === 'string') throw new Error('Bind failed');
  baseUrl = `http://127.0.0.1:${addr.port}`;
});

afterAll(async () => {
  await new Promise<void>((resolve, reject) =>
    server.close((err) => (err ? reject(err) : resolve())),
  );
});

describe('@skena/plugin-api + data-driven + checkpoint + parallel', () => {
  it('runs REST (auth, JSONPath, JSON Schema), SOAP/XML, Checkpoint, CSV & Excel data-driven in parallel', async () => {
    const dir = await mkdtemp(join(tmpdir(), 'skena-fase4-'));
    try {
      await Promise.all([
        mkdir(join(dir, 'Profiles'), { recursive: true }),
        mkdir(join(dir, 'API Requests'), { recursive: true }),
        mkdir(join(dir, 'Checkpoints'), { recursive: true }),
        mkdir(join(dir, 'Test Data'), { recursive: true }),
        mkdir(join(dir, 'Test Cases'), { recursive: true }),
        mkdir(join(dir, 'Test Suites'), { recursive: true }),
      ]);

      await writeFile(
        join(dir, 'project.json'),
        JSON.stringify(ProjectConfigSchema.parse({ name: 'API & Data Demo' }), null, 2),
      );
      await writeFile(
        join(dir, 'Profiles', 'default.json'),
        JSON.stringify({
          name: 'default',
          variables: { baseUrl, token: 'secret-token' },
        }),
      );

      // REST Request Object
      await writeFile(
        join(dir, 'API Requests', 'getUser.api.json'),
        JSON.stringify({
          id: 'getUser',
          name: 'Get User',
          protocol: 'rest',
          method: 'GET',
          url: '${baseUrl}/api/user/${userName}',
          auth: { type: 'bearer', token: '${token}' },
        }),
      );

      // SOAP Request Object
      await writeFile(
        join(dir, 'API Requests', 'soapEcho.api.json'),
        JSON.stringify({
          id: 'soapEcho',
          name: 'SOAP Echo',
          protocol: 'soap',
          method: 'POST',
          url: '${baseUrl}/soap/echo',
          body: '<Envelope><Body><Echo/></Body></Envelope>',
        }),
      );

      // Checkpoint snapshot
      await writeFile(
        join(dir, 'Checkpoints', 'aliceSnapshot.checkpoint.json'),
        JSON.stringify({
          id: 'aliceSnapshot',
          name: 'Alice Response Snapshot',
          expected: { user: { name: 'Alice', active: true }, roles: ['qa', 'admin'] },
        }),
      );

      // CSV Test Data
      await writeFile(
        join(dir, 'Test Data', 'users.csv'),
        'userName,expectedRole\nAlice,qa\nBob,qa\n',
      );

      // Excel Test Data (.xlsx)
      const wb = new ExcelJS.Workbook();
      const sheet = wb.addWorksheet('Users');
      sheet.addRow(['userName', 'expectedRole']);
      sheet.addRow(['Charlie', 'qa']);
      await wb.xlsx.writeFile(join(dir, 'Test Data', 'users.xlsx'));

      // Test Case 1: REST API + JSONPath + JSON Schema
      await writeFile(
        join(dir, 'Test Cases', 'api-user.tc.json'),
        JSON.stringify({
          id: 'tc-api-user',
          name: 'Verify User API',
          steps: [
            { id: 's1', keyword: 'sendRequest', args: { requestId: 'getUser' } },
            { id: 's2', keyword: 'verifyStatusCode', args: { expected: 200 } },
            {
              id: 's3',
              keyword: 'verifyJsonPath',
              args: { path: '$.user.name', expected: '${userName}' },
            },
            {
              id: 's4',
              keyword: 'verifyJsonPath',
              args: { path: '$.roles[0]', expected: '${expectedRole}' },
            },
            {
              id: 's5',
              keyword: 'verifySchema',
              args: {
                schema: {
                  type: 'object',
                  required: ['user', 'roles'],
                  properties: {
                    user: { type: 'object', required: ['name', 'active'] },
                    roles: { type: 'array' },
                  },
                },
              },
            },
          ],
        }),
      );

      // Test Case 2: SOAP + Checkpoint
      await writeFile(
        join(dir, 'Test Cases', 'soap-and-checkpoint.tc.json'),
        JSON.stringify({
          id: 'tc-soap-cp',
          name: 'SOAP & Checkpoint',
          steps: [
            { id: 's1', keyword: 'sendRequest', args: { requestId: 'soapEcho' } },
            { id: 's2', keyword: 'verifyStatusCode', args: { expected: 200 } },
            {
              id: 's3',
              keyword: 'verifyXmlPath',
              args: { path: 'Envelope.Body.EchoResponse.Message', expected: 'Hello SOAP' },
            },
            {
              id: 's4',
              keyword: 'sendRequest',
              args: {
                method: 'GET',
                url: '${baseUrl}/api/user/Alice',
                auth: { type: 'bearer', token: '${token}' },
              },
            },
            {
              id: 's5',
              keyword: 'verifyCheckpoint',
              args: { checkpointId: 'aliceSnapshot', source: 'lastResponse' },
            },
          ],
        }),
      );

      // Suite 1: CSV data-driven + SOAP with 2 parallel workers
      await writeFile(
        join(dir, 'Test Suites', 'api-csv.suite.json'),
        JSON.stringify(
          TestSuiteSchema.parse({
            id: 'suite-api-csv',
            name: 'API CSV Parallel Suite',
            testCases: ['Test Cases/api-user.tc.json', 'Test Cases/soap-and-checkpoint.tc.json'],
            workers: 2,
            dataBindings: [
              { testCase: 'Test Cases/api-user.tc.json', dataFile: 'Test Data/users.csv' },
            ],
          }),
        ),
      );

      // Suite 2: Excel data-driven
      await writeFile(
        join(dir, 'Test Suites', 'api-xlsx.suite.json'),
        JSON.stringify(
          TestSuiteSchema.parse({
            id: 'suite-api-xlsx',
            name: 'API Excel Suite',
            testCases: ['Test Cases/api-user.tc.json'],
            dataBindings: [
              {
                testCase: 'Test Cases/api-user.tc.json',
                dataFile: 'Test Data/users.xlsx',
                sheetName: 'Users',
              },
            ],
          }),
        ),
      );

      const project = await loadProject(dir);
      const registry = new KeywordRegistry();
      registerApiPlugin(registry);

      const csvRes = await runTestSuite({
        project,
        suiteRef: 'Test Suites/api-csv.suite.json',
        registry,
      });
      expect(csvRes.status).toBe('passed');
      expect(csvRes.cases).toHaveLength(3); // 2 CSV rows + 1 SOAP/Checkpoint case

      const xlsxRes = await runTestSuite({
        project,
        suiteRef: 'Test Suites/api-xlsx.suite.json',
        registry,
      });
      expect(xlsxRes.status).toBe('passed');
      expect(xlsxRes.cases).toHaveLength(1);
      expect(xlsxRes.cases[0]?.caseName).toContain('[row 1]');
    } finally {
      await rm(dir, { recursive: true, force: true });
    }
  });

  it('chains API requests with extractJsonPath & extractHeader and masks sensitive tokens', async () => {
    const dir = await mkdtemp(join(tmpdir(), 'skena-api-chain-'));
    try {
      await Promise.all([
        mkdir(join(dir, 'Profiles'), { recursive: true }),
        mkdir(join(dir, 'Test Cases'), { recursive: true }),
      ]);
      await writeFile(
        join(dir, 'project.json'),
        JSON.stringify(ProjectConfigSchema.parse({ name: 'API Chain' })),
      );
      await writeFile(
        join(dir, 'Profiles', 'default.json'),
        JSON.stringify({ name: 'default', variables: { baseUrl } }),
      );
      await writeFile(
        join(dir, 'Test Cases', 'chain.tc.json'),
        JSON.stringify({
          id: 'tc-chain',
          name: 'Login then Fetch User',
          steps: [
            {
              id: 'c1',
              keyword: 'sendRequest',
              args: { method: 'POST', url: '${baseUrl}/api/login' },
            },
            {
              id: 'c2',
              keyword: 'extractJsonPath',
              args: { path: '$.auth.accessToken', saveAs: 'authToken' },
            },
            {
              id: 'c3',
              keyword: 'extractHeader',
              args: { headerName: 'X-Session-Token', saveAs: 'sessionToken' },
            },
            {
              id: 'c4',
              keyword: 'sendRequest',
              args: {
                method: 'GET',
                url: '${baseUrl}/api/user/ChainedUser',
                headers: { Authorization: 'Bearer ${authToken}' },
              },
            },
            { id: 'c5', keyword: 'verifyStatusCode', args: { expected: 200 } },
            {
              id: 'c6',
              keyword: 'verifyJsonPath',
              args: { path: '$.user.name', expected: 'ChainedUser' },
            },
          ],
        }),
      );

      const { runSingleTestCase, EventBus } = await import('@skena/core');
      const project = await loadProject(dir);
      const registry = new KeywordRegistry();
      registerApiPlugin(registry);

      const events: string[] = [];
      const bus = new EventBus();
      bus.pipeNdjson((line) => events.push(line));

      const res = await runSingleTestCase({
        project,
        caseRef: 'Test Cases/chain.tc.json',
        registry,
        eventBus: bus,
      });
      expect(res.status).toBe('passed');
      const rawLog = events.join('\n');
      expect(rawLog).not.toContain('secret-token');
      expect(rawLog).not.toContain('hdr-secret-abc');
    } finally {
      await rm(dir, { recursive: true, force: true });
    }
  });

  it('blocks prototype-chain access (__proto__, prototype, constructor, toString) in evaluatePath', () => {
    const sample = { user: { name: 'Alice' }, items: [{ id: 7 }] };
    expect(evaluatePath(sample, '$.user.name')).toBe('Alice');
    expect(evaluatePath(sample, '$.items[0].id')).toBe(7);
    expect(evaluatePath(sample, '$.__proto__')).toBeUndefined();
    expect(evaluatePath(sample, '$.__proto__.polluted')).toBeUndefined();
    expect(evaluatePath(sample, '$.constructor')).toBeUndefined();
    expect(evaluatePath(sample, '$.constructor.name')).toBeUndefined();
    expect(evaluatePath(sample, '$.prototype')).toBeUndefined();
    expect(evaluatePath(sample, '$.user.toString')).toBeUndefined();
  });

  it('auto-applies Content-Type: application/json for valid REST JSON body only when unset', async () => {
    const { executeApiRequest } = await import('./client.js');
    const seenContentTypes: Array<string | undefined> = [];

    const srv = createServer((req, res) => {
      seenContentTypes.push(req.headers['content-type']);
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ ok: true }));
    });
    await new Promise<void>((resolve) => srv.listen(0, '127.0.0.1', () => resolve()));
    const addr = srv.address();
    const port = typeof addr === 'object' && addr ? addr.port : 0;

    try {
      await executeApiRequest({
        id: 'auto-json',
        name: 'auto-json',
        protocol: 'rest',
        method: 'POST',
        url: `http://127.0.0.1:${port}/test`,
        headers: {},
        auth: { type: 'none' },
        body: '{"from":"KIX","to":"NRT"}',
      });

      await executeApiRequest({
        id: 'custom-ct',
        name: 'custom-ct',
        protocol: 'rest',
        method: 'POST',
        url: `http://127.0.0.1:${port}/test`,
        headers: { 'Content-Type': 'application/vnd.api+json' },
        auth: { type: 'none' },
        body: '{"from":"KIX","to":"NRT"}',
      });

      expect(seenContentTypes[0]).toBe('application/json');
      expect(seenContentTypes[1]).toBe('application/vnd.api+json');
    } finally {
      await new Promise<void>((resolve) => srv.close(() => resolve()));
    }
  });
});
