import { design, rounded } from './part.mjs';
const r = rounded;
export function drawing(raw, { compact = false } = {}) {
  const { part: p, cuts, metrics: m } = design(raw);
  const scale = 420 / Math.max(m.width, m.height * 1.28);
  const w = (m.width * scale) / 2,
    h = (m.height * scale) / 2;
  const path = (c) =>
    `M${-c.r + c.x},${c.y}a${c.r},${c.r} 0 1 0 ${2 * c.r},0a${c.r},${c.r} 0 1 0 ${-2 * c.r},0Z`;
  const rad = (p.corner || 0) * scale;
  const outline =
    p.kind !== 'plate'
      ? path({ x: 0, y: 0, r: w })
      : rad
        ? `M${-w + rad} ${-h}H${w - rad}a${rad} ${rad} 0 0 1 ${rad} ${rad}V${h - rad}a${rad} ${rad} 0 0 1 ${-rad} ${rad}H${-w + rad}a${rad} ${rad} 0 0 1 ${-rad} ${-rad}V${-h + rad}a${rad} ${rad} 0 0 1 ${rad} ${-rad}Z`
        : `M${-w} ${-h}H${w}V${h}H${-w}Z`;
  const holes = cuts
    .map((c) => path({ x: c.x * scale, y: -c.y * scale, r: (c.d * scale) / 2 }))
    .join('');
  const line = (x, y, x2, y2) => `<path d="M${x} ${y}L${x2} ${y2}"/>`;
  const cross = (x, y, len) => line(x - len, y, x + len, y) + line(x, y - len, x, y + len);
  const dim = (len, y, title) => `<g fill="none" stroke="#bb4a20" stroke-width="1">
 ${line(-len, y - 27, -len, y + 7)}${line(len, y - 27, len, y + 7)}${line(-len, y, len, y)}
 <path d="M${-len} ${y}l7 -2v4Z M${len} ${y}l-7 -2v4Z" fill="#bb4a20"/></g><text text-anchor="middle" x="0" y="${y + 19}" fill="#9d3713">${title}</text>`;
  const bore = (p.bore * scale) / 2;
  const callout = bore
    ? `<g stroke="#bb4a20" fill="none"><path d="M${bore * 0.707} ${-bore * 0.707}L${w * 0.69} ${-h - 28}h55"/></g><text x="${w * 0.69 + 26}" y="${-h - 34}" fill="#9d3713" text-anchor="middle">Ø${p.bore}</text>`
    : '';
  const ix = compact ? 0 : 4;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="-291 -223 582 446" font-family="ui-monospace,monospace" font-size="${compact ? 17 : 13}" role="img" aria-label="${r(m.width)} × ${r(m.height)} × ${m.thickness} mm">
 <path d="${outline}${holes}" fill="#bccedc" fill-rule="evenodd" stroke="#18384d" stroke-width="1.6"/>
 <g stroke="#48647d" opacity=".8" stroke-width=".75" stroke-dasharray="17 5 3 5">${line(-w - 12, 0, w + 12, 0)}${line(0, -h - 10, 0, h + 10)}
 ${p.pitchDiameter ? `<circle cx="0" cy="0" r="${(p.pitchDiameter * scale) / 2}" fill="none"/>` : ''}</g>
 <g stroke="#324960" stroke-width=".9">${cuts
   .filter((c) => c.name === 'mount')
   .map((c) => cross(c.x * scale, -c.y * scale, (c.d * scale) / 2 + ix))
   .join('')}</g>
 ${dim(w, h + 24, p.kind === 'plate' ? m.width : 'Ø' + m.width)}
 ${p.kind === 'plate' ? `<g transform="rotate(-90)">${dim(h, w + 24, m.height)}</g>` : ''}
 ${callout}
 </svg>`;
}
