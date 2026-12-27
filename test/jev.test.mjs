import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { personalJev } from '../src/jev.mjs';
import { examples } from '../src/part.mjs';
import { makeServer } from '../src/server.mjs';
import { createSession } from '../src/session.mjs';
import { localHttp } from '../src/transport.mjs';

const key = 'TEST-ONLY-DO-NOT-SEND',
  text = 'Une bride de 96 mm avec 8 trous de 8 mm et une épaisseur de 10,5 mm.';
const spec = { shape: 'flange', diameter: 'n0', holes: 'n1', holeDiameter: 'n1', thickness: 'n2' };
const mock = (choices = spec, onSend = () => {}) =>
  personalJev(key, async (url, options) => {
    assert.equal(url, 'https://api.typesafe.ai/v1/systemone');
    assert.equal(options.headers.Authorization, 'Bearer ' + key);
    assert.equal(options.redirect, 'error');
    assert.equal(options.body.includes(key), false);
    const body = JSON.parse(options.body);
    assert.equal(body.model, 'jev-latest');
    const answers = Object.fromEntries(
      Object.keys(body.questions).map((q) => [
        q,
        { type: 'choice', choice: choices[q] || 'none', confidence: 0.93 },
      ]),
    );
    await onSend(body, answers);
    return Response.json({ answers });
  });
