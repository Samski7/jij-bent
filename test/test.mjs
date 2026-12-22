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
for (let i = 0; i < 600; i++) {
  g = create('zee', { mode: 'klassiek' }, 0); assert.equal(g.opt.mode, 'salvo'); const F = [fleet(), fleet()];
  move(g, 0, { do: 'place', ships: F[0] }); assert.deepEqual(needs(g), [1]); assert.equal(JSON.stringify(view(g, 1)).includes(JSON.stringify(F[0][0])), false);
  move(g, 1, { do: 'place', ships: F[1] });
  const todo = [0, 1].map(() => Array.from({ length: 100 }, (_, i) => i).sort(() => Math.random() - .5));
  while (!g.done) {
    const p = g.turn, v = view(g, p).v;
    assert.deepEqual(Object.keys(v).sort(), ['cur', 'fleet', 'left', 'mine', 'placed', 'ships', 'theirs']);
    assert.equal(v.fleet, null); assert.deepEqual(v.ships, F[p]);
    assert.ok([...v.mine.hits, ...v.mine.sunk.flat()].every(c => v.mine.shots.includes(c)), 'schip lekt');
    const n = i % 2 ? 1 : 1 + Math.floor(Math.random() * v.left), cs = todo[p].splice(-n), raak = cs.filter(c => F[1 - p].flat().includes(c)).length;
    if (n === v.left) assert.throws(() => move(g, p, { do: 'shoot', cs: [...cs, todo[p][0] ?? 0] }), 'te veel schoten');
    if (n > 1) assert.throws(() => move(g, p, { do: 'shoot', cs: [cs[0], cs[0]] }), 'dubbel vakje');
    move(g, p, i % 2 ? { do: 'shoot', c: cs[0] } : { do: 'shoot', cs });
    if (!g.done) { const over = v.left - (cs.length - raak); assert.equal(g.turn, over ? p : 1 - p); assert.equal(view(g, g.turn).v.left, over || 5); }
    if (!g.done && g.turn !== p) assert.equal(g.log.at(-1).shots.filter(x => !x.hit).length, 5, 'vijf missers per beurt');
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

// Inzet, reacties en verloop
let s = await call('new', { type: 'zee', stake: '  de   afwas <b> ' }); let id = s.id; const G = () => s.games.find(x => x.id === id);
assert.deepEqual(G().stake, { m: 'de afwas <b>', by: 0, ok: null });
assert.equal((await call('stake', { id, ok: true })).error, 'rule', 'eigen inzet kun je niet zelf goedkeuren');
s = await call('stake', { id, ok: true, p: 1 }); assert.equal(G().stake.ok, true); assert.equal((await call('stake', { id, ok: false, p: 1 })).error, 'rule');
const v0 = G().ver; await call('move', { id, ver: v0, m: { do: 'place', ships: fleet() } }); s = await call('move', { id, ver: v0 + 1, p: 1, m: { do: 'place', ships: fleet() } });
let who = G().turn; for (let c = 0; !G().log.length; c++) s = await call('move', { id, ver: G().ver, p: who, m: { do: 'shoot', c } });
assert.equal(G().log.length, 1); assert.equal(G().log[0].n, 0); assert.ok(G().log[0].t);
const ver = G().ver, lang = '😂'.repeat(200);
s = await call('react', { id, n: 0, e: '😂', m: lang }); assert.deepEqual(G().log[0].r[0], { e: '😂', m: '😂'.repeat(80) }); assert.equal(G().ver, ver);
assert.equal((await call('react', { id, n: 7, e: '😂' })).error, 'rule');
const [zet, re] = await Promise.all([call('move', { id, ver, p: 1 - who, m: { do: 'shoot', c: 50 } }), call('react', { id, p: 1, n: 0, e: 'x', m: 'hoi' })]);
assert.ok(zet.ok && re.ok, 'reactie en zet tegelijk'); s = await call('state'); assert.deepEqual(G().log[0].r[1], { e: '', m: 'hoi' }); assert.equal(G().v.cur.length, 1);
s = await call('react', { id, n: 0 }); assert.equal(G().log[0].r[0], undefined);
s = await call('move', { id, ver: G().ver, m: { do: 'quit' } }); assert.equal(s.finished[0].stake, 'de afwas <b>');
assert.ok((await call('react', { id, n: 0, e: '👏' })).ok, 'reageren na het einde');
s = await call('new', { type: 'regen', stake: 'koken' }); id = s.id; s = await call('move', { id, ver: 1, m: { do: 'quit' } }); assert.equal(s.finished[0].stake, undefined, 'zonder akkoord geen inzet');
s = await call('new', { type: 'regen' }); id = s.id; const oud = st.M.get('game/' + id); delete oud.body.rev; delete oud.body.stake; oud.body.log = [{ p: 0, type: 'bust', kept: [], sum: 0 }]; oud.ver = 9;
s = await call('state'); assert.equal(G().ver, 9); assert.equal(G().log[0].n, 0); assert.ok((await call('move', { id, ver: 9, p: G().turn, m: { do: 'roll' } })).ok, 'lopend spel van voor de update');

// Herinnering: enkel op de beurt van de ander, één per uur, en enkel als er een melding vertrekt
s = await call('new', { type: 'regen' }); id = s.id; const D = () => st.M.get('game/' + id).body, w = 1 - D().turn, nudge = (p = w) => call('nudge', { id, p });
const echt = globalThis.fetch; let sent = [], status = 201; globalThis.fetch = async u => { sent.push(u); return new Response(null, { status }); };
assert.equal((await nudge()).error, 'nopush');
st.M.set('sub/t', { ver: 1, body: { p: 1 - w, sub: { endpoint: 'https://fcm.googleapis.com/x', keys: { p256dh: ua.getPublicKey('base64url'), auth: auth.toString('base64url') } } } });
assert.equal((await nudge()).error, 'soon', 'net gespeeld'); D().at -= 5 * 36e5;
assert.equal((await nudge(1 - w)).error, 'nopush', 'zelf aan de beurt, en de ander heeft geen meldingen');
st.M.set('sub/u', { ver: 1, body: { ...st.M.get('sub/t').body, p: w } }); assert.equal((await nudge(1 - w)).error, 'stale', 'zelf aan de beurt'); st.M.delete('sub/u');
status = 500; assert.equal((await nudge()).error, 'unsent'); assert.equal(D().nudge, undefined, 'mislukt telt niet'); status = 201; sent = [];
const rv = D().rev, dubbel = await Promise.all([nudge(), nudge()]); assert.deepEqual(dubbel.map(x => x.error ?? 'ok').sort(), ['ok', 'soon']); assert.equal(sent.length, 1);
assert.equal(D().rev, rv); const ok = dubbel.find(x => x.ok).game.remind; assert.equal(ok.ok, false); assert.ok(ok.last);
D().nudge -= 36e5; assert.ok((await nudge()).ok, 'na een uur mag het opnieuw');
s = await call('move', { id, ver: rv, p: 1 - w, m: { do: 'quit' } }); assert.equal(s.game.remind, null); assert.equal((await nudge()).error, 'stale');
globalThis.fetch = echt; console.log('herinnering ok');
// Lopend spel in de oude vorm met één schot gaat verder met vijf schoten
s = await call('new', { type: 'zee' }); id = s.id; Object.assign(D().opt, { mode: 'klassiek' }); D().s.left = 1; s = await call('state'); assert.equal(G().v.left, 5); assert.equal(G().opt.mode, 'salvo');
console.log('verzoeken ok');
