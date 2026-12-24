// Copie le userscript dans l'extension et synchronise le numéro de version.
// Utilisation : node build-extension.js
const fs = require('fs');
const path = require('path');

const manifestPath = path.join(__dirname, 'extension/manifest.json');
const source = fs.readFileSync(path.join(__dirname, 'instagram-activity-cleaner.user.js'), 'utf8');
const [header, code] = source.split('// ==/UserScript==');
const version = header.match(/@version\s+([\d.]+)/)[1];

fs.writeFileSync(
  path.join(__dirname, 'extension/content.js'),
  `// Fichier généré par build-extension.js : ne pas modifier ici.${code}`
);

const manifest = fs.readFileSync(manifestPath, 'utf8').replace(/("version": )"[^"]*"/, `$1"${version}"`);
fs.writeFileSync(manifestPath, manifest);

console.log(`Extension ${version} prête dans le dossier extension/`);
