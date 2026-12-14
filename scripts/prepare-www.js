const fs = require('fs');
const path = require('path');

const root = path.resolve(__dirname, '..');
const www = path.join(root, 'www');
fs.rmSync(www, { recursive: true, force: true });
fs.mkdirSync(www, { recursive: true });

const files = [
  'index.html',
  'styles.css',
  'app.js',
  'edge-ai.mjs',
  'manifest.json',
  'sw.js',
  'icon-192.png',
  'icon-512.png',
  'icon.svg'
];

for (const file of files) {
  const src = path.join(root, file);
  if (fs.existsSync(src)) {
    fs.copyFileSync(src, path.join(www, file));
  }
}
console.log('Prepared www/ with', files.length, 'assets');
