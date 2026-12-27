import { createServer } from 'node:http';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { StreamableHTTPServerTransport } from '@modelcontextprotocol/sdk/server/streamableHttp.js';

export async function stdio(factory) {
  const server = factory();
  await server.connect(new StdioServerTransport());
  return server;
}

// One protocol session per POST. Only loopback clients can reach this listener.
export async function localHttp(factory, port = 0, editor = null) {
  if (!Number.isInteger(port) || port < 0 || port > 65535)
    throw new RangeError('Choose a port between 0 and 65535.');
  const listener = createServer(async (req, res) => {
    const finish = (status, message) => {
      if (!res.headersSent)
        res.writeHead(status, {
          'content-type': 'text/plain; charset=utf-8',
          'cache-control': 'no-store',
        });
      if (!res.writableEnded) res.end(message);
    };
    const allowed = ['127.0.0.1', 'localhost'].map((s) => s + ':' + listener.address().port);
    if (!allowed.includes(req.headers.host)) return finish(403, 'Invalid host.');
    const origin = req.headers.origin;
    if (origin !== undefined && !allowed.some((host) => origin === 'http://' + host))
      return finish(403, 'Origin denied.');
    if (req.url !== '/mcp') {
      if (!editor) return finish(404, 'Use /mcp.');
      try {
        await editor(req, res, finish);
      } catch {
        finish(400, 'Invalid editor request.');
      }
      return;
    }
    if (req.method !== 'POST') {
      res.setHeader('Allow', 'POST');
      return finish(405, 'POST required.');
    }
    if (!/^application\/json(?:\s*;|$)/i.test(req.headers['content-type'] || ''))
      return finish(415, 'JSON required.');
    const max = 256 * 1024;
    if (Number(req.headers['content-length']) > max) return finish(413, 'Request too large.');
    try {
      let length = 0;
      const chunks = [];
      for await (const b of req) {
        if ((length += b.length) > max) return finish(413, 'Request too large.');
        chunks.push(b);
      }
      let data;
      try {
        data = JSON.parse(Buffer.concat(chunks).toString('utf8'));
      } catch {
        return finish(400, 'Malformed JSON.');
      }
      const server = factory();
      const transport = new StreamableHTTPServerTransport({
        sessionIdGenerator: undefined,
        enableJsonResponse: true,
      });
      res.once('close', () => server.close().catch(() => {}));
      await server.connect(transport);
      await transport.handleRequest(req, res, data);
    } catch {
      finish(500, 'Request failed.');
    }
  });
  listener.requestTimeout = 30000;
  listener.headersTimeout = 12000;
  await new Promise((resolve, reject) => {
    listener.once('error', reject);
    listener.listen(port, '127.0.0.1', () => {
      listener.off('error', reject);
      resolve();
    });
  });
  const url = 'http://127.0.0.1:' + listener.address().port + '/mcp';
  return {
    url,
    close: () =>
      new Promise((resolve) => {
        listener.close(resolve);
        listener.closeAllConnections();
      }),
  };
}
export async function serve(factory, port, editor = null) {
  const endpoint = await localHttp(factory, port, editor);
  if (editor)
    console.error(
      'Open ' + endpoint.url.replace('/mcp', '/') + ' in your browser. The part stays in this process.',
    );
  console.error('MCP listening at ' + endpoint.url);
  const stop = async () => {
    await endpoint.close();
    process.exitCode = 0;
  };
  process.once('SIGINT', stop);
  process.once('SIGTERM', stop);
  return endpoint;
}
