// node test/test.mjs
import assert from 'node:assert/strict'; import crypto from 'node:crypto';
import { create, move, needs, options, view, worms, handle, encrypt, FLEET } from '../server/index.ts'; import { memory } from './store.mjs';
const pick = a => a[Math.floor(Math.random() * a.length)];
assert.deepEqual([21, 24, 25, 28, 29, 33, 36].map(worms), [1, 1, 2, 2, 3, 4, 4]);

// Regenwormen: vaste situaties
const R = s => { const g = create('regen', {}, 0); g.turn = 0; Object.assign(g.s, s); return g; };
assert.deepEqual(options(R({ kept: [{ f: 5, n: 5 }] }).s, 0), [], 'zonder worm mag je niet stoppen');
assert.deepEqual(options(R({ kept: [{ f: 6, n: 4 }] }).s, 0), [], 'minder dan 21');
let g = R({ kept: [{ f: 6, n: 5 }], table: [21, 23, 30], tiles: [[], [22, 25]] });
assert.deepEqual(options(g.s, 0), [{ from: 'opp', tile: 25 }, { from: 'table', tile: 23 }]);
move(g, 0, { do: 'take', from: 'opp' }); assert.deepEqual(g.s.tiles, [[25], [22]]); assert.equal(g.turn, 1);
g = R({ kept: [{ f: 1, n: 7 }], roll: [2], table: [21, 36], tiles: [[30], []] }); move(g, 0, { do: 'keep', f: 2 });
assert.deepEqual([g.s.table, g.s.gone, g.s.tiles[0]], [[21, 30], [36], []], 'kapot: tegel terug, hoogste weg');
g = R({ kept: [{ f: 1, n: 7 }], roll: [2], table: [21], tiles: [[30], []] }); move(g, 0, { do: 'keep', f: 2 });
assert.deepEqual([g.s.table, g.s.gone], [[21, 30], []], 'teruggelegde tegel is de hoogste, dan blijft hij');
g = R({ kept: [{ f: 6, n: 8 }], table: [36], tiles: [[], [21]] }); move(g, 0, { do: 'take', from: 'table' }); assert.ok(g.done); assert.equal(g.sum.w, 0);
assert.throws(() => move(R({}), 1, { do: 'roll' }));

let turns = 0, busts = 0;
for (let i = 0; i < 1500; i++) {
  g = create('regen', {}, 0); let n = 0;
  while (!g.done) {
    assert.ok(++n < 20000); const p = g.turn, s = g.s, o = options(s, p);
    if (s.roll) move(g, p, { do: 'keep', f: pick(s.roll.filter(d => !s.kept.some(k => k.f === d))) });
    else if (o.length && (Math.random() < .8 || s.kept.reduce((a, k) => a + k.n, 0) === 8)) move(g, p, { do: 'take', from: pick(o).from });
    else move(g, p, { do: 'roll' });
    assert.equal(new Set([...s.table, ...s.gone, ...s.tiles.flat()]).size, 16); assert.equal(s.table.length + s.gone.length + s.tiles.flat().length, 16);
    if (g.turn !== p) { turns++; if (g.log.at(-1).type === 'bust') busts++; }
  }
}
console.log('regenwormen ok,', (turns / 1500).toFixed(1), 'beurten per spel,', Math.round(busts / turns * 100) + '% pech');

