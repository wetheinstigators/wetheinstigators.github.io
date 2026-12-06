import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';

const DIST_DIR = path.resolve('dist/assets');
const BUDGET_KB = 150;

if (!fs.existsSync(DIST_DIR)) {
  console.error('dist/assets not found. Run `npm run build` first.');
  process.exit(1);
}

const files = fs.readdirSync(DIST_DIR);
let modernTotalBytes = 0;
let legacyTotalBytes = 0;

console.log('iPhone 5 Bundle Budget Report (NFR-02 limit: ' + BUDGET_KB + ' KB gzipped)');
console.log('-------------------------------------------------------------------');

for (const file of files) {
  if (!file.endsWith('.js') && !file.endsWith('.css')) continue;
  const fullPath = path.join(DIST_DIR, file);
  const raw = fs.readFileSync(fullPath);
  const gz = zlib.gzipSync(raw).length;
  const kb = (gz / 1024).toFixed(2);
  console.log(`  ${file.padEnd(42)} ${kb.padStart(8)} KB gz`);

  if (file.includes('-legacy-') || file.startsWith('polyfills-legacy')) {
    legacyTotalBytes += gz;
  } else {
    modernTotalBytes += gz;
  }
  if (file.endsWith('.css')) {
    legacyTotalBytes += gz;
  }
}

const modernKb = modernTotalBytes / 1024;
const legacyKb = legacyTotalBytes / 1024;

console.log('-------------------------------------------------------------------');
console.log(`Modern initial JS+CSS total: ${modernKb.toFixed(2)} KB gz (limit ${BUDGET_KB} KB)`);
console.log(`iOS 10.3 legacy JS+CSS total: ${legacyKb.toFixed(2)} KB gz (limit ${BUDGET_KB} KB)`);

if (modernKb > BUDGET_KB || legacyKb > BUDGET_KB) {
  console.error(`FAIL: Bundle exceeds ${BUDGET_KB} KB gzipped iPhone 5 budget!`);
  process.exit(1);
}

console.log('PASS: Both modern and iPhone 5 legacy bundles are within budget.');
