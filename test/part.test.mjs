import test from 'node:test';
import assert from 'node:assert/strict';
import { design, examples, documentFor, previewLink, fromLink } from '../src/part.mjs';
import { svg, dxf, loops } from '../src/profile.mjs';
import { binarySTL, mesh } from '../src/mesh.mjs';
import { readFileSync as read } from 'node:fs';

test('the three examples round-trip through share links and dimensioned sketches', () => {
  for (const [kind, p] of Object.entries(examples)) {
    assert.deepEqual(design({ kind }).part, p);
    assert.deepEqual(JSON.parse(read('examples/' + kind + '.json')), p);
    assert.deepEqual(fromLink(new URL(previewLink(p)).hash), p);
    const doc = documentFor(p);
    assert.equal(doc.params.T, p.thickness);
    assert.equal(doc.features[0].sketch.shapes.length, design(p).cuts.length + 1);
    assert.equal(doc.features[0].sketch.on, 'XY');
    assert.equal(doc.features[0].distance, 'T');
    assert.match(svg(p), /width="[\d.]+mm"/);
    assert.match(dxf(p), /\$INSUNITS\r\n70\r\n4/);
  }
});
test('areas, volumes and drilling patterns use exact circles and corners', () => {
  const box = design({
    kind: 'plate',
    width: 100,
    height: 64,
    thickness: 5,
    corner: 0,
    bore: 0,
    holes: 0,
  });
  assert.equal(box.metrics.volumeMm3, 32000);
  assert.equal(box.metrics.surfaceMm2, 14440);
  assert.equal(box.metrics.minGapMm, null);
  const plate = design(examples.plate);
  const area = 120 * 76 - (4 - Math.PI) * 81 - Math.PI * (16 ** 2 + 4 * (6.5 / 2) ** 2);
  assert.ok(Math.abs(plate.metrics.volumeMm3 - area * 8) < 1e-7);
  assert.deepEqual(
    plate.cuts.slice(1).map((c) => [c.x, c.y]),
    [
      [-48, -26],
      [-48, 26],
      [48, -26],
      [48, 26],
    ],
  );
  const f = design(examples.flange);
  for (const c of f.cuts.slice(1)) assert.ok(Math.abs(Math.hypot(c.x, c.y) - 37) < 1e-7);
  const tube = design({ kind: 'spacer', bore: 16, diameter: 24 });
  assert.equal(tube.metrics.minGapMm, 4);
  assert.equal(tube.cuts.length, 1);
  assert.equal(loops({ kind: 'plate', corner: 0, bore: 0, holes: 0 })[0].length, 4);
});
test('rejects invalid numbers, unsupported fields, overlaps, tangent cuts and rounded corner collisions', () => {
  for (const input of [
    null,
    {},
    [],
    { kind: '__proto__' },
    { kind: 'plate', color: 'red' },
    { kind: 'plate', thickness: NaN },
    { kind: 'spacer', bore: 32 },
    { kind: 'flange', holes: 3.3 },
    { kind: 'plate', holes: 1 },
    { kind: 'plate', inset: 38 },
    { kind: 'plate', width: 10, corner: 6 },
    { kind: 'plate', bore: 76 },
    { kind: 'plate', corner: 35, inset: 6 },
    { kind: 'flange', holes: 24, holeDiameter: 12 },
    { kind: 'flange', pitchDiameter: 44 },
    { kind: 'plate', inset: 3.25 },
    { kind: 'plate', width: '64' },
    { kind: 'plate', height: 70.2011 },
    { kind: 'plate', corner: -1 },
    JSON.parse('{"kind":"plate","__proto__":{"bore":1}}'),
  ])
    assert.throws(() => design(input), RangeError);
  assert.throws(() => fromLink('#part=' + encodeURIComponent('{"kind":"x"}')));
});
function checkMesh(raw) {
  const { vertices, triangles } = mesh(raw);
  const { metrics, part } = design(raw);
  const edges = new Map();
  let volume = 0;
  for (const [a, b, c] of triangles) {
    for (const [u, v] of [
      [a, b],
      [b, c],
      [c, a],
    ]) {
      const key = u < v ? u + ':' + v : v + ':' + u;
      const record = edges.get(key) ?? { count: 0, sum: 0 };
      record.count++;
      record.sum += u < v ? 1 : -1;
      edges.set(key, record);
    }
    const [x, y, z] = vertices[a],
      [i, j, k] = vertices[b],
      [p, q, r] = vertices[c];
    volume += (x * (j * r - k * q) + y * (k * p - i * r) + z * (i * q - j * p)) / 6;
  }
  const bad = [...edges].filter(([, e]) => e.count !== 2 || e.sum !== 0);
  assert.equal(bad.length, 0, JSON.stringify({ part, bad: bad.slice(0, 5) }));
  assert.equal(vertices.length - edges.size + triangles.length, 2 - 2 * metrics.holes);
  assert.ok(volume > 0);
  const error = Math.abs(volume - metrics.volumeMm3) / metrics.volumeMm3;
  assert.ok(error < 0.008, 'Volume error ' + error + ' for ' + JSON.stringify(part));
  const bytes = binarySTL(part);
  const view = new DataView(bytes.buffer);
  assert.equal(view.getUint32(80, true), triangles.length);
  assert.equal(bytes.length, 84 + triangles.length * 50);
  for (let i = 84; i < bytes.length; i += 50) {
    const n = Math.hypot(...[0, 4, 8].map((x) => view.getFloat32(i + x, true)));
    assert.ok(Math.abs(n - 1) < 1e-5);
  }
}
test('triangulated solids are closed, oriented and close to analytical volume', () => {
  for (const p of Object.values(examples)) checkMesh(p);
  for (const holes of [0, 2, 4])
    for (const corner of [0, 5.35, 25])
      for (const bore of [0, 24]) checkMesh({ kind: 'plate', holes, corner, bore });
  for (let holes = 3; holes <= 24; holes++) checkMesh({ kind: 'flange', holes, holeDiameter: 4 });
  checkMesh({ kind: 'spacer', bore: 0 });
  checkMesh({ kind: 'spacer', diameter: 23.353, bore: 23.243 });
  checkMesh({ kind: 'plate', corner: 0, holes: 0, bore: 0, width: 1, height: 1, thickness: 0.1 });
});
