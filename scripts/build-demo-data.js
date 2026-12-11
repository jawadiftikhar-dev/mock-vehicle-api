/* Build the read-only assets used by the GitHub Pages demo. */
import fs from 'node:fs';
import path from 'node:path';

const ROOT = process.cwd();
const datasetPath = path.join(ROOT, 'data', 'vehicles.json');
const outputDir = path.join(ROOT, 'public', 'demo');

if (!fs.existsSync(datasetPath)) {
  console.error('data/vehicles.json is missing - run `node scripts/generate-vehicles.js` first.');
  process.exit(1);
}

const vehicles = JSON.parse(fs.readFileSync(datasetPath, 'utf8'));
fs.mkdirSync(outputDir, { recursive: true });
fs.writeFileSync(
  path.join(outputDir, 'vehicles.json'),
  `${JSON.stringify({ source: 'Mock Vehicle API', count: vehicles.length, vehicles })}\n`,
  'utf8',
);
fs.copyFileSync(path.join(ROOT, 'docs', 'openapi.json'), path.join(outputDir, 'openapi.json'));

const kb = Math.round(fs.statSync(path.join(outputDir, 'vehicles.json')).size / 1024);
console.log(`Wrote ${vehicles.length} demo vehicles (${kb} KB) to public/demo/`);
