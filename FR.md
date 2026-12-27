# TalkCAD Lite

[Ouvrir l’éditeur](https://raviolelabs.github.io/talkcad-lite/?lang=fr) · [Demander la version complète](https://github.com/RavioleLabs/talkcad-lite/issues/new?template=access.yml)

Choisis une plaque, une bride ou une entretoise. Saisis les cotes en millimètres. Le plan affiche les dimensions et le tableau **Coordonnées** donne le centre de chaque perçage. **JSON · Lite** permet de reprendre le travail dans cet éditeur. **JSON · TalkCAD** prépare une esquisse paramétrique pour la version complète.

Le calcul et le rendu sont locaux. Le lien de partage contient les paramètres de la pièce. Les demandes d’accès GitHub sont publiques. Ne joins ni plans ni renseignements confidentiels.

## Décrire la pièce à Jev

Jev est facultatif. Pour l’essayer avec ta propre clé API TypeSafe, utilise Node.js 22 ou plus récent, npm et Git.

```sh
npx --yes github:RavioleLabs/talkcad-lite#v1.1.0 web --jev
```

Saisis ta clé dans le Terminal. Elle reste masquée. Ouvre l’adresse affichée, clique sur **Décrire ma pièce à Jev** et donne les mesures en chiffres et en millimètres. Relis les cotes proposées avant de les appliquer.

Quand tu envoies ta demande, TypeSafe reçoit ta phrase et le nom de la forme. Ton compte peut être facturé. Garde tes projets confidentiels pour toi. Le site public permet d’essayer un exemple sans clé. Les tests utilisent une réponse simulée.

## Travailler avec un agent

Avec Node.js 22+, npm et Git, démarre la version locale.

```sh
npx --yes github:RavioleLabs/talkcad-lite#v1.1.0 web
```

Ouvre l’adresse affichée et clique sur **MCP**. Active le partage de la pièce, puis indique `http://127.0.0.1:7314/mcp` au client MCP en mode Streamable HTTP. Pendant le partage, les clients locaux peuvent lire et modifier la pièce. Chaque modification exige la dernière révision. Tu peux annuler un changement et désactiver le partage. Ferme le serveur avec Ctrl+C.

> Lis la pièce avec talkcad_current. Augmente l’épaisseur de 2 mm. Conserve tous les autres paramètres. Applique la modification avec talkcad_apply et donne le nouveau volume.

Le [mode stdio](README.md#mcp) sert à produire une pièce indépendante. Les hôtes compatibles MCP Apps affichent le plan dans la conversation. Aucune clé API ni offre payante n’est requise pour Lite.

Les contrôles portent sur la géométrie. Vérifie séparément les tolérances, la matière, les efforts et les contraintes de fabrication. Le code de Lite est sous licence MIT. L’accès à TalkCAD complet est examiné sur demande.
