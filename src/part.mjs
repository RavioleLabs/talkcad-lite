// One closed planar profile, extruded along +Z. All lengths are in millimetres.
const tau = 2 * Math.PI;
const common = { thickness: [0.1, 500], bore: [0, 999.9] };
export const fields = {
  plate: {
    width: [1, 1000],
    height: [1, 1000],
    ...common,
    corner: [0, 500],
    holes: [0, 4],
    holeDiameter: [0.1, 999],
    inset: [0, 500],
  },
  flange: {
    diameter: [1, 1000],
    ...common,
    pitchDiameter: [0.1, 999],
    holes: [3, 24],
    holeDiameter: [0.1, 499],
  },
  spacer: { diameter: [1, 1000], ...common },
};
export const examples = {
  plate: {
    kind: 'plate',
    width: 120,
    height: 76,
    thickness: 8,
    corner: 9,
    bore: 32,
    holes: 4,
    holeDiameter: 6.5,
    inset: 12,
  },
  flange: {
    kind: 'flange',
    diameter: 96,
    thickness: 10,
    bore: 40,
    pitchDiameter: 74,
    holes: 6,
    holeDiameter: 8,
  },
  spacer: { kind: 'spacer', diameter: 32, thickness: 18, bore: 14 },
};
for (const v of Object.values(examples)) Object.freeze(v);
Object.freeze(examples);
export const kinds = Object.keys(fields);
export const rounded = (n) => Math.round(n * 1e8) / 1e8;
const ensure = (condition, message) => {
  if (!condition) throw new RangeError(message);
};
export function normalize(raw) {
  ensure(
    raw &&
      typeof raw === 'object' &&
      !Array.isArray(raw) &&
      Object.hasOwn(examples, raw.kind) &&
      typeof raw.kind === 'string',
    'Choose plate, flange or spacer.',
  );
  const kind = raw.kind;
  const limits = fields[kind];
  for (const key of Object.keys(raw))
    ensure(
      key === 'kind' || Object.hasOwn(limits, key),
      'Unexpected parameter ' + key.slice(0, 40) + '.',
    );
  const part = { ...examples[kind], ...raw };
  for (const [key, [min, max]] of Object.entries(limits)) {
    const value = part[key];
    ensure(
      Number.isFinite(value) && value >= min && value <= max,
      key + ' must be between ' + min + ' and ' + max + '.',
    );
    ensure(
      Math.abs(value * 1000 - Math.round(value * 1000)) < 1e-6,
      key + ' supports up to three decimals.',
    );
    if (key === 'holes') ensure(Number.isInteger(value), 'Use a whole number of holes.');
  }
  ensure(part.bore === 0 || part.bore >= 0.1, 'The bore must be zero or at least 0.1 mm.');
  if (kind === 'plate') {
    ensure([0, 2, 4].includes(part.holes), 'Choose 0, 2 or 4 mounting holes.');
    ensure(
      part.corner === 0 || part.corner >= 0.05,
      'Set the corner radius to zero or at least 0.05 mm.',
    );
    ensure(2 * part.corner <= Math.min(part.width, part.height) - 0.05, 'Reduce the corner radius.');
  }
  return part;
}
function positions(p) {
  const cuts = [];
  if (p.bore) cuts.push({ name: 'bore', x: 0, y: 0, d: p.bore });
  if (p.kind === 'plate' && p.holes) {
    const u = p.width / 2 - p.inset,
      v = p.height / 2 - p.inset;
    ensure(u > 0 && (p.holes === 2 || v > 0), 'Inset must leave space between opposite holes.');
    for (const x of [-u, u])
      for (const y of p.holes === 4 ? [-v, v] : [0])
        cuts.push({ name: 'mount', x: rounded(x), y: rounded(y), d: p.holeDiameter });
  } else if (p.kind === 'flange') {
    for (let i = 0; i < p.holes; i++) {
      const angle = (i * tau) / p.holes;
      cuts.push({
        name: 'mount',
        x: rounded((Math.cos(angle) * p.pitchDiameter) / 2),
        y: rounded((Math.sin(angle) * p.pitchDiameter) / 2),
        d: p.holeDiameter,
      });
    }
  }
  return cuts;
}
function distanceToEdge(p, { x, y }) {
  if (p.kind !== 'plate') return p.diameter / 2 - Math.hypot(x, y);
  // Signed distance to the exact rounded rectangular boundary.
  const u = Math.abs(x) - p.width / 2 + p.corner,
    v = Math.abs(y) - p.height / 2 + p.corner;
  return p.corner - Math.min(Math.max(u, v), 0) - Math.hypot(Math.max(u, 0), Math.max(v, 0));
}
export function design(raw) {
  const p = normalize(raw);
  const cuts = positions(p);
  const w = p.kind === 'plate' ? p.width : p.diameter,
    h = p.kind === 'plate' ? p.height : p.diameter;
  let minGap = Infinity;
  let area = p.kind === 'plate' ? w * h - (4 - Math.PI) * p.corner ** 2 : (Math.PI * w * w) / 4;
  let perimeter = p.kind === 'plate' ? 2 * (w + h) + (tau - 8) * p.corner : Math.PI * w;
  for (let i = 0; i < cuts.length; i++) {
    const a = cuts[i],
      gap = distanceToEdge(p, a) - a.d / 2;
    ensure(
      gap >= 0.05 - 1e-8,
      'Hole ' + (i + 1) + ' crosses or touches the outside profile. Leave at least 0.05 mm.',
    );
    minGap = Math.min(minGap, gap);
    for (const [k, b] of cuts.slice(0, i).entries()) {
      const between = Math.hypot(a.x - b.x, a.y - b.y) - (a.d + b.d) / 2;
      ensure(
        between >= 0.05 - 1e-8,
        'Holes ' + (k + 1) + ' and ' + (i + 1) + ' overlap or touch. Leave at least 0.05 mm.',
      );
      minGap = Math.min(minGap, between);
    }
    area -= Math.PI * (a.d / 2) ** 2;
    perimeter += Math.PI * a.d;
  }
  const metrics = {
    width: w,
    height: h,
    thickness: p.thickness,
    holes: cuts.length,
    areaMm2: rounded(area),
    volumeMm3: rounded(area * p.thickness),
    surfaceMm2: rounded(2 * area + p.thickness * perimeter),
    minGapMm: cuts.length ? rounded(minGap) : null,
  };
  return { part: p, cuts, metrics };
}
export function previewLink(raw, base = 'https://raviolelabs.github.io/talkcad-lite/') {
  return base + '#part=' + encodeURIComponent(JSON.stringify(design(raw).part));
}
export function fromLink(hash) {
  const body = new URLSearchParams(hash.replace(/^#/, '')).get('part');
  if (!body) return null;
  ensure(body.length <= 1024, 'Part link is too long.');
  return design(JSON.parse(body)).part;
}
// The interchange document is a single parametric sketch. Expressions remain symbolic.
export function documentFor(raw) {
  const { part: p, cuts } = design(raw);
  const plate = p.kind === 'plate';
  const params = { T: p.thickness, B: p.bore };
  if (plate) Object.assign(params, { W: p.width, H: p.height, R: p.corner });
  else params.D = p.diameter;
  const shapes = [
    plate ? { type: 'rect', w: 'W', h: 'H', corner_radius: 'R' } : { type: 'circle', d: 'D' },
  ];
  if (p.bore) shapes.push({ type: 'circle', d: 'B', subtract: true });
  if (p.holes) {
    params.M = p.holeDiameter;
    if (plate) params.I = p.inset;
    else params.P = p.pitchDiameter;
    for (const [i, c] of cuts.filter((c) => c.name === 'mount').entries()) {
      const center = plate
        ? [c.x < 0 ? 'I-W/2' : 'W/2-I', c.y === 0 ? 0 : c.y < 0 ? 'I-H/2' : 'H/2-I']
        : [Math.cos((tau * i) / p.holes), Math.sin((tau * i) / p.holes)].map((x) =>
            Math.abs(x) < 1e-9 ? 0 : rounded(x / 2) + '*P',
          );
      shapes.push({ type: 'circle', d: 'M', center, subtract: true });
    }
  }
  return {
    params,
    features: [{ id: 'base', type: 'extrude', sketch: { on: 'XY', shapes }, distance: 'T' }],
  };
}
