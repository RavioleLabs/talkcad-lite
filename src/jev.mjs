// Optional server-side integration. No browser storage, user-supplied endpoints or model-generated numbers.
import { design, fields, examples } from './part.mjs';
import { createInterface } from 'node:readline';
import { Writable } from 'node:stream';

const url = 'https://api.typesafe.ai/v1/systemone';
const attributes = {
  width: 'width of a rectangular plate (first of W x H)',
  height: 'height of a rectangular plate (second of W x H)',
  thickness: 'part thickness along the extrusion axis (third of W x H x T)',
  corner: 'corner radius of the plate',
  diameter: 'outside diameter of the flange, spacer or washer, not a hole',
  bore: 'diameter of the single central bore, not a mounting hole',
  holes: 'count of mounting holes, excluding any central bore',
  holeDiameter: 'diameter of each mounting hole, not its count or the central bore',
  pitchDiameter: 'diameter of the circle through mounting hole centres',
  inset: 'distance between a plate edge and the mounting hole centre',
};
export class JevError extends Error {
  constructor(code) {
    super(code);
    this.code = code;
  }
}
const fail = (code) => {
  throw new JevError(code);
};
const choice = (instructions, criteria) => ({ type: 'choice', instructions, criteria });
export async function readPersonalKey() {
  const given = process.env.TALKCAD_LITE_JEV_KEY;
  delete process.env.TALKCAD_LITE_JEV_KEY;
  if (given?.trim()) return given.trim();
  if (!process.stdin.isTTY)
    throw Error(
      'Use an interactive terminal or TALKCAD_LITE_JEV_KEY. / Lance cette commande dans le Terminal et saisis ta propre clé.',
    );
  const silent = new Writable({
    write(_chunk, _encoding, done) {
      done();
    },
  });
  const rl = createInterface({ input: process.stdin, output: silent, terminal: true, historySize: 0 });
  process.stderr.write('Clé API Jev personnelle (saisie masquée) / Personal Jev key (hidden): ');
  try {
    return await new Promise((resolve, reject) => {
      const cancel = () => reject(Error('Saisie annulée. / Cancelled.'));
      rl.once('SIGINT', cancel);
      rl.once('close', cancel);
      rl.question('', (answer) => resolve(answer.trim()));
    });
  } finally {
    rl.close();
    process.stderr.write('\n');
  }
}
function prepare(input, current) {
  if (
    typeof input !== 'string' ||
    input.length > 440 ||
    !input.trim() ||
    /[\u0000-\u0008\u000b-\u001f\u007f]/u.test(input)
  )
    fail('input');
  const text = input.trim().normalize('NFC');
  if (
    /(?:\d|\b)\s*(?:cm|m|dm|um|µm|in|inch(?:es)?|ft|pouces?|m[eè]tres?|centim[eè]tres?|feet|degrees?|degr[eé]s?)\b|["′″°%/±]|(?:[-−+]\s*\d)|\d\s*[eE][+-]?\d|\d[.,]\d{4,}|(?:^|[^\d])[.,]\d|\d+(?:[.,]\d+){2}/iu.test(
      text,
    )
  )
    fail('units');
  // An option is the literal number in the phrase. Jev only assigns it a role.
  const numbers = [
    ...new Set((text.match(/\d+(?:[.,]\d+)?/g) || []).map((x) => Number(x.replace(',', '.')))),
  ];
  if (!numbers.length || numbers.length > 10 || numbers.some((n) => !Number.isFinite(n) || n > 1000))
    fail('input');
  const candidates = Object.fromEntries(numbers.map((n, i) => ['n' + i, n]));
  const options = Object.fromEntries(
    Object.entries(candidates).map(([k, n]) => [k, 'The value ' + n + ' explicitly stated for this field.']),
  );
  const questions = {
    shape: choice(
      'Which one part does the user want? A circular plate with a ring of bolt holes is a flange.',
      {
        plate: 'A rectangular plate with 0, 2 or 4 mounting holes.',
        flange: 'A circular flange with 3 to 24 mounting holes around its centre.',
        spacer: 'A round spacer or washer with an optional central hole and no mounting holes.',
        current: 'Only updates dimensions of the current part, without changing its type.',
        none: 'Unsupported feature, multiple parts, ambiguous shape or unrelated text.',
      },
    ),
  };
  for (const [name, meaning] of Object.entries(attributes)) {
    questions[name] = choice(
      'Which number is explicitly the ' +
        meaning +
        '? A field without an explicit value must be none. Never estimate or convert.',
      { ...options, none: 'Not supplied, ambiguous, or inapplicable to the requested shape.' },
    );
  }
  return {
    candidates,
    request: { model: 'jev-latest', state: { request: text, current_shape: current.kind }, questions },
  };
}
function resolveSuggestion(raw, prepared, current) {
  const { candidates, request } = prepared;
  const get = (key) => {
    const a = raw?.answers?.[key];
    if (
      a?.type !== 'choice' ||
      typeof a.choice !== 'string' ||
      !Object.hasOwn(request.questions[key].criteria, a.choice) ||
      !Number.isFinite(a.confidence) ||
      a.confidence > 1 ||
      a.confidence < 0
    )
      fail('response');
    if (a.confidence < 0.6) fail('uncertain');
    return a.choice;
  };
  const shape = get('shape');
  if (shape === 'none') fail('uncertain');
  const kind = shape === 'current' ? current.kind : shape;
  const part = { ...(kind === current.kind ? current : examples[kind]) },
    used = new Set(),
    specified = [];
  for (const k of Object.keys(attributes)) {
    const selected = get(k);
    if (selected === 'none') continue;
    if (!Object.hasOwn(fields[kind], k)) fail('uncertain');
    part[k] = candidates[selected];
    specified.push(k);
    used.add(selected);
  }
  if (!specified.length || used.size !== Object.keys(candidates).length) fail('uncertain');
  let result;
  try {
    result = design(part).part;
  } catch {
    fail('geometry');
  }
  return { part: result, specified };
}
export function personalJev(key, send = globalThis.fetch) {
  if (typeof key !== 'string' || !/^[\x21-\x7E]{8,512}$/.test(key))
    throw Error('Clé Jev manquante ou invalide. / A personal Jev key is required.');
  let busy = false;
  return async (text, current) => {
    if (busy) fail('busy');
    const prepared = prepare(text, current);
    busy = true;
    try {
      const response = await send(url, {
        method: 'POST',
        redirect: 'error',
        headers: { Authorization: 'Bearer ' + key, 'Content-Type': 'application/json' },
        body: JSON.stringify(prepared.request),
        signal: AbortSignal.timeout(20000),
      });
      if (!response.ok)
        fail([401, 403].includes(response.status) ? 'auth' : response.status === 429 ? 'limit' : 'offline');
      return resolveSuggestion(await response.json(), prepared, current);
    } catch (error) {
      if (error instanceof JevError) throw error;
      fail('offline');
    } finally {
      busy = false;
    }
  };
}
