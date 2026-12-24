// node test/test.mjs
import assert from 'node:assert/strict'; import crypto from 'node:crypto'; import fs from 'node:fs';
import { create, move, needs, options, view, worms, handle, encrypt, FLEET, points, letters, pins, BAG } from '../server/index.ts'; import { memory } from './store.mjs';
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
// Radar: één keer, kost een schot, en enkel als hij aan staat
g = create('zee', {}, 0, '', 0); assert.equal(g.turn, 0); const vl = [5, 4, 3, 3, 2].map((n, i) => Array.from({ length: n }, (_, k) => i * 20 + k)); move(g, 0, { do: 'place', ships: vl }); assert.throws(() => move(g, 0, { do: 'radar', c: 11 })); move(g, 1, { do: 'place', ships: vl });
for (const c of [5, 10, 19, 95, 1.5, 'x']) assert.throws(() => move(g, 0, { do: 'radar', c })); move(g, 0, { do: 'radar', c: 14 }); assert.deepEqual(view(g, 0).v.mine.radar, { c: 14, found: [3, 4, 23] }); assert.equal(g.s.left, 4); assert.throws(() => move(g, 0, { do: 'radar', c: 55 }));
move(g, 0, { do: 'shoot', cs: [99, 98, 97, 96] }); assert.equal(g.turn, 1); assert.deepEqual([g.log[0].radar, g.log[0].found], [14, 3]); move(g, 1, { do: 'shoot', cs: [99, 98, 97, 96] }); move(g, 1, { do: 'radar', c: 55 }); assert.equal(g.turn, 0, 'radar als laatste schot'); assert.equal(g.log[1].radar, 55); assert.equal(g.s.scan, undefined);
g = create('zee', { radar: false }, 0); move(g, 0, { do: 'place', ships: vl }); move(g, 1, { do: 'place', ships: vl }); assert.throws(() => move(g, g.turn, { do: 'radar', c: 14 }));
console.log('zeeslag ok');

// Yahtzee
assert.deepEqual([[2,2,3,3,3],[1,2,3,4,6],[2,3,4,5,6],[4,4,4,4,1],[1,2,3,5,6]].map(d => ['fh', 'ks', 'gs', '3k', '4k', 'c', '4'].map(k => points(d, k))), [[25,0,0,13,0,13,0],[0,30,0,0,0,16,4],[0,30,40,0,0,20,4],[0,0,0,17,17,17,16],[0,0,0,0,0,17,0]]);
assert.equal(points([3,3,3,3,3], 'gs', { y: 50, 3: 9 }), 40); assert.equal(points([3,3,3,3,3], 'gs', { y: 50 }), 0);
for (let i = 0; i < 300; i++) {
  g = create('yahtzee', {}, 0); let n = 0; assert.throws(() => move(g, g.turn, { do: 'score', k: 'c' }), 'eerst gooien');
  while (!g.done) {
    const p = g.turn, s = g.s; assert.ok(++n < 200); move(g, p, { do: 'roll' }); const d = [...s.dice];
    if (i % 2) { move(g, p, { do: 'roll', hold: [0, 3] }); assert.deepEqual([s.dice[0], s.dice[3]], [d[0], d[3]]); move(g, p, { do: 'roll', hold: [] }); assert.throws(() => move(g, p, { do: 'roll' })); }
    const o = view(g, p).v.options, k = pick(Object.keys(o)); move(g, p, { do: 'score', k }); assert.equal(g.log.at(-1).pts, o[k]);
  }
  assert.equal(g.log.length, 26); const v = view(g, 0).v; assert.deepEqual(g.sum.score, v.sum.map(x => x.total)); assert.equal(g.sum.w, v.sum[0].total === v.sum[1].total ? -1 : +(v.sum[1].total > v.sum[0].total));
}
g = create('yahtzee', {}, 0); g.turn = 0; g.s.sheets[0] = { y: 50 }; g.s.dice = [2,2,2,2,2]; g.s.left = 0; move(g, 0, { do: 'score', k: '2' }); assert.equal(g.s.extra[0], 100); assert.equal(view(g, 0).v.sum[0].total, 160);
g = create('yahtzee', { turns: 6 }, 0); while (!g.done) { move(g, g.turn, { do: 'roll' }); move(g, g.turn, { do: 'score', k: Object.keys(view(g, 0).v.options)[0] }); } assert.equal(g.log.length, 12); assert.equal(g.sum.kort, true);
console.log('yahtzee ok');

