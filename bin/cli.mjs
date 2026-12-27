#!/usr/bin/env node
import { parseArgs } from 'node:util';
import { writeFile, readFile } from 'node:fs/promises';
import { design, examples, fields, previewLink } from '../src/part.mjs';
import { textFile } from '../src/profile.mjs';
const help = `TalkCAD Lite · millimetres
  talkcad-lite                         Run the stdio MCP server
  talkcad-lite web [--port 7314]       Start a local 3D editor with optional MCP editing
  talkcad-lite web --jev               Enable optional suggestions using your own Jev API key
  talkcad-lite http [--port 7314]      Start a stateless MCP endpoint on loopback
  talkcad-lite templates               Show defaults and valid input dimensions
  talkcad-lite inspect PART            Validate and measure a template or file
  talkcad-lite export PART --format svg|dxf|json|talkcad|stl [--out file]
PART is plate, flange, spacer or an existing Lite JSON file.
Override dimensions with --set width=120 --set bore=0. Existing files are never replaced.`;
const load = async (file) =>
  Object.hasOwn(examples, file) ? examples[file] : JSON.parse(await readFile(file, 'utf8'));
async function main() {
  const {
    values: v,
    positionals: [cmd = 'stdio', id, ...rest],
  } = parseArgs({
    allowPositionals: true,
    options: {
      help: { type: 'boolean' },
      jev: { type: 'boolean' },
      set: { type: 'string', multiple: true },
      format: { type: 'string' },
      out: { type: 'string' },
      port: { type: 'string' },
    },
  });
  if (v.help || cmd === 'help') return console.log(help);
  if (v.jev && cmd !== 'web') throw Error('Use web --jev.');
  if (rest.length) throw Error(help);
  if (['web', 'http', 'stdio'].includes(cmd)) {
    if (id || Object.keys(v).some((k) => !['port', 'jev'].includes(k) || cmd === 'stdio')) throw Error(help);
    const { makeServer } = await import('../src/server.mjs');
    const { serve, stdio } = await import('../src/transport.mjs');
    if (cmd === 'stdio') return stdio(makeServer);
    let suggest = null;
    if (v.jev) {
      const { personalJev, readPersonalKey } = await import('../src/jev.mjs');
      suggest = personalJev(await readPersonalKey());
    }
    const session =
      cmd === 'web' ? (await import('../src/session.mjs')).createSession(undefined, suggest) : null;
    return serve(() => makeServer(session), Number(v.port ?? 7314), session?.editor);
  }
  if (cmd === 'templates') return console.log(JSON.stringify({ examples, fields }, null, 2));
  if (!id || !['inspect', 'export'].includes(cmd)) throw Error(help);
  const p = { ...(await load(id)) };
  for (const arg of v.set || []) {
    const [key, value, ...extra] = arg.split('=');
    if (extra.length || !Object.hasOwn(fields[p.kind] || {}, key) || !value?.trim())
      throw Error('Invalid parameter override.');
    p[key] = Number(value);
  }
  const result = design(p);
  if (cmd === 'inspect') return console.log(JSON.stringify({ ...result, preview: previewLink(p) }, null, 2));
  const f = v.format ?? 'json';
  if (f === 'stl' && !v.out) throw Error('Use --out filename.stl for binary STL.');
  const bytes = f === 'stl' ? (await import('../src/mesh.mjs')).binarySTL(p) : textFile(p, f);
  if (v.out) await writeFile(v.out, bytes, { flag: 'wx' });
  else process.stdout.write(bytes);
}
main().catch((e) => {
  console.error(e.message);
  process.exitCode = 1;
});
