import { ShapeUtils, Vector2 } from 'three';
import { loops } from './profile.mjs';
import { design } from './part.mjs';

export function mesh(raw) {
  const { part: p } = design(raw);
  const rings = loops(p);
  const curves = rings.map((r) => r.map(([x, y]) => new Vector2(x, y)));
  const coords = rings.flat();
  const count = coords.length;
  const vertices = [
    ...coords.map(([x, y]) => [x, y, 0]),
    ...coords.map(([x, y]) => [x, y, p.thickness]),
  ];
  const triangles = [];
  for (const [a, b, c] of ShapeUtils.triangulateShape(curves[0], curves.slice(1))) {
    triangles.push([c, b, a], [a + count, b + count, c + count]);
  }
  let k = 0;
  for (const ring of rings) {
    for (let i = 0; i < ring.length; i++) {
      const a = k + i,
        b = k + ((i + 1) % ring.length);
      triangles.push([a, b, b + count], [a, b + count, a + count]);
    }
    k += ring.length;
  }
  return { vertices, triangles };
}
export function binarySTL(raw) {
  const data = mesh(raw);
  const out = new Uint8Array(84 + 50 * data.triangles.length),
    view = new DataView(out.buffer);
  out.set(new TextEncoder().encode('TalkCAD Lite | mm | +Z extrusion'));
  view.setUint32(80, data.triangles.length, true);
  let i = 84;
  for (const tri of data.triangles) {
    const [a, b, c] = tri.map((k) => data.vertices[k].map(Math.fround));
    const [x, y, z] = b.map((v, k) => v - a[k]),
      [u, v, w] = c.map((v, k) => v - a[k]);
    const n = [y * w - z * v, z * u - x * w, x * v - y * u],
      d = Math.hypot(...n);
    if (!d) throw Error('Degenerate STL facet. Adjust the part dimensions.');
    for (const number of [...n.map((f) => f / d), ...a, ...b, ...c]) {
      view.setFloat32(i, number, true);
      i += 4;
    }
    i += 2;
  }
  return out;
}
