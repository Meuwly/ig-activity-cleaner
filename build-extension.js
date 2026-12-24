// Copie le userscript dans l'extension, synchronise le numéro de version
// et crée ig-activity-cleaner.zip, prêt à installer.
// Utilisation : node build-extension.js (Node 22.2 ou plus récent)
const fs = require('fs');
const path = require('path');
const zlib = require('zlib');

const extensionDir = path.join(__dirname, 'extension');
const manifestPath = path.join(extensionDir, 'manifest.json');
const source = fs.readFileSync(path.join(__dirname, 'instagram-activity-cleaner.user.js'), 'utf8');
const [header, code] = source.split('// ==/UserScript==');
const version = header.match(/@version\s+([\d.]+)/)[1];

function listFiles(dir) {
  return fs.readdirSync(dir, { withFileTypes: true })
    .flatMap((entry) => {
      const file = path.join(dir, entry.name);
      return entry.isDirectory() ? listFiles(file) : [file];
    })
    .sort();
}

// Zip minimal, sans dépendance. Date fixe : mêmes fichiers = même zip.
function createZip(files) {
  const DOS_DATE = 0x21; // 1er janvier 1980
  const entries = [];
  const directory = [];
  let offset = 0;

  for (const { name, data } of files) {
    const nameBytes = Buffer.from(name);
    const packed = zlib.deflateRawSync(data);

    const info = Buffer.alloc(26); // partie commune aux deux en-têtes
    info.writeUInt16LE(20, 0); // version requise
    info.writeUInt16LE(0x800, 2); // noms en UTF-8
    info.writeUInt16LE(8, 4); // deflate
    info.writeUInt16LE(DOS_DATE, 8);
    info.writeUInt32LE(zlib.crc32(data), 10);
    info.writeUInt32LE(packed.length, 14);
    info.writeUInt32LE(data.length, 18);
    info.writeUInt16LE(nameBytes.length, 22);

    const tail = Buffer.alloc(14);
    tail.writeUInt32LE(offset, 10);

    const entry = Buffer.concat([Buffer.from('PK\x03\x04'), info, nameBytes, packed]);
    entries.push(entry);
    directory.push(Buffer.from('PK\x01\x02\x14\x00', 'latin1'), info, tail, nameBytes);
    offset += entry.length;
  }

  const directoryBytes = Buffer.concat(directory);
  const end = Buffer.alloc(22);
  end.write('PK\x05\x06', 'latin1');
  end.writeUInt16LE(files.length, 8);
  end.writeUInt16LE(files.length, 10);
  end.writeUInt32LE(directoryBytes.length, 12);
  end.writeUInt32LE(offset, 16);

  return Buffer.concat([...entries, directoryBytes, end]);
}

fs.writeFileSync(
  path.join(extensionDir, 'content.js'),
  `// Fichier généré par build-extension.js : ne pas modifier ici.${code}`
);

const manifest = fs.readFileSync(manifestPath, 'utf8').replace(/("version": )"[^"]*"/, `$1"${version}"`);
fs.writeFileSync(manifestPath, manifest);

const files = listFiles(extensionDir).map((file) => ({
  name: path.relative(extensionDir, file).split(path.sep).join('/'),
  data: fs.readFileSync(file),
}));
fs.writeFileSync(path.join(__dirname, 'ig-activity-cleaner.zip'), createZip(files));

console.log(`Extension ${version} prête : ig-activity-cleaner.zip`);