test('Personal key must be explicitly supplied. CLI rejects keys in args and --jev outside web', () => {
  assert.throws(() => personalJev(''));
  assert.throws(() => personalJev('with space'));
  for (const args of [
    ['--jev'],
    ['http', '--jev'],
    ['web', '--jev'],
    ['web', '--jev', key],
    ['web', '--key', key],
  ]) {
    const r = spawnSync(process.execPath, ['bin/cli.mjs', ...args], {
      env: { PATH: process.env.PATH },
      input: '',
      timeout: 6500,
    });
    assert.equal(r.status, 1);
    assert.ok(!r.stderr.toString().includes(key));
    assert.ok(!r.stdout.toString().includes(key));
  }
});
test('Only explicitly written numbers, no file paths, no existing dimensions, same 8 used twice, decimal comma', async () => {
  const propose = mock(spec, (body) =>
    assert.deepEqual(body.state, { request: text, current_shape: 'plate' }),
  );
  const r = await propose(text, { ...examples.plate, width: 639 });
  assert.deepEqual(r.part, { ...examples.flange, holes: 8, thickness: 10.5 });
  assert.deepEqual(new Set(r.specified), new Set(['diameter', 'holes', 'holeDiameter', 'thickness']));
  const p = await mock({ shape: 'current', thickness: 'n0' })('épaisseur 7 mm', {
    ...examples.plate,
    width: 639,
  });
  assert.equal(p.part.width, 639);
  assert.equal(p.part.thickness, 7);
});
test('Reject empty, oversized and unsupported inputs before calling a provider', async () => {
  let calls = 0;
  const propose = personalJev(key, async () => {
    calls++;
  });
  for (const s of [
    '',
    'not numeric',
    '1'.repeat(460),
    '3 cm',
    '2 pouces',
    '4” / 2',
    '20.1009 mm',
    '3e6',
    '8 mm ± 4',
    '-8 mm',
    '2m',
    '3,4,5',
    'plaque de 100 cm',
    'Ø15°',
    '1 2 3 4 5 6 7 8 9 10 11',
  ])
    await assert.rejects(propose(s, examples.plate));
  assert.equal(calls, 0);
});
test('Do not silently guess, ignore a dimension, accept a new number, mix templates or produce bad geometry', async () => {
  for (const choice of [
    { shape: 'none' },
    { ...spec, thickness: 'none' },
    { ...spec, width: 'n0' },
    { ...spec, diameter: 'n9' },
    { ...spec, shape: 'constructor' },
    { ...spec, shape: 'plate' },
    { ...spec, holes: 'n2' },
  ]) {
    await assert.rejects(mock(choice)(text, examples.plate));
  }
  await assert.rejects(mock(spec, (_, a) => (a.holes.confidence = 0.03))(text, examples.plate), {
    code: 'uncertain',
  });
  await assert.rejects(mock(spec, (_, a) => delete a.holes)(text, examples.plate), { code: 'response' });
  await assert.rejects(mock(spec)(text.replace('96', '42'), examples.plate), { code: 'geometry' });
});
test('Do not leak provider or transport errors; no automatic retry', async () => {
  let count = 0;
  for (const [status, reason] of [
    [401, 'auth'],
    [429, 'limit'],
    [503, 'offline'],
    [0, 'offline'],
  ]) {
    const propose = personalJev(key, async () => {
      count++;
      if (!status) throw Error(key);
      return new Response(key, { status });
    });
    await assert.rejects(
      propose(text, examples.plate),
      (e) => e.message === reason && !String(e.stack).includes(key),
    );
  }
  assert.equal(count, 4);
});
async function run(suggest, fn) {
  const session = createSession(undefined, suggest);
  const host = await localHttp(() => makeServer(session), 0, session.editor);
  const base = new URL(host.url).origin;
  try {
    const html = await (await fetch(base)).text();
    assert(!html.includes(key));
    const id = html.match(/data-session="([a-f0-9-]+)"/)[1];
    assert(html.includes('data-jev="' + (suggest ? 'on' : 'off') + '"'));
    const headers = { 'content-type': 'application/json', 'x-talkcad-editor': id };
    const submit = (data, origin = base, h = {}, route = 'jev') =>
      fetch(base + '/api/' + route, {
        method: 'POST',
        headers: { ...headers, ...(origin ? { origin } : {}), ...h },
        body: JSON.stringify(data),
      });
    const status = async () => await (await fetch(base + '/api/session', { headers })).json();
    await fn({ submit, status, base, session });
  } finally {
    await host.close();
  }
}
const msg = { text, version: 1, confirm: true };
test('Off by default. Require origin, session proof, explicit consent and current version. Proposal does not edit or enable MCP', async () => {
  await run(null, async ({ submit }) => assert.equal((await submit(msg)).status, 403));
  let count = 0;
  await run(
    mock(spec, () => count++),
    async ({ submit, status, base, session }) => {
      for (const [origin, h] of [
        ['', {}],
        ['https://example.net', {}],
        [base, { 'x-talkcad-editor': 'wrong' }],
        [base.replace('127.0.0.1', 'localhost'), {}],
      ])
        assert.equal((await submit(msg, origin, h)).status, 403);
      for (const bad of [
        { ...msg, confirm: false },
        { ...msg, part: {} },
        { ...msg, text: '' },
        { ...msg, version: 0 },
        { ...msg, text: 'x'.repeat(4400) },
      ])
        assert.ok((await submit(bad)).status >= 400);
      assert.equal(count, 0);
      const proposal = await (await submit(msg)).json();
      assert.equal(proposal.proposal.part.holes, 8);
      assert.equal(count, 1);
      assert.deepEqual((await status()).part, examples.plate);
      assert.throws(() => session.remoteRead());
      assert.ok(!JSON.stringify(proposal).includes(key));
      assert.equal(
        (await submit({ part: proposal.proposal.part, version: 1 }, base, {}, 'session')).status,
        200,
      );
      assert.equal((await status()).version, 2);
      assert.equal((await status()).part.holes, 8);
    },
  );
});
test('A slow response cannot replace a later edit or start a second call', async () => {
  let start, release;
  const entered = new Promise((r) => (start = r)),
    hold = new Promise((r) => (release = r));
  const provider = mock(spec, async () => {
    start();
    await hold;
  });
  await run(provider, async ({ submit, status, base }) => {
    const first = submit(msg);
    try {
      await entered;
      assert.equal((await (await submit(msg)).json()).error, 'busy');
      await submit({ part: examples.spacer, version: 1 }, base, {}, 'session');
    } finally {
      release();
    }
    assert.equal((await first).status, 409);
    assert.equal((await status()).part.kind, 'spacer');
  });
});
