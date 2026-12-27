export const labels = {
  access: ['Request access', 'Demander un accès'],
  share: ['Copy a link to this part', 'Copier le lien de la pièce'],
  title: ['Part setup', 'Paramètres'],
  undo: ['Undo', 'Annuler'],
  redo: ['Redo', 'Rétablir'],
  import: ['Import Lite JSON', 'Importer un JSON Lite'],
  reset: ['Reset', 'Réinitialiser'],
  measurements: ['Dimensions · mm', 'Dimensions · mm'],
  plan: ['Plan', 'Plan'],
  dimensions: ['Toggle dimensions', 'Afficher les cotes'],
  wire: ['Contour view', 'Contours'],
  in: ['Zoom in', 'Agrandir'],
  out: ['Zoom out', 'Réduire'],
  fit: ['Reset camera', 'Recentrer'],
  gesture: ['Drag to rotate · Scroll to zoom', 'Glisser pour pivoter · Défiler pour zoomer'],
  volume: ['Volume', 'Volume'],
  cutCount: ['Through holes', 'Perçages'],
  gap: ['Min. clearance', 'Écart minimal'],
  inspect: ['Coordinates ↗', 'Coordonnées ↗'],
  valid: ['Valid geometry', 'Ces dimensions conviennent au dessin'],
  export: ['Export part', 'Exporter la pièce'],
  about: ['Scope & licenses', 'À propos de TalkCAD'],
  close: ['Close', 'Fermer'],
  plate: ['Plate', 'Plaque'],
  flange: ['Flange', 'Bride'],
  spacer: ['Spacer', 'Entretoise'],
  width: ['Width', 'Largeur'],
  height: ['Height', 'Hauteur'],
  thickness: ['Thickness', 'Épaisseur'],
  corner: ['Corner radius', 'Rayon des coins'],
  bore: ['Center bore Ø', 'Trou central Ø'],
  holes: ['Mounting holes', 'Trous de fixation'],
  holeDiameter: ['Hole Ø', 'Perçage Ø'],
  inset: ['Edge to center', 'Bord au centre'],
  diameter: ['Outer Ø', 'Diamètre extérieur'],
  pitchDiameter: ['Bolt circle Ø', 'Cercle de perçage Ø'],
  coords: ['Hole coordinates', 'Centres de perçage'],
  origin: [
    'The origin is at the profile center. Coordinates are in millimeters, with +Y up in plan view.',
    'Les distances sont mesurées depuis le centre de la pièce, en millimètres. Sur le plan, X va vers la droite et Y vers le haut.',
  ],
  none: ['No holes in this part.', 'Aucun perçage.'],
  copies: ['Copy', 'Copier'],
  copied: ['Copied', 'Copié'],
  mcpTitle: ['Connect an assistant', 'Connecter un assistant'],
  mcpIntro: [
    'Use Node.js 22+ and Git. Add this server to your MCP client to preview a new part, measure it or export a drawing. It runs locally without an API key.',
    'Pour laisser ton IA dessiner une pièce, ouvre ses réglages et ajoute cet outil dans la rubrique MCP. Il fonctionne en local sans clé API.',
  ],
  localHeader: ['Edit together locally', 'Modifier la pièce avec ton IA'],
  localInfo: [
    'Start this command on your computer. Open the printed local URL and choose MCP to enable editing. The online gallery has no connection to your machine.',
    'Lance cette commande sur ton ordinateur. Ouvre l’adresse locale indiquée, puis active le partage dans MCP. Cette page publique ne se connecte pas à ton ordinateur.',
  ],
  shareMcp: [
    'Share this part with local MCP clients',
    'Partager cette pièce avec les clients MCP locaux',
  ],
  sharingNote: [
    'Clients connected to this local URL can read and replace only the current part while sharing is on. The session ends when the server closes.',
    'Quand le partage est activé, les clients connectés à cette adresse locale peuvent lire et modifier la pièce courante. La session se termine à l’arrêt du serveur.',
  ],
  importError: [
    'Choose a valid Lite JSON file under 16 KB.',
    'Choisis un fichier JSON Lite valide de moins de 16 Ko.',
  ],
  invalid: [
    'Invalid geometry. The last valid preview is still shown.',
    'Le dessin ne peut pas être mis à jour.',
  ],
  error: ['Check the units and clearances.', 'Vérifie les unités et les distances.'],
  conflict: [
    'Another edit arrived. Latest part restored.',
    'Une autre modification est arrivée. La dernière version est affichée.',
  ],
  remote: ['MCP updated this part', 'Pièce modifiée via MCP'],
  lost: [
    'Local connection unavailable. Changes stay in your tab.',
    'Connexion locale indisponible. Les modifications restent dans cet onglet.',
  ],
  what: [
    'TalkCAD Lite designs plates, spacers and flanges with through holes. The full edition is available by request. No account or API service is required for Lite.',
    'TalkCAD Lite dessine des plaques, des entretoises et des brides à perçages traversants. La version complète est disponible sur demande. Lite ne nécessite ni compte ni service API.',
  ],
  disclaimer: [
    'This is a geometry preview. Check dimensions, tolerances, material and loads independently before fabrication. Color changes the preview only.',
    'Cet aperçu vérifie la géométrie. Contrôle les cotes, les tolérances, la matière et les efforts avant fabrication. La couleur modifie uniquement le rendu.',
  ],
  privacy: [
    'Part links encode dimensions in the URL fragment. Share them only with intended recipients. Public GitHub requests should never include private designs.',
    'Un lien de pièce contient ses dimensions dans le fragment de l’adresse. Réserve-le à ses destinataires. Ne joins aucun plan confidentiel aux demandes publiques GitHub.',
  ],
  exports: ['Choose a file', 'Choisir un fichier'],
  json: ['Editable parameters for TalkCAD Lite', 'Dimensions à rouvrir dans TalkCAD Lite'],
  stl: ['Closed triangle mesh, coordinates in mm', 'Maillage fermé, coordonnées en mm'],
  svg: ['Full-size outlines without dimension marks', 'Contours à taille réelle sans annotations'],
  dxf: ['Millimeter drawing with true arcs and circles', 'Dessin en mm avec arcs et cercles exacts'],
  talkcad: ['Parametric sketch for the full edition', 'Esquisse paramétrique pour la version complète'],
  view: ['3D view. Use arrow keys to rotate.', 'Vue 3D. Utilise les flèches pour pivoter.'],
  colors: ['Preview color', 'Couleur du rendu'],
  blue: ['Blue steel', 'Acier bleuté'],
  slate: ['Graphite', 'Graphite'],
  silver: ['Silver', 'Argent'],
  amber: ['Copper', 'Cuivre'],
  ask: ['Request the full edition', 'Demander la version complète'],
  fault: ['Unable to display this part.', 'Impossible d’afficher cette pièce.'],
  noHoles: ['No holes', 'Aucun trou'],
  metric: ['Profile area', 'Aire du profil'],
  editing: ['Current revision', 'Version de la pièce'],
  demo: ['Try this prompt', 'Exemple de demande'],
  prompt: [
    'Design a flange 120 mm across with an 8 mm thickness, 40 mm bore and six 7 mm holes on a 94 mm pitch circle.',
    'Dessine une bride de 120 mm de diamètre, épaisse de 8 mm, avec un alésage de 40 mm et six trous de 7 mm sur un cercle de 94 mm.',
  ],
};
export const icons = {
  link: 'm9 8 2-2a5 5 0 0 1 7 7l-2 2M8 9l-2 2a5 5 0 0 0 7 7l2-2M9 15l6-6',
  code: 'm7 6-6 6 6 6m10-12 6 6-6 6M14 4l-4 16',
  ruler: 'M2 16 16 2l6 6-14 14ZM6 12l2 2m1-5 3 3m0-6 2 2m1-5 3 3',
  wire: 'M3 7l9-5 9 5v10l-9 5-9-5ZM3 7l9 5 9-5m-9 5v10M3 17l9-5 9 5M12 2v10',
  in: 'M4 12h16M12 4v16',
  out: 'M4 12h16',
  fit: 'M9 4H4v5m11-5h5v5M4 15v5h5m6 0h5v-5',
  undo: 'M9 5l-6 6 6 6M4 11h10q6 0 6 7',
  redo: 'M15 5l6 6-6 6m5-6H10q-6 0-6 7',
  import: 'M4 15v4h16v-4M12 3v12M7 8l5-5 5 5',
  export: 'M4 15v4h16v-4M12 3v12M7 10l5 5 5-5',
  close: 'M5 5 19 19M19 5 5 19',
  copy: 'M9 8h11v13H9zM5 16H4V3h11v1',
  ok: 'm4 12 5 5L20 6',
};
export function icon(name) {
  return `<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round"><path d="${icons[name]}"/></svg>`;
}
export function templateIcon(name) {
  const plate = name === 'plate',
    x = name === 'spacer' ? 13 : 7;
  const outer = plate
    ? '<rect x="3" y="6" width="46" height="28" rx="4"/>'
    : '<circle cx="26" cy="20" r="17"/>';
  const n = plate ? 4 : name === 'flange' ? 6 : 0;
  const dots = Array.from({ length: n }, (_, i) => {
    const a = (2 * Math.PI * i) / n;
    return `<circle cx="${plate ? (i % 2 ? 43 : 9) : 26 + 12 * Math.cos(a)}" cy="${plate ? (i > 1 ? 28 : 12) : 20 + 12 * Math.sin(a)}" r="1.6" fill="white"/>`;
  }).join('');
  return `<svg viewBox="0 0 52 40" stroke="currentColor" stroke-width="1.45" fill="currentColor" fill-opacity="0.08" aria-hidden="true">${outer}<circle cx="26" cy="20" r="${x}" fill-opacity="1" fill="white"/>${dots}</svg>`;
}
