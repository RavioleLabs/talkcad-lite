import { design, rounded, documentFor } from './part.mjs';
const tau = 2 * Math.PI;
export function boundary(part) {
  const { part: p, cuts, metrics: m } = design(part);
  const w = m.width / 2,
    h = m.height / 2;
  const outer = [];
  if (p.kind !== 'plate') outer.push({ type: 'circle', x: 0, y: 0, r: w });
  else {
    const r = p.corner;
    const edge = (x, y, x2, y2) => outer.push({ type: 'line', x, y, x2, y2 });
    const arc = (x, y, start) => {
      if (r) outer.push({ type: 'arc', x, y, r, start, end: start + 90 });
    };
    edge(-w + r, -h, w - r, -h);
    arc(w - r, -h + r, 270);
    edge(w, -h + r, w, h - r);
    arc(w - r, h - r, 0);
    edge(w - r, h, -w + r, h);
    arc(-w + r, h - r, 90);
    edge(-w, h - r, -w, -h + r);
    arc(-w + r, -h + r, 180);
  }
  const holes = cuts.map((c) => ({ type: 'circle', x: c.x, y: c.y, r: c.d / 2 }));
  return { outer, holes, metrics: m, part: p };
}
export function loops(part) {
  const { outer, holes } = boundary(part);
  function contour(edges) {
    const pts = [];
    for (const e of edges) {
      if (e.type === 'line') {
        pts.push([rounded(e.x), rounded(e.y)]);
        continue;
      }
      // Round up to a multiple of four so the four cardinal points are sampled exactly.
      const radius = outer[0].type === 'circle' && e.x === 0 && e.y === 0 ? outer[0].r : e.r;
      const count =
        4 * Math.ceil(Math.max(64, Math.PI / Math.acos(1 - Math.min(0.009 / radius, 0.05))) / 4);
      const start = ((e.start || 0) * tau) / 360;
      // An arc shares its start with the previous line endpoint and ends at the next line start.
      for (let i = 0; i < (e.type === 'circle' ? count : count / 4); i++) {
        const a = start + (tau * i) / count;
        pts.push([rounded(e.x + e.r * Math.cos(a)), rounded(e.y + e.r * Math.sin(a))]);
      }
    }
    return pts;
  }
  return [contour(outer), ...holes.map((e) => contour([e]).reverse())];
}

export function svg(raw) {
  const {
    part: p,
    cuts,
    metrics: { width: w, height: h },
  } = design(raw);
  const shape =
    p.kind === 'plate'
      ? `<rect x="${-w / 2}" y="${-h / 2}" width="${w}" height="${h}" rx="${p.corner}"/>`
      : `<circle cx="0" cy="0" r="${w / 2}"/>`;
  // Geometry is centered, +Y up, with true-size millimetre units and no construction marks.
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${w}mm" height="${h}mm" viewBox="${-w / 2} ${-h / 2} ${w} ${h}">
<title>${p.kind} · ${w} × ${h} × ${p.thickness} mm</title>
<g fill="none" stroke="#101c29" stroke-width="0.05" transform="scale(1 -1)">
${shape}
${cuts.map((c) => `<circle cx="${c.x}" cy="${c.y}" r="${c.d / 2}"/>`).join('\n')}
</g>
</svg>\n`;
}
export function dxf(raw) {
  const { outer, holes } = boundary(raw);
  const s = [];
  const pair = (code, val) => s.push(String(code), String(typeof val === 'number' ? rounded(val) : val));
  const section = (name) => {
    pair(0, 'SECTION');
    pair(2, name);
  };
  section('HEADER');
  pair(9, '$ACADVER');
  pair(1, 'AC1015');
  pair(9, '$INSUNITS');
  pair(70, 4);
  pair(9, '$MEASUREMENT');
  pair(70, 1);
  pair(0, 'ENDSEC');
  section('ENTITIES');
  let handle = 256;
  for (const e of [...outer, ...holes]) {
    pair(0, e.type.toUpperCase());
    pair(5, (handle++).toString(16).toUpperCase());
    pair(100, 'AcDbEntity');
    pair(8, '0');
    pair(100, e.type === 'line' ? 'AcDbLine' : 'AcDbCircle');
    pair(10, e.x);
    pair(20, e.y);
    pair(30, 0);
    if (e.type === 'line') {
      pair(11, e.x2);
      pair(21, e.y2);
      pair(31, 0);
    } else {
      pair(40, e.r);
      if (e.type === 'arc') {
        pair(100, 'AcDbArc');
        pair(50, e.start);
        pair(51, e.end);
      }
    }
  }
  pair(0, 'ENDSEC');
  pair(0, 'EOF');
  return s.join('\r\n') + '\r\n';
}
export function textFile(part, format) {
  switch (format) {
    case 'json':
      return JSON.stringify(design(part).part, null, 2) + '\n';
    case 'talkcad':
      return JSON.stringify(documentFor(part), null, 2) + '\n';
    case 'dxf':
      return dxf(part);
    case 'svg':
      return svg(part);
    default:
      throw Error('Use json, dxf, svg or talkcad.');
  }
}
