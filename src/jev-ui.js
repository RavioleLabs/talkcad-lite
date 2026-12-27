// UI text and request state for the optional local web editor. This module never receives a provider key.
import { examples, fields, design } from './part.mjs';
export const jevLabels = {
  jev: ['Describe a part with Jev', 'Décrire ma pièce à Jev'],
  optional: ['Optional', 'Facultatif'],
  jevOff: [
    'You can edit and export by hand without a key. To use Jev, run this command in a terminal with Node.js 22+, npm and Git. Enter your own API key at the hidden terminal prompt, then open the local address it prints.',
    'Tu peux tout dessiner et exporter à la main sans clé. Pour utiliser Jev, lance cette commande avec Node.js 22 ou plus récent, npm et Git. Le Terminal te demandera ta clé API personnelle. La saisie est masquée. Ouvre ensuite l’adresse qui s’affiche.',
  ],
  jevText: [
    'Describe one part. Use digits and millimetres.',
    'Décris une pièce. Écris les mesures en chiffres et en millimètres.',
  ],
  jevExample: [
    'A 96 mm flange with 8 mounting holes of 8 mm and a thickness of 10 mm.',
    'Une bride de 96 mm de diamètre, épaisse de 10 mm, avec 8 trous de fixation de 8 mm.',
  ],
  jevPrivacy: [
    'Only the text below and the current shape name go to TypeSafe if you ask Jev. Requests may be billed to your personal key. Do not include secrets or confidential designs.',
    'Quand tu cliques sur « Envoyer à Jev », TypeSafe reçoit ta phrase et le nom de la forme affichée. La demande peut être facturée sur ton compte. Ne mets aucun secret ni plan confidentiel dans ta phrase.',
  ],
  jevNoSend: [
    'No request is sent from this demo. You can try the fixed example without a key.',
    'Ici, tu peux essayer un exemple sans clé. Rien ne sera envoyé à Jev.',
  ],
  jevTry: ['Preview example without an API call', 'Voir l’exemple sans utiliser Jev'],
  jevSeed: ['Use this example', 'Reprendre cet exemple'],
  jevSend: ['Ask Jev', 'Envoyer à Jev'],
  jevWait: ['Waiting for Jev…', 'Jev lit ta demande…'],
  jevApply: ['Use these dimensions', 'Appliquer ces dimensions'],
  jevCheck: [
    'Review every value before applying it. Unspecified fields keep their previous or default values.',
    'Vérifie les dimensions avant de les appliquer. Si tu n’as pas précisé une mesure, on garde sa valeur actuelle ou celle de l’exemple.',
  ],
  jevDefault: ['Default', 'Par défaut'],
  jevCurrent: ['Unchanged', 'Conservé'],
  jevGiven: ['From your text', 'Dans ta phrase'],
  jevTrial: ['Example without Jev', 'Exemple sans appel à Jev'],
  jevAnswer: ['Jev suggestion', 'Proposition de Jev'],
  jev_input: [
    'Use a short description with one to ten numeric values.',
    'Décris une seule pièce et indique tes mesures en chiffres, par exemple 96 mm.',
  ],
  jev_units: [
    'Use millimetres and positive values with at most three decimals.',
    'Utilise des millimètres, des nombres positifs et trois décimales au maximum.',
  ],
  jev_auth: [
    'Key declined. Restart with your personal key.',
    'Jev refuse la clé. Relance le logiciel avec ta clé personnelle.',
  ],
  jev_busy: ['A request is already in progress.', 'Une demande est déjà en cours.'],
  jev_limit: [
    'TypeSafe has limited requests. Check your account before trying again.',
    'TypeSafe a limité les demandes. Vérifie ton compte avant de réessayer.',
  ],
  jev_stale: [
    'This part changed. Review it before trying again.',
    'La pièce a changé entre-temps. Regarde les nouvelles mesures avant de réessayer.',
  ],
  jev_uncertain: [
    'Some measurements were unclear. Rephrase or set them manually.',
    'Certaines mesures ne sont pas claires. Précise ce que représente chaque nombre ou saisis les dimensions à la main.',
  ],
  jev_response: [
    'Invalid reply. Use the manual controls.',
    'Je n’ai pas pu lire la réponse. Tu peux toujours saisir les dimensions à la main.',
  ],
  jev_geometry: [
    'Those dimensions do not fit. Check the holes, spacing and edges.',
    'Ces dimensions ne conviennent pas. Vérifie la taille des trous et l’espace entre eux.',
  ],
  jev_offline: ['Service unavailable. No changes were made.', 'Jev ne répond pas. Ta pièce n’a pas changé.'],
};
export function attachJev({ key, t, fmt, escape, modal, apply, current, settled, command }) {
  const el = (id) => document.getElementById(id);
  let token = 0;
  const enabled = () => !!key && current().online && document.documentElement.dataset.jev === 'on';
  el('jev').onclick = async () => {
    await settled();
    const enabledNow = enabled();
    const example = escape(t('jevExample'));
    const version = current().version;
    const previous = current().value;
    const unchanged = () =>
      current().version === version &&
      current().value === previous &&
      current().valid &&
      (!enabledNow || enabled());
    const seq = ++token;
    const field = enabledNow
      ? `<label for="requestText">${escape(t('jevText'))}</label><textarea autocomplete="off" spellcheck="false" maxlength="440" rows="3" id="requestText" placeholder="${example}"></textarea><p>${escape(t('jevPrivacy'))}</p><div class="jev-actions"><button class="border" id="seed">${escape(t('jevSeed'))}</button><button class="dark" id="askJev" disabled>${escape(t('jevSend'))}</button></div>`
      : `<p>${escape(t('jevOff'))}</p>${command}<p>${escape(t('jevNoSend'))}</p><blockquote>${example}</blockquote><button class="border" id="tryJev">${escape(t('jevTry'))}</button>`;
    modal(field + '<div role="status" aria-live="polite" id="suggestion"></div>');
    const display = el('suggestion');
    const isHere = () => seq === token && el('dialog').open && el('suggestion') === display;
    const message = (code) => {
      if (isHere()) display.textContent = t('jev_' + code);
    };
    const show = ({ part, specified }) => {
      if (!isHere()) return;
      if (!unchanged()) return message('stale');
      const checked = design(part).part;
      const rows = Object.keys(fields[checked.kind])
        .map((k) => {
          const from = specified.includes(k)
            ? 'jevGiven'
            : previous.kind === checked.kind
              ? 'jevCurrent'
              : 'jevDefault';
          return `<tr><th scope="row">${escape(t(k))}</th><td>${fmt(checked[k])}${k === 'holes' ? '' : ' mm'}</td><td>${escape(t(from))}</td></tr>`;
        })
        .join('');
      display.innerHTML = `<h3>${escape(t(enabledNow ? 'jevAnswer' : 'jevTrial'))} · ${escape(t(checked.kind))}</h3><table>${rows}</table><p>${escape(t('jevCheck'))}</p><button class="orange" id="useProposal">${escape(t('jevApply'))}</button>`;
      el('useProposal').onclick = () => {
        if (!unchanged()) return message('stale');
        apply(checked);
        el('dialog').close();
      };
      display.scrollIntoView({ block: 'nearest' });
    };
    if (!enabledNow) {
      el('tryJev').onclick = () =>
        show({
          part: { ...examples.flange, holes: 8 },
          specified: ['diameter', 'thickness', 'holes', 'holeDiameter'],
        });
      return;
    }
    const input = el('requestText'),
      send = el('askJev'),
      seed = el('seed');
    input.oninput = () => {
      display.replaceChildren();
      send.disabled = !input.value.trim();
    };
    seed.onclick = () => {
      input.value = t('jevExample');
      input.oninput();
      input.focus();
    };
    input.focus();
    send.onclick = async () => {
      if (!unchanged()) return message('stale');
      if (send.disabled || !input.value.trim()) return;
      display.textContent = t('jevWait');
      send.disabled = input.disabled = seed.disabled = true;
      try {
        const reply = await fetch('/api/jev', {
          method: 'POST',
          headers: { 'x-talkcad-editor': key, 'Content-Type': 'application/json' },
          body: JSON.stringify({ version, confirm: true, text: input.value.trim() }),
          signal: AbortSignal.timeout(25000),
        });
        if (reply.status === 409) return message('stale');
        const result = await reply.json();
        if (!reply.ok) return message(result.error || 'offline');
        if (result.version !== version) return message('stale');
        show(result.proposal);
      } catch {
        message('offline');
      } finally {
        if (isHere()) send.disabled = input.disabled = seed.disabled = false;
      }
    };
  };
}
