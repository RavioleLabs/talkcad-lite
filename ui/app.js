import { App } from '@modelcontextprotocol/ext-apps';
import { design, examples, fields, previewLink } from '../src/part.mjs';
import { drawing } from '../src/drawing.mjs';
const app = new App({ name: 'TalkCAD Lite', version: '1.0.0' });
const $ = (id) => document.getElementById(id);
let part;
const names = {
  pitchDiameter: 'Pitch Ø',
  holeDiameter: 'Drill Ø',
  inset: 'Edge inset',
  corner: 'Corner R',
  bore: 'Bore Ø',
};
for (const k of Object.keys(examples)) $('shape').add(new Option(k, k));
function show(candidate) {
  try {
    const { metrics: m, part: p } = design(candidate);
    part = p;
    $('sheet').innerHTML = drawing(p, { compact: true });
    $('status').textContent =
      (m.volumeMm3 / 1000).toFixed(2) + ' cm³ · ' + m.holes + ' cuts · local preview';
    $('open').disabled = false;
  } catch (e) {
    $('status').textContent = e.message;
    $('open').disabled = true;
  }
}
function setPart(candidate) {
  const { part: p } = design(candidate);
  $('shape').value = p.kind;
  $('fields').replaceChildren();
  for (const key of Object.keys(fields[p.kind])) {
    const label = document.createElement('label');
    label.textContent = names[key] || key[0].toUpperCase() + key.slice(1);
    const input = document.createElement('input');
    input.type = 'number';
    input.name = key;
    input.value = p[key];
    input.step = key === 'holes' ? 1 : 0.1;
    label.append(input);
    $('fields').append(label);
  }
  show(p);
}
$('fields').oninput = () =>
  show({
    kind: $('shape').value,
    ...Object.fromEntries([...document.querySelectorAll('input')].map((e) => [e.name, e.valueAsNumber])),
  });
$('shape').onchange = () => setPart(examples[$('shape').value]);
$('open').onclick = async () => {
  const url = previewLink(part);
  try {
    const r = await app.openLink({ url });
    if (r.isError) throw Error();
  } catch {
    $('status').textContent = url;
  }
};
app.ontoolresult = (r) => {
  if (r.structuredContent?.part) setPart(r.structuredContent.part);
};
app.connect().catch(() => {
  $('status').textContent = 'Open this panel in an MCP Apps host.';
});