// Woordraadsel en Mastermind
assert.equal(letters('banen', 'naald'), 'ygxxx'); assert.equal(letters('appel', 'papel'), 'yyggg'); assert.equal(letters('lente', 'eerst'), 'ygxxy'); assert.equal(letters('kabel', 'lllll'), 'xxxxg');
assert.equal(pins('0012', '0100'), 'gyy'); assert.equal(pins('0123', '3210'), 'yyyy'); assert.equal(pins('1111', '1112'), 'ggg');
const dict = new Proxy({}, { get: (t, l) => t[l] ??= '\n' + fs.readFileSync(new URL(`../woorden/${l}.txt`, import.meta.url), 'utf8').replace(/\r/g, '') });
g = create('raadsel', {}, 0); assert.deepEqual(needs(g), [0, 1]); assert.throws(() => move(g, 0, { do: 'set', v: 'qqqqq' }, dict)); move(g, 0, { do: 'set', v: 'kabel' }, dict); assert.deepEqual(needs(g), [1]);
assert.throws(() => move(g, 0, { do: 'guess', v: 'lente' }, dict)); assert.equal(JSON.stringify(view(g, 1)).includes('kabel'), false); move(g, 1, { do: 'set', v: 'lente' }, dict); assert.deepEqual(needs(g), [0, 1]);
move(g, 0, { do: 'guess', v: 'eerst' }, dict); assert.equal(JSON.stringify(view(g, 0)).includes('lente'), false, 'woord lekt'); assert.equal(g.log.length, 0);
move(g, 0, { do: 'guess', v: 'lente' }, dict); assert.deepEqual(needs(g), [1]); assert.equal(JSON.stringify(view(g, 1)).includes('lente'), true, 'eigen woord zichtbaar');
for (let i = 0; i < 6; i++) { assert.equal(view(g, 1).v.answer, null); move(g, 1, { do: 'guess', v: 'boter' }, dict); } assert.ok(g.done); assert.equal(g.sum.w, 0); assert.deepEqual(g.sum.score, [2, 7]); assert.equal(view(g, 1).v.answer, 'kabel');
g = create('master', {}, 0); move(g, 1, { do: 'set', v: '0011' }); move(g, 0, { do: 'set', v: '5555' }); assert.throws(() => move(g, 0, { do: 'guess', v: '0016' })); move(g, 1, { do: 'guess', v: '5555' }); move(g, 0, { do: 'guess', v: '0011' }); assert.ok(g.done); assert.equal(g.sum.w, -1);
g = create('raadsel', { len: 7 }, 0); assert.throws(() => move(g, 0, { do: 'set', v: 'kabel' }, dict)); move(g, 0, { do: 'set', v: 'fietsen' }, dict); move(g, 1, { do: 'set', v: 'dansers' }, dict);
move(g, 0, { do: 'guess', v: 'dansers' }, dict); move(g, 1, { do: 'guess', v: 'dansers' }, dict); assert.equal(g.done, false); move(g, 1, { do: 'guess', v: 'fietsen' }, dict); assert.ok(g.done); assert.deepEqual([g.sum.w, g.sum.len], [0, 7]); assert.equal(create('raadsel', { len: 9 }, 0).opt.len, 5);
console.log('raadsel en mastermind ok');

