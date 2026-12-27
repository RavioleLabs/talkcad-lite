import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StdioClientTransport } from '@modelcontextprotocol/sdk/client/stdio.js';
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js';
import { makeServer } from '../src/server.mjs';
import { createSession } from '../src/session.mjs';
import { localHttp } from '../src/transport.mjs';

test('real MCP stdio tools, resources, preview and text exports', async () => {
  const client = new Client({ name: 'client', version: '1.0.0' });
  const call = (name, args) => client.callTool({ name, arguments: args });
  try {
    await client.connect(new StdioClientTransport({ command: process.execPath, args: ['bin/cli.mjs'] }));
    const { tools } = await client.listTools();
    assert.equal(tools.length, 3);
    const ui = tools.find((t) => t.name === 'talkcad_design')._meta.ui.resourceUri;
    const html = (await client.readResource({ uri: ui })).contents[0];
    assert.equal(html.mimeType, 'text/html;profile=mcp-app');
    assert.ok(html.text.includes('TalkCAD Lite') && !html.text.includes('/*PANEL*/'));
    const template = await call('talkcad_templates', {});
    assert.equal(template.structuredContent.examples.plate.width, 120);
    const r = await call('talkcad_design', { part: { kind: 'flange', diameter: 114 } });
    assert.equal(r.structuredContent.cuts.length, 7);
    const failed = await call('talkcad_design', { part: { kind: 'spacer', bore: 80 } });
    assert.ok(failed.isError);
    assert.ok((await call('talkcad_design', { part: { kind: 'plate', unknown: 12 } })).isError);
    for (const format of ['svg', 'dxf', 'talkcad', 'json']) {
      const exp = await call('talkcad_export', { part: { kind: 'spacer' }, format });
      assert.ok(exp.structuredContent.text.length > 50);
    }
  } finally {
    await client.close();
  }
});

test('loopback editor requires opt-in, rejects stale revisions and closes the shared session', async () => {
  const session = createSession();
  const host = await localHttp(() => makeServer(session), 0, session.editor);
  const base = new URL(host.url).origin;
  const c = new Client({ name: 'handoff', version: '1.0' });
  const run = (name, args = {}) => c.callTool({ name, arguments: args });
  try {
    assert.equal((await fetch(base + '/api/session')).status, 403);
    assert.equal((await fetch(base + '/src/part.mjs')).status, 404);
    assert.equal((await fetch(base, { headers: { origin: 'https://example.net' } })).status, 403);
    assert.equal((await fetch(base + '/main.js')).status, 200);
    const match = (await (await fetch(base)).text()).match(/data-session="([a-f0-9-]+)"/);
    assert.ok(match);
    const edit = async (data) =>
      fetch(base + '/api/session', {
        method: 'POST',
        headers: { 'content-type': 'application/json', 'x-talkcad-editor': match[1] },
        body: JSON.stringify(data),
      });
    await c.connect(new StreamableHTTPClientTransport(new URL(host.url)));
    assert.equal((await c.listTools()).tools.length, 5);
    assert.ok((await run('talkcad_current')).isError);
    assert.ok((await run('talkcad_apply', { part: { kind: 'plate' }, version: 1 })).isError);
    assert.equal((await edit({ version: 1, sharing: true })).status, 200);
    const read = (await run('talkcad_current')).structuredContent;
    assert.equal(read.version, 2);
    const args = { part: { ...read.part, width: 175 }, version: read.version };
    const applied = (await run('talkcad_apply', args)).structuredContent;
    assert.equal(applied.part.width, 175);
    assert.ok((await run('talkcad_apply', args)).isError);
    assert.equal((await edit({ version: 2, part: { kind: 'flange' } })).status, 409);
    assert.equal((await edit({ version: 3, part: { kind: 'flange', holes: 1 } })).status, 400);
    assert.equal((await run('talkcad_current')).structuredContent.part.width, 175);
    assert.equal((await edit({ version: 3, sharing: false })).status, 200);
    assert.ok((await run('talkcad_current')).isError);
  } finally {
    await c.close();
    await host.close();
  }
});
test('CLI validates before export and refuses a second write', async () => {
  const cli = (...args) =>
    execFileSync(process.execPath, ['bin/cli.mjs', ...args], { stdio: ['ignore', 'pipe', 'pipe'] });
  const dir = await mkdtemp(join(tmpdir(), 'lite-cad-')),
    file = join(dir, 'plate.stl');
  try {
    const result = JSON.parse(cli('inspect', 'examples/plate.json', '--set', 'holes=2'));
    assert.equal(result.metrics.holes, 3);
    assert.throws(() => cli('inspect', 'spacer', '--set', 'bore=55'));
    const write = () => cli('export', 'plate', '--format', 'stl', '--out', file);
    write();
    const b = await readFile(file);
    assert.equal(b.readUInt32LE(80) * 50 + 84, b.length);
    assert.throws(write);
    assert.ok(b.equals(await readFile(file)));
  } finally {
    await rm(dir, { recursive: true });
  }
});
