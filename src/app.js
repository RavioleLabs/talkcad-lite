import { attachJev, jevLabels } from './jev-ui.js';
import { design, examples, fields, fromLink, previewLink } from './part.mjs';
import { textFile } from './profile.mjs';
import { binarySTL } from './mesh.mjs';
import { PartView } from './view.js';
import { icon, labels, templateIcon } from './strings.js';
const $ = (id) => document.getElementById(id);
const select = (s) => [...document.querySelectorAll(s)];
const escape = (x) =>
  String(x)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;');
const url = new URL(location.href);
const swatches = { blue: '#7b9dbe', slate: '#52647a', silver: '#b7c1cc', amber: '#d58a57' };
const fmt = (n) => Number(n.toFixed(3)).toLocaleString(lang, { maximumFractionDigits: 3 });
const t = (key) => (labels[key] || jevLabels[key])?.[lang === 'fr' ? 1 : 0] || key;
let lang = (url.searchParams.get('lang') || navigator.language).startsWith('fr') ? 'fr' : 'en';
let value = examples.plate,
  visible = value,
  shade = 'blue',
  toastTimer,
  wire = false,
  valid = true;
const historyBack = [],
  historyNext = [];
const view = new PartView($('surface'), $('overlay'));
const key = document.documentElement.dataset.session;
let version = 0,
  sharing = false,
  online = !!key,
  sending = 0,
  serial = Promise.resolve(),
  generation = 0;
