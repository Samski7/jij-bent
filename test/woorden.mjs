// Maakt woorden/*.txt uit de lijst van OpenTaal: node test/woorden.mjs pad/naar/wordlist.txt
import fs from 'node:fs'; import path from 'node:path';
// Van de lettercombinaties van twee staan er veel eenheden en afkortingen in de lijst, dus enkel de echte woorden.
const TWEE = new Set('aa af ah ai al as au bi bo de do eb eg eh ei el en er es et ex fa ga ge go ha he ho hu ik in ja je ju ka la li ma me mi mu na ne nu of oh oi om op os pa pi po pu ra re si so te ti tu ui uk ut uw we wo ze zo'.split(' '));
const by = {};
for (const w of fs.readFileSync(process.argv[2], 'utf8').split(/\r?\n/)) {
  const n = w.normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  if (w !== w.toLowerCase() || !/^[a-z]{2,15}$/.test(n) || (n.length === 2 && !TWEE.has(n)) || (n.length < 5 && !/[aeiouy]/.test(n))) continue;
  (by[n[0]] ??= new Set()).add(n);
}
const dir = path.join(import.meta.dirname, '..', 'woorden');
for (const [l, s] of Object.entries(by)) fs.writeFileSync(path.join(dir, l + '.txt'), [...s].sort().join('\n') + '\n');
console.log(Object.values(by).reduce((n, s) => n + s.size, 0), 'woorden');