// Zeeslag
const fleet = () => { for (;;) { const seen = new Set(), r = FLEET.map(n => { const d = pick([1, 10]), a = Math.floor(Math.random() * (d === 1 ? 11 - n : 10)), b = Math.floor(Math.random() * (d === 1 ? 10 : 11 - n)); return Array.from({ length: n }, (_, i) => b * 10 + a + i * d); }); if (r.flat().every(x => !seen.has(x) && seen.add(x))) return r; } };
const wrap = fleet(); wrap[4] = [9, 10]; assert.throws(() => move(create('zee', {}, 0), 0, { do: 'place', ships: wrap }), 'schip over de rand');
for (const mode of ['salvo', 'klassiek']) for (let i = 0; i < 300; i++) {
  g = create('zee', { mode }, 0); const F = [fleet(), fleet()];
  move(g, 0, { do: 'place', ships: F[0] }); assert.deepEqual(needs(g), [1]); assert.equal(JSON.stringify(view(g, 1)).includes(JSON.stringify(F[0][0])), false);
  move(g, 1, { do: 'place', ships: F[1] });
  const todo = [0, 1].map(() => Array.from({ length: 100 }, (_, i) => i).sort(() => Math.random() - .5));
  while (!g.done) {
    const p = g.turn, v = view(g, p).v;
    assert.deepEqual(Object.keys(v).sort(), ['cur', 'fleet', 'left', 'mine', 'placed', 'ships', 'theirs']);
    assert.equal(v.fleet, null); assert.deepEqual(v.ships, F[p]);
    assert.ok([...v.mine.hits, ...v.mine.sunk.flat()].every(c => v.mine.shots.includes(c)), 'schip lekt');
    move(g, p, { do: 'shoot', c: todo[p].pop() });
  }
  assert.ok(view(g, 0).v.fleet);
}
console.log('zeeslag ok');

// Pushbericht: ontsleutelen zoals een browser dat doet
const ua = crypto.createECDH('prime256v1'); ua.generateKeys(); const auth = crypto.randomBytes(16);
const m = Buffer.from(await encrypt({ keys: { p256dh: ua.getPublicKey('base64url'), auth: auth.toString('base64url') } }, 'Jij bent!')), pub = m.subarray(21, 86);
const hk = (s, i, n, l) => Buffer.from(crypto.hkdfSync('sha256', i, s, n, l));
const ikm = hk(auth, ua.computeSecret(pub), Buffer.concat([Buffer.from('WebPush: info\0'), ua.getPublicKey(), pub]), 32), salt = m.subarray(0, 16);
const dc = crypto.createDecipheriv('aes-128-gcm', hk(salt, ikm, 'Content-Encoding: aes128gcm\0', 16), hk(salt, ikm, 'Content-Encoding: nonce\0', 12)); dc.setAuthTag(m.subarray(-16));
assert.equal(Buffer.concat([dc.update(m.subarray(86, -16)), dc.final()]).toString(), 'Jij bent!\x02');
console.log('push ok');

// Verzoeken
const st = memory(), key = 'test-sleutel', call = (a, x = {}, ip = 'a') => handle(st, { a, key, p: 0, ...x }, ip, x => x);
assert.equal((await call('state', { key: 'fout' })).error, 'key');
for (let i = 0; i < 10; i++) assert.equal((await call('open', { code: '0000' })).error, 'code');
assert.equal((await call('open', { code: '1234' })).error, 'wait'); assert.equal((await call('open', { code: '1234' }, 'b')).key, key);
assert.equal((await call('names', { names: ['A', 'a'] })).error, 'rule'); assert.deepEqual((await call('names', { names: ['An', 'Bo'] })).names, ['An', 'Bo']);
const n1 = await call('new', { type: 'regen' }), gm = n1.games[0], me = gm.turn;
assert.equal((await call('move', { id: n1.id, ver: 1, p: 1 - me, m: { do: 'roll' } })).error, 'rule');
const twee = await Promise.all([1, 2].map(() => call('move', { id: n1.id, ver: 1, p: me, m: { do: 'roll' } })));
assert.deepEqual(twee.map(x => x.error ?? 'ok').sort(), ['ok', 'stale'], 'dubbeltik telt één keer');
assert.equal((await call('sub', { sub: { endpoint: 'https://evil.example/x', keys: { p256dh: 'a', auth: 'b' } } })).error, 'rule');
const q = await call('move', { id: n1.id, ver: 2, m: { do: 'quit' } }); assert.equal(q.game.sum.w, 1); assert.equal(q.games.length, 0); assert.equal(q.finished.length, 1);
assert.equal((await call('new', { type: 'constructor' })).error, 'rule');
console.log('verzoeken ok');