const unchanged = (a, b) => JSON.stringify(a) === JSON.stringify(b);
function toast(message) {
  clearTimeout(toastTimer);
  $('toast').hidden = false;
  $('toast').textContent = message;
  toastTimer = setTimeout(() => {
    $('toast').hidden = true;
  }, 2600);
}
function stateUi() {
  document.querySelector('.live').hidden = !sharing || !online;
  $('assistant').title = sharing ? t('editing') + ' ' + version : t('mcpTitle');
  $('assistant').setAttribute('aria-label', $('assistant').title);
  if ($('sharing')) $('sharing').checked = sharing;
}
async function request(msg) {
  const res = await fetch('/api/session', {
    method: msg ? 'POST' : 'GET',
    headers: { 'x-talkcad-editor': key, 'content-type': 'application/json' },
    body: msg ? JSON.stringify(msg) : undefined,
  });
  if (!res.ok && res.status !== 409) throw Error('Local session unavailable');
  return { ...(await res.json()), stale: res.status === 409 };
}
function offline() {
  if (online) toast(t('lost'));
  online = false;
  sharing = false;
  stateUi();
}
function incoming(r) {
  version = r.version;
  sharing = r.sharing;
  stateUi();
  if (!unchanged(value, r.part)) {
    apply(r.part, { local: true });
    if (r.actor === 'mcp') toast(t('remote'));
  }
}
function push(msg) {
  if (!online) return;
  sending++;
  const id = generation;
  serial = serial
    .then(async () => {
      if (id !== generation || !online) return;
      const r = await request({ ...msg, version });
      if (r.stale) {
        generation++;
        incoming(r);
        toast(t('conflict'));
        return;
      }
      version = r.version;
      sharing = r.sharing;
      stateUi();
    })
    .catch(offline)
    .finally(() => {
      sending--;
    });
}
async function poll() {
  if (!online) return;
  if (!sending && valid && !$('fields').contains(document.activeElement)) {
    const old = version;
    try {
      const r = await request();
      if (!sending && old === version && r.version > old) incoming(r);
    } catch {
      offline();
    }
  }
  if (online) setTimeout(poll, 1000);
}
function setMode(plan) {
  view.plan = plan || !!view.flat;
  $('plan').classList.toggle('active', view.plan);
  $('solid').classList.toggle('active', !view.plan);
  $('solid').disabled = !!view.flat;
  document.querySelector('.tools').hidden = view.plan;
  $('paints').hidden = view.plan;
  document.querySelector('.gesture').hidden = view.plan;
  $('plane').textContent = view.plan ? 'XY' : 'XYZ';
  view.draw();
}
function swatch() {
  $('paints').innerHTML = Object.entries(swatches)
    .map(
      ([k, c]) =>
        `<button aria-label="${t('colors')} · ${t(k)}" title="${t(k)}" aria-pressed="${k === shade}" data-color="${k}" style="background:${c}"></button>`,
    )
    .join('');
  view.tint(swatches[shade]);
}
function paintLabels() {
  document.documentElement.lang = lang;
  $('lang').textContent = lang === 'fr' ? 'EN' : 'FR';
  $('lang').title = lang === 'fr' ? 'English' : 'Français';
  for (const el of select('[data-t]')) el.textContent = t(el.dataset.t);
  for (const el of select('[data-tip]')) {
    el.title = t(el.dataset.tip);
    el.setAttribute('aria-label', el.title);
  }
  $('surface').setAttribute('aria-label', t('view'));
  $('templates').innerHTML = Object.keys(examples)
    .map((k) => `<button data-template="${k}">${templateIcon(k)}${t(k)}</button>`)
    .join('');
  swatch();
  stateUi();
}
function fieldsUi(p) {
  const html = [];
  for (const [k, [min, max]] of Object.entries(fields[p.kind])) {
    const id = 'p-' + k;
    const control =
      k === 'holes' && p.kind === 'plate'
        ? `<select id="${id}" data-k="${k}">${[0, 2, 4].map((n) => `<option ${p.holes === n ? 'selected' : ''}>${n}</option>`).join('')}</select>`
        : `<span class="input"><input type="number" step="${k === 'holes' ? 1 : 'any'}" inputmode="decimal" min="${min}" max="${max}" id="${id}" value="${p[k]}" data-k="${k}"><span>${k === 'holes' ? '×' : 'mm'}</span></span>`;
    html.push(
      `<label class="field ${k === 'holes' || k === 'pitchDiameter' ? 'split' : ''}" for="${id}"><span>${t(k)}</span>${control}</label>`,
    );
  }
  $('fields').innerHTML = html.join('');
  mountFields(p);
}
function mountFields(p) {
  for (const k of ['holeDiameter', 'inset'])
    if ($('p-' + k)) $('p-' + k).closest('label').hidden = p.holes === 0;
}
function buttons() {
  $('undo').disabled = !historyBack.length;
  $('redo').disabled = !historyNext.length;
  $('valid').hidden = !valid;
  $('warning').hidden = valid;
  for (const id of ['export', 'share', 'inspect', 'jev']) $(id).disabled = !valid;
}
function draw(p) {
  const { part, metrics: m } = design(p);
  view.set(part);
  visible = part;
  valid = true;
  $('part-name').textContent = t(part.kind);
  $('summary').textContent =
    (part.kind === 'plate' ? m.width + ' × ' + m.height : 'Ø' + m.width) + ' × ' + part.thickness + ' mm';
  $('volume').textContent = fmt(m.volumeMm3 / 1000) + ' cm³';
  $('cuts').textContent = m.holes;
  $('gap').textContent = m.minGapMm == null ? 'N/A' : fmt(m.minGapMm) + ' mm';
  for (const b of select('[data-template]'))
    b.setAttribute('aria-pressed', String(b.dataset.template === part.kind));
  mountFields(part);
  buttons();
}
function apply(p, { record = true, local = false, keepFields = false } = {}) {
  const previous = value;
  if (!keepFields) fieldsUi(p);
  draw(p);
  if (previous.kind !== p.kind) view.reset();
  value = visible;
  if (!unchanged(value, previous)) {
    if (!online && location.hash.startsWith('#part=')) {
      const current = new URL(location.href);
      current.hash = new URL(previewLink(value)).hash;
      history.replaceState(null, '', current);
    }
    if (record) {
      historyBack.push(previous);
      if (historyBack.length > 80) historyBack.shift();
      historyNext.length = 0;
    }
    if (!local) push({ part: value });
  }
  buttons();
}
function edit(commit) {
  const p = { kind: value.kind };
  for (const input of select('[data-k]')) p[input.dataset.k] = input.value === '' ? NaN : Number(input.value);
  try {
    if (commit) apply(design(p).part, { keepFields: true });
    else draw(p);
  } catch (e) {
    valid = false;
    const reason =
      lang === 'fr'
        ? e.message.includes('corner')
          ? 'Réduis le rayon des coins.'
          : e.message.includes('overlap')
            ? 'Des perçages se touchent.'
            : e.message.includes('outside')
              ? 'Un perçage dépasse du profil.'
              : t('error')
        : e.message;
    $('warning').textContent = t('invalid') + ' ' + reason;
    buttons();
  }
}
function undo(redo = false) {
  const source = redo ? historyNext : historyBack,
    dest = redo ? historyBack : historyNext;
  if (!source.length) return;
  dest.push(value);
  apply(source.pop(), { record: false });
}
function exportPart(format) {
  const b = format === 'stl' ? binarySTL(value) : textFile(value, format);
  const url = URL.createObjectURL(
    new Blob([b], {
      type: {
        json: 'application/json',
        talkcad: 'application/json',
        svg: 'image/svg+xml',
        stl: 'model/stl',
        dxf: 'application/dxf',
      }[format],
    }),
  );
  const link = document.createElement('a');
  link.download = 'talkcad-' + value.kind + '.' + (format === 'talkcad' ? 'talkcad.json' : format);
  link.href = url;
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}
async function copy(value, button) {
  try {
    await navigator.clipboard.writeText(value);
    if (button) {
      button.innerHTML = icon('ok');
      setTimeout(() => {
        button.innerHTML = icon('copy');
      }, 1500);
    } else toast(t('copied'));
  } catch {
    const area = document.createElement('textarea');
    area.value = value;
    if (button) button.parentElement.replaceChildren(area);
    else {
      $('modal-title').textContent = t('share');
      $('content').replaceChildren(area);
      $('dialog').showModal();
    }
    area.select();
  }
}
const para = (k) => `<p>${escape(t(k))}</p>`;
const head = (k) => `<h3>${escape(t(k))}</h3>`;
const snippet = (code) =>
  `<div class="snippet"><code>${escape(code)}</code><button class="bare" data-copy title="${t('copies')}" aria-label="${t('copies')}">${icon('copy')}</button></div>`;
