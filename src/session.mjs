import { randomUUID } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { design, examples } from './part.mjs';
const assets = {
  '/': ['index.html', 'text/html; charset=utf-8'],
  '/main.js': ['main.js', 'text/javascript'],
  '/style.css': ['style.css', 'text/css'],
  '/mark.svg': ['mark.svg', 'image/svg+xml'],
  '/font.woff2': ['font.woff2', 'font/woff2'],
  '/mono.woff2': ['mono.woff2', 'font/woff2'],
  '/NOTICES.txt': ['NOTICES.txt', 'text/plain; charset=utf-8'],
};
export function createSession(initial = examples.plate, suggest = null) {
  let current = Object.freeze(design(initial).part);
  let version = 1,
    sharing = false,
    actor = 'initial';
  const editorKey = randomUUID();
  const snapshot = () => ({ part: { ...current }, version, sharing, actor });
  const check = (v) => {
    if (v !== version) throw Error('Stale revision. Read the current part again.');
  };
  function commit(part, source) {
    current = Object.freeze(design(part).part);
    version++;
    actor = source;
    return snapshot();
  }
  function remoteRead() {
    if (!sharing) throw Error('Sharing is off. Enable MCP editing in the local TalkCAD Lite window.');
    return snapshot();
  }
  function remoteApply(part, v) {
    remoteRead();
    check(v);
    return commit(part, 'mcp');
  }
  async function editor(req, res, finish) {
    const respond = (type, data, status = 200) => {
      res.writeHead(status, {
        'content-type': type,
        'cache-control': 'no-store',
        'X-Content-Type-Options': 'nosniff',
        'Content-Security-Policy':
          "default-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; connect-src 'self'; form-action 'none'; base-uri 'none'; frame-ancestors 'none'",
        'Referrer-Policy': 'no-referrer',
      });
      res.end(data);
    };
    if (req.method === 'GET' && Object.hasOwn(assets, req.url)) {
      const [file, mime] = assets[req.url],
        data = await readFile(new URL('../docs/' + file, import.meta.url));
      return respond(
        mime,
        file === 'index.html'
          ? data
              .toString()
              .replace('data-jev="off"', suggest ? 'data-jev="on"' : 'data-jev="off"')
              .replace(/data-session(?:="")?/, 'data-session="' + editorKey + '"')
          : data,
      );
    }
    const ask = req.url === '/api/jev';
    if (ask && (!suggest || req.method !== 'POST' || req.headers.origin !== 'http://' + req.headers.host))
      return finish(403, 'Option unavailable.');
    if (!ask && req.url !== '/api/session') return finish(404, 'Not found.');
    if (req.headers['x-talkcad-editor'] !== editorKey) return finish(403, 'Open the local editor.');
    const json = (data, status) => respond('application/json', JSON.stringify(data), status);
    if (req.method === 'GET') return json(snapshot());
    if (req.method !== 'POST') return finish(405, 'GET or POST required.');
    if (!/^application\/json(?:\s*;|$)/i.test(req.headers['content-type'] || ''))
      return finish(415, 'JSON required.');
    let body = '';
    req.setEncoding('utf8');
    for await (const b of req) {
      body += b;
      if (body.length > 4096) return finish(413, 'Request too large.');
    }
    const msg = JSON.parse(body);
    if (msg.version !== version) return json(snapshot(), 409);
    if (ask) {
      if (
        msg.confirm !== true ||
        typeof msg.text !== 'string' ||
        Object.keys(msg).some((k) => !['text', 'version', 'confirm'].includes(k))
      )
        return finish(400, 'Invalid request.');
      try {
        const proposal = await suggest(msg.text, current);
        if (msg.version !== version) return json({ error: 'stale' }, 409);
        return json({ version, proposal });
      } catch (error) {
        const code = [
          'units',
          'input',
          'geometry',
          'auth',
          'busy',
          'limit',
          'uncertain',
          'response',
          'offline',
        ].includes(error?.code)
          ? error.code
          : 'offline';
        return json({ error: code }, 422);
      }
    }
    if (msg.sharing !== undefined && typeof msg.sharing !== 'boolean')
      return finish(400, 'Invalid sharing state.');
    if (!msg.part && msg.sharing == null) return finish(400, 'Missing part or sharing state.');
    if (msg.part) commit(msg.part, 'editor');
    else {
      version++;
      actor = 'editor';
    }
    if (msg.sharing !== undefined) sharing = msg.sharing;
    return json(snapshot());
  }
  return { editor, remoteRead, remoteApply };
}
