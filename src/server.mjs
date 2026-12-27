import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import {
  registerAppResource,
  registerAppTool,
  RESOURCE_MIME_TYPE,
} from '@modelcontextprotocol/ext-apps/server';
import { readFileSync } from 'node:fs';
import { z } from 'zod';
import { design, examples, fields, previewLink, documentFor } from './part.mjs';
import { textFile } from './profile.mjs';
const uri = 'ui://talkcad-lite/drawing-v1.html';
const panel = readFileSync(new URL('./panel.html', import.meta.url), 'utf8');
const numeric = [
  'width',
  'height',
  'thickness',
  'corner',
  'bore',
  'holes',
  'inset',
  'holeDiameter',
  'diameter',
  'pitchDiameter',
];
const part = z
  .object({
    kind: z.enum(['plate', 'flange', 'spacer']),
    ...Object.fromEntries(
      numeric.map((k) => [k, (k === 'holes' ? z.number().int() : z.number()).optional()]),
    ),
  })
  .strict()
  .describe(
    'Part in mm. Omitted values use the template defaults. Ask talkcad_templates for valid fields per kind.',
  );
function inspect(p) {
  const d = design(p);
  return {
    ...d,
    preview: previewLink(d.part),
    units: 'mm',
    note: 'Geometric preview only. No material, strength, tolerance or process checks.',
  };
}
export function makeServer(session = null) {
  const server = new McpServer(
    { name: 'talkcad-lite', version: '1.1.1' },
    {
      instructions:
        'Only simple planar parts. First use talkcad_templates, specify millimetres and confirm which optional holes to keep. Exports are returned as text. Use the local editor for STL.',
    },
  );
  const add = (name, title, description, inputSchema, fn, view = false, write = false) => {
    const config = {
      title,
      description,
      inputSchema,
      annotations: {
        readOnlyHint: !write,
        idempotentHint: !write,
        destructiveHint: false,
        openWorldHint: false,
      },
    };
    const run = async (args) => {
      try {
        const out = fn(args);
        return { content: [{ type: 'text', text: JSON.stringify(out) }], structuredContent: out };
      } catch (error) {
        return { isError: true, content: [{ type: 'text', text: error.message }] };
      }
    };
    if (view) registerAppTool(server, name, { ...config, _meta: { ui: { resourceUri: uri } } }, run);
    else server.registerTool(name, config, run);
  };
  add(
    'talkcad_templates',
    'List templates',
    'Get exact fields, defaults, ranges and example inputs in mm.',
    z.object({}).strict(),
    () => ({
      examples,
      fields,
      units: 'mm',
      guidance:
        'Plate holes = 0, 2 or 4. Flange holes = 3 to 24 on a pitch circle. Bore = 0 for no center opening. Plate inset is measured to hole centers. Up to three decimal places.',
    }),
  );
  add(
    'talkcad_design',
    'Preview a part',
    'Build and measure a plate, flange or spacer in mm. Returns dimensions, bore locations, volume and an editable local drawing.',
    z.object({ part }).strict(),
    (a) => inspect(a.part),
    true,
  );
  add(
    'talkcad_export',
    'Export a drawing',
    'Return exact SVG or DXF outlines, editable Lite JSON or a TalkCAD sketch document. File contents stay in this response.',
    z.object({ part, format: z.enum(['json', 'talkcad', 'svg', 'dxf']) }).strict(),
    (a) => {
      const result = inspect(a.part);
      return {
        filename: a.part.kind + (a.format === 'talkcad' ? '.talkcad.json' : '.' + a.format),
        format: a.format,
        text: textFile(a.part, a.format),
        preview: result.preview,
      };
    },
  );
  if (session) {
    add(
      'talkcad_current',
      'Read the local part',
      'Read the shape and revision currently shared from the local editor. Requires sharing.',
      z.object({}).strict(),
      () => {
        const r = session.remoteRead();
        return { ...inspect(r.part), version: r.version };
      },
      true,
    );
    add(
      'talkcad_apply',
      'Update the shared part',
      'Replace the in-memory part in a sharing-enabled local editor. Pass the complete edited shape and latest version obtained via talkcad_current.',
      z.object({ part, version: z.number().int().positive() }).strict(),
      (a) => {
        const r = session.remoteApply(a.part, a.version);
        return { ...inspect(r.part), version: r.version };
      },
      true,
      true,
    );
  }
  const meta = { ui: { csp: { resourceDomains: [], connectDomains: [] }, prefersBorder: true } };
  registerAppResource(
    server,
    'TalkCAD sketch',
    uri,
    { description: 'Interactive local drawing and controls', _meta: meta },
    async () => ({
      contents: [{ uri, mimeType: RESOURCE_MIME_TYPE, text: panel, _meta: meta }],
    }),
  );
  server.registerResource(
    'examples',
    'talkcad://lite/examples',
    { mimeType: 'application/json' },
    (u) => ({
      contents: [{ uri: u.href, mimeType: 'application/json', text: JSON.stringify(examples) }],
    }),
  );
  server.registerPrompt(
    'mounting_plate',
    {
      description: 'Choose dimensions and show a four-hole plate.',
      argsSchema: { width: z.string().max(12), height: z.string().max(12) },
    },
    ({ width, height }) => ({
      messages: [
        {
          role: 'user',
          content: {
            type: 'text',
            text: `Design a ${width} × ${height} mm mounting plate. Ask about thickness and drill sizes, then use talkcad_design. Show every default value and the opening positions.`,
          },
        },
      ],
    }),
  );
  return server;
}