function modal(type) {
  $('modal-title').textContent = t(type);
  let html = '';
  if (type === 'exports') {
    for (const [k, name] of Object.entries({
      stl: 'STL',
      dxf: 'DXF',
      svg: 'SVG',
      json: 'JSON · Lite',
      talkcad: 'JSON · TalkCAD',
    }))
      html += `<button class="row" data-export="${k}"><b>${name}</b><small>${t(k)}</small>${icon('export')}</button>`;
    html += para('disclaimer');
  } else if (type === 'coords') {
    const { metrics, cuts } = design(value);
    html =
      para('origin') +
      (cuts.length
        ? `<table><thead><tr><th>#</th><th>X</th><th>Y</th><th>Ø</th></tr></thead><tbody>${cuts.map((c, i) => `<tr><td>${i + 1}</td><td>${fmt(c.x)}</td><td>${fmt(c.y)}</td><td>${fmt(c.d)}</td></tr>`).join('')}</tbody></table>`
        : para('none')) +
      `<p>${t('metric')} · ${fmt(metrics.areaMm2)} mm²</p>`;
    html += snippet(textFile(value, 'json'));
  } else if (type === 'mcpTitle') {
    const github = 'github:RavioleLabs/talkcad-lite#v1.1.1';
    const mcp = JSON.stringify(
      { mcpServers: { 'talkcad-lite': { command: 'npx', args: ['--yes', github] } } },
      null,
      2,
    );
    if (online)
      html =
        `<label class="switch"><input id="sharing" type="checkbox" ${sharing ? 'checked' : ''}>${t('shareMcp')}</label>` +
        para('sharingNote') +
        snippet(location.origin + '/mcp') +
        snippet('talkcad_current → talkcad_apply');
    else
      html =
        para('mcpIntro') +
        snippet(mcp) +
        head('localHeader') +
        para('localInfo') +
        snippet('npx --yes ' + github + ' web');
    html +=
      head('demo') +
      snippet(t('prompt')) +
      `<a href="https://github.com/RavioleLabs/talkcad-lite#mcp" target="_blank" rel="noopener">GitHub ↗</a>`;
  } else if (type === 'about') {
    html =
      para('what') +
      para('disclaimer') +
      para('privacy') +
      `<a href="${$('access').href}" target="_blank" rel="noopener">${t('ask')} ↗</a><a href="https://github.com/RavioleLabs/talkcad-lite/blob/main/LICENSE">MIT ↗</a><a href="NOTICES.txt">Three.js · Manrope · IBM Plex Mono ↗</a>`;
  }
  $('content').innerHTML = html;
  if ($('sharing')) $('sharing').onchange = () => push({ sharing: $('sharing').checked });
  $('dialog').showModal();
  $('dialog').scrollTop = 0;
}
async function start() {
  for (const el of select('[data-i]')) el.insertAdjacentHTML('afterbegin', icon(el.dataset.i));
  if (online)
    try {
      const r = await request();
      value = r.part;
      version = r.version;
      sharing = r.sharing;
    } catch {
      offline();
    }
  else
    try {
      value = fromLink(location.hash) ?? value;
    } catch {
      toast(t('fault'));
    }
  paintLabels();
  apply(value, { record: false, local: true });
  setMode(false);
  if (online) poll();
  new ResizeObserver(() => view.draw()).observe($('view'));
  $('lang').onclick = () => {
    lang = lang === 'fr' ? 'en' : 'fr';
    const u = new URL(location.href);
    u.searchParams.set('lang', lang);
    history.replaceState(null, '', u);
    paintLabels();
    apply(value);
  };
  $('fields').oninput = () => edit(false);
  $('fields').onchange = () => edit(true);
  $('templates').onclick = (e) => {
    const k = e.target.closest('button')?.dataset.template;
    if (k && k !== value.kind) apply(examples[k]);
  };
  $('paints').onclick = (e) => {
    const c = e.target.dataset.color;
    if (c) {
      shade = c;
      swatch();
    }
  };
  $('dimensions').onclick = () => {
    view.dimensions = !view.dimensions;
    $('dimensions').setAttribute('aria-pressed', String(view.dimensions));
    view.draw();
  };
  $('wire').onclick = () => {
    wire = !wire;
    $('wire').setAttribute('aria-pressed', String(wire));
    view.wire(wire);
  };
  $('reset').onclick = () => apply(examples[value.kind]);
  $('fit').onclick = () => view.reset();
  $('in').onclick = () => view.scale(1.2);
  $('out').onclick = () => view.scale(1 / 1.2);
  $('solid').onclick = () => setMode(false);
  $('plan').onclick = () => setMode(true);
  $('undo').onclick = () => undo();
  $('redo').onclick = () => undo(true);
  $('open').onclick = () => $('input').click();
  $('input').onchange = async () => {
    const f = $('input').files[0];
    if (!f) return;
    try {
      if (f.size > 16384) throw Error();
      apply(design(JSON.parse(await f.text())).part);
    } catch {
      toast(t('importError'));
    } finally {
      $('input').value = '';
    }
  };
  $('share').onclick = () => {
    if (online) return exportPart('json');
    const url = new URL(location.href);
    url.hash = '';
    copy(previewLink(value, url.href));
  };
  if (online) {
    $('share').title = t('json');
    $('share').setAttribute('aria-label', t('json'));
  }
  attachJev({
    key,
    t,
    fmt,
    escape,
    apply,
    command: snippet('npx --yes github:RavioleLabs/talkcad-lite#v1.1.1 web --jev'),
    settled: () => serial,
    current: () => ({ version, value, valid, online }),
    modal: (html) => {
      $('modal-title').textContent = t('jev');
      $('content').innerHTML = html;
      $('dialog').showModal();
      $('dialog').scrollTop = 0;
    },
  });
  $('export').onclick = () => modal('exports');
  $('inspect').onclick = () => modal('coords');
  $('assistant').onclick = () => modal('mcpTitle');
  $('about').onclick = () => modal('about');
  $('close').onclick = () => $('dialog').close();
  $('content').onclick = async (e) => {
    const button = e.target.closest('button');
    if (!button) return;
    if (button.dataset.export) {
      try {
        exportPart(button.dataset.export);
      } catch (err) {
        button.querySelector('small').textContent = err.message;
      }
    } else if (button.hasAttribute('data-copy')) copy(button.previousElementSibling.textContent, button);
  };
  window.addEventListener('keydown', (e) => {
    if (
      (e.metaKey || e.ctrlKey) &&
      e.key.toLowerCase() === 'z' &&
      !e.target.matches('input,select,textarea') &&
      !$('dialog').open
    ) {
      e.preventDefault();
      undo(e.shiftKey);
    }
  });
}
start().catch((e) => {
  toast(t('fault'));
  console.error(e.message);
});
