import fs from 'node:fs';
// Databank in het geheugen, met dezelfde functies als de echte.
export function memory(code = '1234') {
  const M = new Map([['app', { body: { code, key: 'test-sleutel' }, ver: 1 }]]), c = x => structuredClone(x);
  const rows = p => [...M].filter(([k]) => k.startsWith(p)).map(([k, d]) => ({ k, ...c(d) })).reverse();
  return { M, words: async l => '\n' + fs.readFileSync(new URL(`../woorden/${l}.txt`, import.meta.url), 'utf8').replace(/\r/g, ''), get: async k => M.has(k) ? { k, ...c(M.get(k)) } : null, list: async p => rows(p),
    active: async () => rows('game/').filter(d => !d.body.done), finished: async () => rows('game/').filter(d => d.body.done).map(d => ({ id: d.k.slice(5), ...d.body.sum })),
    add: async (k, body) => !M.has(k) && !!M.set(k, { body: c(body), ver: 1 }),
    cas: async (k, ver, body) => M.get(k)?.ver === ver && !!M.set(k, { body: c(body), ver: ver + 1 }), del: async k => { M.delete(k); } };
}