// Scrabble
const src = n => fs.readFileSync(new URL('../' + n, import.meta.url), 'utf8').replace(/\r/g, '').match(/\/\/ <lay>\n([\s\S]*?)\/\/ <\/lay>/)[1]; assert.equal(src('index.html'), src('server/index.ts'), 'puntentelling in app en server gelijk');
const lay = new Function(src('server/index.ts') + 'return lay')(), leeg = '.'.repeat(225), T = (w, i, d = 1) => [...w].map((l, j) => ({ i: i + j * d, l })), put = (b, t) => { b = [...b]; t.forEach(x => { b[x.i] = x.l; }); return b.join(''); };
assert.equal(BAG.length, 102); assert.equal(lay(leeg, T('kat', 0)), null); assert.equal(lay(leeg, T('k', 112)), null); assert.deepEqual(lay(leeg, T('kat', 111)), { words: ['kat'], pts: 12 });
const b1 = put(leeg, T('kat', 111)); assert.deepEqual(lay(b1, T('en', 114)), { words: ['katen'], pts: 8 }); assert.equal(lay(b1, T('en', 0)), null); assert.equal(lay(b1, T('en', 115)), null, 'gat');
assert.deepEqual(lay(b1, T('s', 114)).words, ['kats']); assert.deepEqual(lay(b1, [{ i: 97, l: 'l' }, { i: 127, l: 's' }]), { words: ['las'], pts: 6 }); assert.equal(lay(b1, [{ i: 114, l: 'e' }, { i: 116, l: 'n' }]), null);
assert.deepEqual(lay(b1, T('en', 126)).words, ['en', 'ke', 'an']); assert.equal(lay(b1, [{ i: 119, l: 'a' }, { i: 120, l: 'b' }]), null, 'niet over de rand');
assert.equal(lay(leeg, T('gelopen', 108)).pts, (3 + 1 + 3 + 1 + 3 + 1 + 1 + 3) * 2 + 50); assert.equal(lay(leeg, [{ i: 112, l: 'q', b: true }, { i: 113, l: 'a' }]).pts, 2);
g = create('scrabble', {}, 0); g.turn = 0; g.s.racks = [[...'kat?een'], [...'zzzzzzz']]; const bag0 = g.s.bag.length;
assert.throws(() => move(g, 0, { do: 'lay', t: T('kaz', 111) }, dict)); assert.throws(() => move(g, 0, { do: 'lay', t: T('tak', 0) }, dict)); assert.throws(() => move(g, 0, { do: 'lay', t: T('kta', 111) }, dict), e => e.error === 'word' && e.word === 'kta');
move(g, 0, { do: 'lay', t: [...T('kat', 111), { i: 114, l: 's', b: true }].slice(0, 3) }, dict); assert.equal(g.s.racks[0].length, 7); assert.equal(g.s.bag.length, bag0 - 3); assert.equal(JSON.stringify(view(g, 0)).includes('zzz'), false); assert.equal(JSON.stringify(view(g, 0).v).includes('"z","z"'), false, 'letters lekken');
move(g, 1, { do: 'swap', l: ['z', 'z'] }); assert.equal(g.s.racks[1].length, 7); assert.equal(g.s.bag.length, bag0 - 3); move(g, 0, { do: 'pass' }); move(g, 1, { do: 'pass' }); assert.equal(g.done, false); move(g, 0, { do: 'pass' }); assert.ok(g.done);
g = create('scrabble', {}, 0); g.turn = 0; g.s.bag = []; g.s.racks = [[...'kat'], [...'qe']]; assert.throws(() => move(g, 0, { do: 'swap', l: ['k'] })); move(g, 0, { do: 'lay', t: T('kat', 111) }, dict); assert.ok(g.done); assert.deepEqual(g.sum.score, [23, -11]); assert.equal(g.sum.w, 0);
// Volledige spellen met een eenvoudige speler: alle letters blijven in omloop
const kort = 'aeiourstnld'.split('').flatMap(l => dict[l].split('\n').filter(w => w.length > 1 && w.length < 5));
for (let i = 0; i < 4; i++) {
  g = create('scrabble', {}, 0); let n = 0;
  while (!g.done) {
    assert.ok(++n < 200); const p = g.turn, s = g.s; let ok = false;
    for (let k = 0; k < 60000 && !ok; k++) {
      const w = pick(kort), d = pick([1, 15]), at = s.board[112] === '.' ? 112 : Math.floor(Math.random() * 225); if (d === 1 ? at % 15 + w.length > 15 : at + 15 * (w.length - 1) > 224) continue;
      const cells = T(w, at, d); if (cells.some(x => s.board[x.i] !== '.' && s.board[x.i].toLowerCase() !== x.l)) continue;
      const rack = [...s.racks[p]], t = cells.filter(x => s.board[x.i] === '.').map(x => { const j = rack.indexOf(x.l), q = j < 0 ? rack.indexOf('?') : j; if (q < 0) return null; rack.splice(q, 1); return { ...x, b: j < 0 }; });
      if (!t.length || t.includes(null)) continue; const pts = lay(s.board, t)?.pts, voor = s.score[p]; try { move(g, p, { do: 'lay', t }, dict); ok = true; if (!g.done) assert.equal(s.score[p], voor + pts); } catch (e) { if (!e.error) throw e; }
    }
    if (!ok) move(g, p, s.bag.length >= 7 ? { do: 'swap', l: s.racks[p].slice(0, 3) } : { do: 'pass' });
    assert.equal(s.bag.length + s.racks.flat().length + [...s.board].filter(c => c !== '.').length, 102);
  }
  console.log('scrabble ok,', g.sum.score.join('-'), 'in', g.log.length, 'beurten, zak', g.s.bag.length);
}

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
assert.deepEqual((await call('words', { words: ['kat', 'zzz', 'is'] })).known, [true, false, true]); assert.equal((await call('words', { words: ['KAT'] })).error, 'rule');
// De verliezer begint het volgende spel van dezelfde soort
for (const w of [0, 1, 0, 1, 1]) { s = await call('new', { type: 'scrabble' }); id = s.id; await call('move', { id, ver: 1, p: 1 - w, m: { do: 'quit' } }); await new Promise(r => setTimeout(r, 3)); s = await call('new', { type: 'scrabble' }); id = s.id; assert.equal(G().turn, 1 - w); await call('move', { id, ver: 1, p: 1 - w, m: { do: 'quit' } }); await new Promise(r => setTimeout(r, 3)); }
// Woorden worden vanzelf geladen, en een fout woord komt met naam terug
s = await call('new', { type: 'raadsel' }); id = s.id; assert.deepEqual(await call('move', { id, ver: 1, m: { do: 'set', v: 'zzzzz' } }), { ok: false, error: 'word', word: 'zzzzz' }); s = await call('move', { id, ver: 1, m: { do: 'set', v: 'kabel' } }); assert.equal(G().v.code, 'kabel');
s = await call('move', { id, ver: 2, p: 1, m: { do: 'set', v: 'lente' } }); assert.equal(s.ok, true); assert.equal(G().ver, 3);
const raad = (p, n) => call('move', { id, ver: 3, p, m: { do: 'guess', v: 'boter', n } }); assert.deepEqual((await Promise.all([raad(0, 0), raad(1, 0), raad(1, 0)])).map(x => x.error ?? 'ok'), ['ok', 'ok', 'stale'], 'tegelijk raden mag, dubbeltik niet');
console.log('verzoeken ok');
// Spelerwissels per toestel
{ const m = memory(), c = (a, x) => handle(m, { a, key: 'test-sleutel', p: 0, ...x }, 'x', x => x), A = { id: crypto.randomUUID(), n: 0, kind: 'Android' }, B = { id: crypto.randomUUID(), n: 0, kind: '<b>' };
  await c('names', { names: ['Aa', 'Bb'] }); const g = (await c('new', { type: 'zee' })).id, st = (p, n, d = A, x) => c('state', { p, dev: { ...d, n }, ...x }), L = async () => (await c('switches', { dev: A })).log;
  await st(0, 0); await st(0, 0); await new Promise(r => setTimeout(r, 3)); await st(1, 0, B); let l = await L(); assert.equal(l.length, 2); assert.ok(l.every(x => x.from === null));
  assert.deepEqual(l.map(x => [x.kind, x.nr, x.self]).sort((a, b) => a[1] - b[1]), [['Android', 1, true], ['Toestel', 2, false]]);
  await new Promise(r => setTimeout(r, 3)); await Promise.all([st(1, 1), st(1, 1)]); l = await L(); assert.equal(l.length, 3, 'een wissel telt één keer');
  assert.deepEqual([l[0].from, l[0].to, l[0].games], [0, 1, [{ id: g, type: 'zee' }]]);
  await st(1, 1, A, { g }); assert.equal((await L())[0].games[0].open, true, 'geopend na de wissel');
  await st(0, 0); assert.equal((await L()).length, 3, 'trage oude aanvraag'); await new Promise(r => setTimeout(r, 3));
  await st(1, 3); l = await L(); assert.deepEqual(l.slice(0, 2).map(x => [x.from, x.to]), [[0, 1], [1, 0]], 'gemiste wissels komen erbij');
  await st(0, 3); assert.equal((await L()).length, 6, 'andere speler zonder teller'); assert.ok((await c('state', { dev: { id: 'x', n: 1 } })).ok); assert.ok((await c('state', { p: null, dev: A })).ok);
  console.log('wissels ok'); }
