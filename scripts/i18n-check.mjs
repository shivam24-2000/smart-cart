#!/usr/bin/env node
/**
 * Lists every translatable string in the app and checks each language file.
 *   node scripts/i18n-check.mjs            → report missing / unused strings (exit 1 if any missing)
 *   node scripts/i18n-check.mjs --keys     → print all strings as JSON (for translators)
 */
import fs from 'node:fs';
import path from 'node:path';

const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const files = ['App.tsx', ...walk(path.join(root, 'src'))].map((f) => path.resolve(root, f));

function walk(dir) {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) return p.includes(`${path.sep}locales`) ? [] : walk(p);
    return /\.(tsx?|jsx?)$/.test(e.name) ? [p] : [];
  });
}

const unescape = (s) => s.replace(/\\n/g, '\n').replace(/\\'/g, "'").replace(/\\\\/g, '\\');
const STR = String.raw`'((?:[^'\\]|\\.)*)'`;
const keys = new Set();
const add = (s) => s && keys.add(unescape(s));

for (const file of files) {
  const src = fs.readFileSync(file, 'utf8');
  for (const m of src.matchAll(new RegExp(String.raw`\btr\(\s*` + STR, 'g'))) add(m[1]);
  for (const m of src.matchAll(new RegExp(String.raw`\btrn\(\s*[^,]+,\s*` + STR + String.raw`\s*,\s*` + STR, 'g'))) { add(m[1]); add(m[2]); }
  // Strings that are translated later via tr(variable): labels, slide text, avatar options…
  const rel = path.relative(root, file);
  if (/^(App\.tsx|src[\\/](brand\.ts|screens[\\/](ShopScreen|AvatarBuilder)\.tsx))$/.test(rel))
    for (const m of src.matchAll(new RegExp(String.raw`\blabel: ` + STR, 'g'))) add(m[1]);
  if (rel.endsWith(path.join('screens', 'Onboarding.tsx')))
    for (const m of src.matchAll(new RegExp(String.raw`\b(?:title|body): ` + STR, 'g'))) add(m[1]);
  if (rel.endsWith(path.join('lib', 'avatar.ts')))
    for (const m of src.matchAll(new RegExp(String.raw`\bo\('[^']*',\s*` + STR + String.raw`\)`, 'g'))) add(m[1]);
  if (rel.endsWith(path.join('sync', 'engine.ts')))
    for (const m of src.matchAll(new RegExp(String.raw`message: ` + STR, 'g'))) add(m[1]);
}
['Home', 'Work', 'Other'].forEach(add); // address labels, translated with tr(a.label)

const all = [...keys].sort();
if (process.argv.includes('--keys')) {
  console.log(JSON.stringify(all, null, 2));
  process.exit(0);
}

const dir = path.join(root, 'src', 'i18n', 'locales');
let missingTotal = 0;
for (const f of fs.readdirSync(dir).filter((f) => f.endsWith('.json')).sort()) {
  const dict = JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8'));
  const missing = all.filter((k) => !dict[k]);
  const unused = Object.keys(dict).filter((k) => !keys.has(k));
  const badVars = all.filter((k) => dict[k] && [...k.matchAll(/\{(\w+)\}/g)].some((m) => !dict[k].includes(`{${m[1]}}`)));
  missingTotal += missing.length + badVars.length;
  console.log(`${f.padEnd(8)} ${all.length - missing.length}/${all.length} translated` +
    (missing.length ? `, ${missing.length} missing` : '') + (unused.length ? `, ${unused.length} unused` : '') +
    (badVars.length ? `, ${badVars.length} with wrong {placeholders}` : ''));
  if (process.argv.includes('--verbose')) {
    missing.forEach((k) => console.log('   missing:', JSON.stringify(k)));
    badVars.forEach((k) => console.log('   placeholders:', JSON.stringify(k)));
    unused.forEach((k) => console.log('   unused:', JSON.stringify(k)));
  }
}
process.exit(missingTotal ? 1 : 0);
