// Jij Bent: server (Supabase Edge Function). Gooit de dobbelstenen, bewaakt de regels,
// houdt de schepen van de tegenspeler geheim en verstuurt de pushmeldingen. Geen externe pakketten.
const SITE = 'https://samski7.github.io/jij-bent/';

/* ---------- hulpjes ---------- */
const rnd = n => { const a = new Uint32Array(1), max = 2 ** 32 - 2 ** 32 % n; do crypto.getRandomValues(a); while (a[0] >= max); return a[0] % n; };
const other = p => 1 - p;
const no = (error = 'rule') => { throw { error }; };
const enc = new TextEncoder();
const b64 = u => btoa(String.fromCharCode(...new Uint8Array(u))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const unb64 = s => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0));
const cat = (...a) => { const r = new Uint8Array(a.reduce((n, x) => n + x.length, 0)); let o = 0; for (const x of a) { r.set(x, o); o += x.length; } return r; };
const sha = async s => b64(await crypto.subtle.digest('SHA-256', enc.encode(s))).slice(0, 32);

/* ---------- regenwormen: zijde 6 is de worm, die 5 punten telt ---------- */
export const worms = t => Math.floor((t - 21) / 4) + 1;
const total = kept => kept.reduce((s, k) => s + Math.min(k.f, 5) * k.n, 0);
const score = tiles => tiles.reduce((s, t) => s + worms(t), 0);
export function options(s, p) {
  const sum = total(s.kept), r = [];
  if (s.roll || sum < 21 || !s.kept.some(k => k.f === 6)) return r;
  if (s.tiles[other(p)].at(-1) === sum) r.push({ from: 'opp', tile: sum });
  const t = s.table.filter(x => x <= sum).at(-1);
  if (t) r.push({ from: 'table', tile: t });
  return r;
}
const regen = {
  start: g => { g.s = { table: Array.from({ length: 16 }, (_, i) => 21 + i), gone: [], tiles: [[], []], kept: [], roll: null }; },
  needs: g => [g.turn],
  view: g => ({ ...g.s, sum: total(g.s.kept), options: options(g.s, g.turn), score: g.s.tiles.map(score) }),
  move(g, p, m) {
    const s = g.s, left = 8 - s.kept.reduce((n, k) => n + k.n, 0);
    const end = e => {
      g.log.push({ p, kept: s.kept, sum: total(s.kept), ...e });
      s.kept = []; s.roll = null; g.turn = other(p);
      if (s.table.length) return;
      const [a, b] = s.tiles.map(score), top = s.tiles.map(t => Math.max(0, ...t));
      finish(g, a !== b ? (a > b ? 0 : 1) : top[0] !== top[1] ? (top[0] > top[1] ? 0 : 1) : -1, [a, b]);
    };
    const bust = () => {
      const roll = s.roll, back = s.tiles[p].pop() ?? null;
      if (back) s.table = [...s.table, back].sort((a, b) => a - b);
      let gone = null;
      if (s.table.at(-1) !== back) { gone = s.table.pop(); s.gone.push(gone); }
      end({ type: 'bust', roll, back, gone });
    };
    if (m.do === 'roll') {
      if (s.roll || !left) no();
      s.roll = Array.from({ length: left }, () => rnd(6) + 1);
      if (s.roll.every(d => s.kept.some(k => k.f === d))) bust();
    } else if (m.do === 'keep') {
      const n = s.roll?.filter(d => d === m.f).length;
      if (!n || s.kept.some(k => k.f === m.f)) no();
      s.kept.push({ f: m.f, n }); s.roll = null;
      if (n === left && !options(s, p).length) bust();
    } else if (m.do === 'take') {
      const o = options(s, p).find(o => o.from === m.from) ?? no();
      if (o.from === 'opp') s.tiles[other(p)].pop(); else s.table = s.table.filter(t => t !== o.tile);
      s.tiles[p].push(o.tile);
      end({ type: o.from === 'opp' ? 'steal' : 'take', tile: o.tile });
    } else no();
  },
  text: (g, p, n) => { const l = g.log.at(-1);
    return l?.type === 'steal' ? `${n} heeft je tegel ${l.tile} gepikt!` : l?.type === 'take' ? `${n} nam tegel ${l.tile}.` : `${n} had pech en pakte niets.`; },
};

/* ---------- zeeslag: vakje = rij * 10 + kolom ---------- */
export const FLEET = [5, 4, 3, 3, 2];
export const SALVO = 5;
function fleetOk(ships) {
  if (!Array.isArray(ships) || ships.length !== FLEET.length) return false;
  const seen = new Set();
  return ships.every((c, i) => {
    if (!Array.isArray(c) || c.length !== FLEET[i] || !c.every(x => Number.isInteger(x) && x >= 0 && x < 100)) return false;
    const step = c[1] - c[0];
    if (step !== 1 && step !== 10) return false;
    if (c.some((x, j) => j && x - c[j - 1] !== step) || (step === 1 && Math.floor(c[0] / 10) !== Math.floor(c.at(-1) / 10))) return false;
    return c.every(x => !seen.has(x) && seen.add(x));
  });
}
const sunk = (g, p) => (g.s.ships[p] ?? []).filter(c => c.every(x => g.s.shots[other(p)].includes(x)));
const zee = {
  start(g) { g.s = { ships: [null, null], shots: [[], []], cur: [], left: SALVO, radar: [null, null] }; },
  free: (g, p, m) => m?.do === 'place',
  needs: g => g.s.ships.includes(null) ? [0, 1].filter(p => !g.s.ships[p]) : [g.turn],
  view(g, p) {
    const s = g.s, o = other(p), hits = q => s.shots[q].filter(c => s.ships[other(q)].some(x => x.includes(c)));
    return { placed: s.ships.map(Boolean), ships: s.ships[p], cur: s.cur, left: s.left,
      mine: { shots: s.shots[p], hits: hits(p), sunk: sunk(g, o), radar: s.radar?.[p] ?? null }, theirs: { shots: s.shots[o], hits: hits(o), sunk: sunk(g, p), radar: s.radar?.[o] ?? null },
      fleet: g.done ? s.ships[o] : null };
  },
  move(g, p, m) {
    const s = g.s, o = other(p);
    const end = () => { g.log.push({ p, shots: s.cur, ...(s.scan === undefined ? {} : { radar: s.scan, found: s.radar[p].found.length }) }); s.cur = []; delete s.scan; s.left = SALVO; g.turn = o; };
    if (m.do === 'place') {
      if (s.ships[p] || !fleetOk(m.ships)) no();
      s.ships[p] = m.ships;
    } else if (m.do === 'shoot') {
      // Eén of meer vakjes tegelijk. Enkel een misser kost een schot.
      const cs = Array.isArray(m.cs) ? m.cs : [m.c];
      if (s.ships.includes(null) || !cs.length || cs.length > s.left || new Set(cs).size < cs.length || cs.some(c => !Number.isInteger(c) || c < 0 || c > 99 || s.shots[p].includes(c))) no();
      let won = false;
      for (const c of cs) {
        s.shots[p].push(c);
        const ship = s.ships[o].find(x => x.includes(c)), dead = !!ship && sunk(g, o).includes(ship);
        s.cur.push({ c, hit: !!ship, sunk: dead ? ship.length : 0 });
        if (!ship) s.left--;
        if (won = sunk(g, o).length === FLEET.length) break;
      }
      if (won || !s.left) {
        end(); if (won) finish(g, p, [sunk(g, 1).length, sunk(g, 0).length], { shots: s.shots[p].length });
      }
    } else if (m.do === 'radar') {
      // Eén keer per spel: toont de schepen in een vak van 3 op 3 en kost een schot.
      const r = Math.floor(m.c / 10), k = m.c % 10;
      if (!g.opt.radar || s.radar[p] || s.ships.includes(null) || !Number.isInteger(m.c) || r < 1 || r > 8 || k < 1 || k > 8) no();
      const all = s.ships[o].flat(), cells = [-11, -10, -9, -1, 0, 1, 9, 10, 11].map(d => m.c + d);
      s.radar[p] = { c: m.c, found: cells.filter(c => all.includes(c)) }; s.scan = m.c;
      if (!--s.left) end();
    } else no();
  },
  text(g, p, n) {
    const l = g.log.at(-1); if (!l) return `${n} heeft de vloot klaar.`;
    if (!l.shots.length) return `${n} gebruikte de radar.`;
    const h = l.shots.filter(x => x.hit).length, d = l.shots.filter(x => x.sunk).length;
    return d ? `${n} heeft ${d === 1 ? 'een schip' : d + ' schepen'} van je gezonken!` : h ? `${n} raakte je ${h} keer.` : `${n} schoot in het water.`;
  },
};

/* ---------- yahtzee ---------- */
export const CATS = ['1', '2', '3', '4', '5', '6', '3k', '4k', 'fh', 'ks', 'gs', 'y', 'c'];
const plus = a => a.reduce((x, y) => x + y, 0);
export function points(d, k, sheet = {}) {
  const n = [1, 2, 3, 4, 5, 6].map(f => d.filter(x => x === f).length), top = Math.max(...n), run = n.map(x => x ? 1 : 0).join('');
  // Joker: een tweede Yahtzee, als het vak van dat cijfer al vol is.
  const joker = top === 5 && sheet.y !== undefined && sheet[d[0]] !== undefined;
  if (k >= '1' && k <= '6' && k.length === 1) return n[k - 1] * k;
  if (k === '3k') return top >= 3 ? plus(d) : 0;
  if (k === '4k') return top >= 4 ? plus(d) : 0;
  if (k === 'fh') return joker || (n.includes(3) && n.includes(2)) ? 25 : 0;
  if (k === 'ks') return joker || run.includes('1111') ? 30 : 0;
  if (k === 'gs') return joker || run.includes('11111') ? 40 : 0;
  if (k === 'y') return top === 5 ? 50 : 0;
  return plus(d);
}
const tally = (sheet, extra) => { const top = plus([1, 2, 3, 4, 5, 6].map(f => sheet[f] ?? 0)); return { top, bonus: top >= 63 ? 35 : 0, extra, total: plus(Object.values(sheet)) + (top >= 63 ? 35 : 0) + extra }; };
const yahtzee = {
  start: g => { g.s = { sheets: [{}, {}], extra: [0, 0], dice: null, left: 3 }; },
  needs: g => [g.turn],
  view: g => ({ ...g.s, sum: [0, 1].map(p => tally(g.s.sheets[p], g.s.extra[p])),
    options: g.s.dice && Object.fromEntries(CATS.filter(k => g.s.sheets[g.turn][k] === undefined).map(k => [k, points(g.s.dice, k, g.s.sheets[g.turn])])) }),
  move(g, p, m) {
    const s = g.s, sh = s.sheets[p];
    if (m.do === 'roll') {
      const hold = s.dice ? m.hold ?? [] : [];
      if (!s.left || !Array.isArray(hold) || hold.length > 4 || hold.some(i => !Number.isInteger(i) || i < 0 || i > 4)) no();
      s.dice = Array.from({ length: 5 }, (_, i) => hold.includes(i) ? s.dice[i] : rnd(6) + 1); s.left--;
    } else if (m.do === 'score') {
      if (!s.dice || !CATS.includes(m.k) || sh[m.k] !== undefined) no();
      const pts = points(s.dice, m.k, sh), extra = sh.y === 50 && s.dice.every(d => d === s.dice[0]) ? 100 : 0;
      sh[m.k] = pts; s.extra[p] += extra;
      g.log.push({ p, k: m.k, pts, dice: s.dice, extra }); s.dice = null; s.left = 3; g.turn = other(p);
      if (s.sheets.every(x => Object.keys(x).length >= (g.opt.turns ?? 13))) { const t = [0, 1].map(q => tally(s.sheets[q], s.extra[q]).total); finish(g, best(t), t, g.opt.turns === 6 ? { kort: true } : {}); }
    } else no();
  },
  text: (g, p, n) => { const l = g.log.at(-1); return l ? `${n} scoorde ${l.pts + l.extra} punten.` : ''; },
};
const best = t => t[0] === t[1] ? -1 : t[0] > t[1] ? 0 : 1;

/* ---------- woorden: per beginletter één bestand, enkel geladen als het nodig is ---------- */
function known(dict, words) {
  const need = [...new Set(words.map(w => w[0]))].filter(l => dict?.[l] === undefined);
  if (need.length) throw { need };
  const bad = words.find(w => !dict[w[0]].includes('\n' + w + '\n'));
  if (bad) throw { error: 'word', word: bad };
}

/* ---------- woordraadsel en mastermind: elk een geheim, en elk kraakt op eigen tempo dat van de ander ---------- */
export function letters(code, g) {
  const r = [...g].map((c, i) => c === code[i] ? 'g' : 'x'), rest = [...code].filter((c, i) => r[i] !== 'g');
  [...g].forEach((c, i) => { const j = r[i] === 'g' ? -1 : rest.indexOf(c); if (j >= 0) { r[i] = 'y'; rest.splice(j, 1); } });
  return r.join('');
}
export const pins = (code, g) => { const r = letters(code, g); return 'g'.repeat(r.split('g').length - 1) + 'y'.repeat(r.split('y').length - 1); };
const kraak = ({ max, size, chars, judge, what }) => {
  const solved = (g, p) => g.s.tries[p].at(-1)?.r === 'g'.repeat(size(g)), ready = (g, p) => solved(g, p) || g.s.tries[p].length === max;
  return {
    start: g => { g.s = { code: [null, null], tries: [[], []] }; },
    // Jullie spelen los van elkaar, dus een zet van de ander mag de jouwe niet weigeren. n houdt een dubbeltik tegen.
    free: (g, p, m) => m?.do === 'set' || m?.n === g.s.tries[p].length,
    needs: g => g.s.code.includes(null) ? [0, 1].filter(p => !g.s.code[p]) : [0, 1].filter(p => !ready(g, p)),
    view: (g, p) => ({ set: g.s.code.map(Boolean), code: g.s.code[p], mine: g.s.tries[p], theirs: g.s.tries[other(p)], solved: [0, 1].map(q => solved(g, q)), max, answer: g.done || ready(g, p) ? g.s.code[other(p)] : null }),
    move(g, p, m, dict) {
      const s = g.s, o = other(p);
      if (typeof m.v !== 'string' || m.v.length !== size(g) || !chars.test(m.v)) no();
      if (what === 'woord') known(dict, [m.v]);
      if (m.do === 'set') { if (s.code[p]) no(); s.code[p] = m.v; return; }
      if (m.do !== 'guess' || s.code.includes(null)) no();
      s.tries[p].push({ g: m.v, r: judge(s.code[o], m.v) });
      if (!ready(g, p)) return;
      g.log.push({ p, tries: s.tries[p].length, ok: solved(g, p), code: s.code[o] });
      if (ready(g, o)) { const t = [0, 1].map(q => solved(g, q) ? s.tries[q].length : max + 1); finish(g, best(t.map(x => -x)), t, what === 'woord' ? { len: size(g) } : {}); }
    },
    text: (g, p, n) => { const l = g.log.at(-1); return !l ? `${n} koos een ${what}. Je kunt beginnen raden.` : l.ok ? `${n} raadde je ${what} in ${l.tries} ${l.tries === 1 ? 'beurt' : 'beurten'}.` : `${n} kon je ${what} niet raden.`; },
  };
};
const raadsel = kraak({ max: 6, size: g => g.opt.len ?? 5, chars: /^[a-z]+$/, judge: letters, what: 'woord' });
const master = kraak({ max: 10, size: () => 4, chars: /^[0-5]+$/, judge: pins, what: 'code' });

/* ---------- scrabble: bord van 225 tekens, '.' is leeg en een hoofdletter is een blanco ---------- */
export const BAG = 'eeeeeeeeeeeeeeeeeennnnnnnnnnaaaaaaooooooiiiidddddrrrrrsssssttttt' + 'gggkkklllmmmbbppuuuffhhjjvvzzccwwxyq??';
// lay staat letterlijk hetzelfde in index.html, zodat de app de punten vooraf kan tonen. De test bewaakt dat.
// <lay>
const VAL={a:1,b:3,c:5,d:2,e:1,f:4,g:3,h:4,i:1,j:4,k:3,l:3,m:3,n:1,o:1,p:3,q:10,r:2,s:2,t:2,u:4,v:4,w:5,x:8,y:8,z:4};
const PREM=(a=>a.join('')+'T..d...D...d..T'+[...a].reverse().join(''))(['T..d...T...d..T','.D...t...t...D.','..D...d.d...D..','d..D...d...D..d','....D.....D....','.t...t...t...t.','..d...d.d...d..']);
function lay(bd,t){
  const at={},old=(r,c)=>r<0||c<0||r>14||c>14||bd[r*15+c]==='.'?'':bd[r*15+c],get=(r,c)=>{const n=r<0||c<0||r>14||c>14?null:at[r*15+c];return n?(n.b?n.l.toUpperCase():n.l):old(r,c)};
  for(const x of t){if(!Number.isInteger(x.i)||x.i<0||x.i>224||bd[x.i]!=='.'||at[x.i])return null;at[x.i]=x}
  if(!t.length)return null;
  const R=i=>Math.floor(i/15),C=i=>i%15,row=t.every(x=>R(x.i)===R(t[0].i)),col=t.every(x=>C(x.i)===C(t[0].i));if(!row&&!col)return null;
  const word=(i,dr,dc)=>{let r=R(i),c=C(i),w='',s=0,m=1,n=0,ch;while(get(r-dr,c-dc)){r-=dr;c-=dc}
    for(;ch=get(r,c);r+=dr,c+=dc){const q=at[r*15+c]?(n++,PREM[r*15+c]):'.';s+=(VAL[ch]||0)*(q==='t'?3:q==='d'?2:1);m*=q==='T'?3:q==='D'?2:1;w+=ch}
    return{w:w.toLowerCase(),s:s*m,n}};
  const main=word(t[0].i,row?0:1,row?1:0);if(main.n<t.length)return null;
  if(/^\.+$/.test(bd)?!at[112]||t.length<2:!t.some(x=>old(R(x.i)-1,C(x.i))||old(R(x.i)+1,C(x.i))||old(R(x.i),C(x.i)-1)||old(R(x.i),C(x.i)+1)))return null;
  const words=[main,...t.map(x=>word(x.i,row?1:0,row?0:1))].filter(x=>x.w.length>1);
  return{words:words.map(x=>x.w),pts:words.reduce((a,x)=>a+x.s,0)+(t.length===7?50:0)};
}
// </lay>
const scrabble = {
  start(g) {
    const bag = [...BAG]; for (let i = bag.length - 1; i > 0; i--) { const j = rnd(i + 1); [bag[i], bag[j]] = [bag[j], bag[i]]; }
    g.s = { board: '.'.repeat(225), racks: [bag.splice(-7), bag.splice(-7)], bag, score: [0, 0], zero: 0 };
  },
  needs: g => [g.turn],
  view: (g, p) => ({ board: g.s.board, rack: g.s.racks[p], count: g.s.racks.map(r => r.length), bag: g.s.bag.length, score: g.s.score, rest: g.done ? g.s.racks : null }),
  move(g, p, m, dict) {
    const s = g.s, o = other(p), rack = [...s.racks[p]], take = l => { const i = rack.indexOf(l); if (i < 0) no(); rack.splice(i, 1); };
    if (m.do === 'lay') {
      if (!Array.isArray(m.t) || m.t.length > 7) no();
      const t = m.t.map(x => ({ i: x?.i, l: /^[a-z]$/.test(x?.l) ? x.l : no(), b: !!x.b }));
      t.forEach(x => take(x.b ? '?' : x.l));
      const r = lay(s.board, t) ?? no('lay'); known(dict, r.words);
      const b = [...s.board]; t.forEach(x => { b[x.i] = x.b ? x.l.toUpperCase() : x.l; });
      s.board = b.join(''); s.score[p] += r.pts; s.zero = 0;
      s.racks[p] = [...rack, ...s.bag.splice(-t.length)];
      g.log.push({ p, type: 'lay', words: r.words, pts: r.pts, cells: t.map(x => x.i) });
    } else if (m.do === 'swap') {
      if (!Array.isArray(m.l) || !m.l.length || m.l.length > 7 || s.bag.length < 7) no();
      m.l.forEach(take); const nieuw = s.bag.splice(-m.l.length);
      for (const l of m.l) s.bag.splice(rnd(s.bag.length + 1), 0, l);
      s.racks[p] = [...rack, ...nieuw]; s.zero++; g.log.push({ p, type: 'swap', count: m.l.length });
    } else if (m.do === 'pass') { s.zero++; g.log.push({ p, type: 'pass' }); }
    else no();
    g.turn = o;
    const done = () => { const t = g.log.filter(l => l.type === 'lay').reduce((a, l) => l.pts > (a?.pts ?? -1) ? l : a, null); finish(g, best(s.score), [...s.score], t ? { top: { p: t.p, w: t.words[0], pts: t.pts } } : {}); };
    const rest = s.racks.map(r => plus(r.map(l => VAL[l] || 0)));
    if (!s.racks[p].length && !s.bag.length) { s.score[p] += rest[o]; s.score[o] -= rest[o]; done(); }
    else if (s.zero >= 4) { s.score = s.score.map((x, q) => x - rest[q]); done(); }
  },
  text: (g, p, n) => { const l = g.log.at(-1); return l?.type === 'lay' ? `${n} legde ${l.words[0].toUpperCase()} voor ${l.pts} punten.` : l?.type === 'swap' ? `${n} ruilde letters.` : `${n} paste.`; },
};

const GAMES = { regen, zee, yahtzee, scrabble, raadsel, master }, LABEL = { regen: 'Regenwormen', zee: 'Zeeslag', yahtzee: 'Yahtzee', scrabble: 'Scrabble', raadsel: 'Woordraadsel', master: 'Mastermind' };
const BEGIN = { zee: 'Zet je schepen klaar.', raadsel: 'Kies een woord.', master: 'Kies een code.' };
const finish = (g, w, sc, extra) => { g.done = true; g.sum = { type: g.type, w, score: sc, t: Date.now(), ...extra, ...(g.stake?.ok ? { stake: g.stake.m } : {}) }; };
const line = (m, n) => [...String(m ?? '').replace(/\s+/g, ' ').trim()].slice(0, n).join('');
export const EMOJI = ['😂', '😱', '😡', '👏', '❤️', '🍀'];
const OPT = { zee: o => ({ mode: 'salvo', radar: o?.radar !== false }), yahtzee: o => ({ turns: o?.turns === 6 ? 6 : 13 }), raadsel: o => ({ len: [6, 7].includes(o?.len) ? o.len : 5 }) };
export function create(type, opt, by, stake, first) {
  if (!Object.hasOwn(GAMES, type)) no();
  const g = { type, opt: OPT[type]?.(opt) ?? {}, turn: first ?? rnd(2), by, rev: 1, stake: line(stake, 60) ? { m: line(stake, 60), by, ok: null } : null, done: false, log: [], created: Date.now(), at: Date.now() };
  GAMES[type].start(g); return g;
}
// Elke beurt krijgt een vast nummer (voor reacties); rev telt enkel zetten, zodat een reactie de zet van de ander nooit blokkeert.
const norm = d => { const g = d.body; g.rev ??= d.ver; g.log.forEach((l, i) => { l.n ??= i; });
  if (g.opt?.mode === 'klassiek') { g.opt.mode = 'salvo'; g.s.left = SALVO; } // oude spelvorm met één schot
  return d; };
export const needs = g => g.done ? [] : GAMES[g.type].needs(g);
export function move(g, p, m, dict) {
  if (g.done) no();
  if (m?.do === 'quit') { finish(g, other(p), null); g.sum.quit = true; }
  else { if (!m || !needs(g).includes(p)) no(); GAMES[g.type].move(g, p, m, dict); }
  g.log.forEach((l, i) => { if (l.n === undefined) { l.n = i ? g.log[i - 1].n + 1 : 0; l.t = Date.now(); } });
  g.log = g.log.slice(-120); g.at = Date.now(); g.rev = (g.rev ?? 1) + 1;
}
// Reactie op een beurt: één per speler, een lege reactie haalt ze weg.
export function react(g, p, b) {
  const l = g.log.find(l => l.n === b.n) ?? no(), e = EMOJI.includes(b.e) ? b.e : '', m = line(b.m, 80), old = l.r?.[p];
  l.r = { ...l.r }; if (e || m) l.r[p] = { e, m }; else delete l.r[p];
  return !!(e || m) && (old?.e !== e || old?.m !== m);
}
export function answer(g, p, ok) {
  if (!g.stake || g.stake.ok !== null || g.stake.by === p || g.done) no();
  g.stake.ok = ok === true;
}
// Herinnering: enkel als jij op de ander wacht, en pas een uur na de laatste zet of de vorige herinnering.
export const HOUR = 36e5;
export function remind(g, p, now = Date.now()) {
  const n = needs(g); if (n.includes(p) || !n.includes(other(p))) return null;
  const last = g.nudge > g.at ? g.nudge : null, from = (last ?? g.at) + HOUR;
  return { ok: now >= from, from, last };
}
const since = ms => { const h = Math.floor(ms / HOUR), d = Math.floor(h / 24); return d ? (d === 1 ? 'een dag' : d + ' dagen') : h === 1 ? 'een uur' : h + ' uur'; };
export const view = (g, p) => ({ remind: remind(g, p), ver: g.rev, stake: g.stake ?? null, type: g.type, opt: g.opt, turn: g.turn, by: g.by, done: g.done, sum: g.sum, log: g.log, at: g.at, needs: needs(g), v: GAMES[g.type].view(g, p) });

/* ---------- pushmeldingen (RFC 8291 + VAPID) ---------- */
const EC = { name: 'ECDH', namedCurve: 'P-256' }, SIG = { name: 'ECDSA', namedCurve: 'P-256' };
async function hkdf(salt, ikm, info, n) {
  const k = await crypto.subtle.importKey('raw', ikm, 'HKDF', false, ['deriveBits']);
  return new Uint8Array(await crypto.subtle.deriveBits({ name: 'HKDF', hash: 'SHA-256', salt, info }, k, n * 8));
}
export async function encrypt(sub, text) {
  const ua = unb64(sub.keys.p256dh), auth = unb64(sub.keys.auth), salt = crypto.getRandomValues(new Uint8Array(16));
  const me = await crypto.subtle.generateKey(EC, true, ['deriveBits']), pub = new Uint8Array(await crypto.subtle.exportKey('raw', me.publicKey));
  const shared = new Uint8Array(await crypto.subtle.deriveBits({ name: 'ECDH', public: await crypto.subtle.importKey('raw', ua, EC, false, []) }, me.privateKey, 256));
  const ikm = await hkdf(auth, shared, cat(enc.encode('WebPush: info\0'), ua, pub), 32);
  const key = await hkdf(salt, ikm, enc.encode('Content-Encoding: aes128gcm\0'), 16), iv = await hkdf(salt, ikm, enc.encode('Content-Encoding: nonce\0'), 12);
  const body = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, await crypto.subtle.importKey('raw', key, 'AES-GCM', false, ['encrypt']), cat(enc.encode(text), new Uint8Array([2])));
  return cat(salt, new Uint8Array([0, 0, 16, 0, 65]), pub, new Uint8Array(body));
}
async function vapid(store) {
  let d = await store.get('vapid');
  if (!d) {
    const k = await crypto.subtle.generateKey(SIG, true, ['sign', 'verify']);
    await store.add('vapid', { pub: b64(await crypto.subtle.exportKey('raw', k.publicKey)), jwk: await crypto.subtle.exportKey('jwk', k.privateKey) });
    d = await store.get('vapid');
  }
  return d.body;
}
// Enkel echte pushdiensten, zodat niemand de server naar een willekeurig adres kan laten surfen.
const pushHost = u => { try { const x = new URL(u); return x.protocol === 'https:' && !x.port && /(^|\.)(googleapis\.com|push\.apple\.com|push\.services\.mozilla\.com|notify\.windows\.com)$/.test(x.hostname); } catch { return false; } };
async function notify(store, p, msg) {
  const subs = (await store.list('sub/')).filter(d => d.body.p === p); if (!subs.length) return 0;
  const v = await vapid(store), key = await crypto.subtle.importKey('jwk', v.jwk, SIG, false, ['sign']);
  const sent = await Promise.allSettled(subs.map(async d => {
    const s = d.body.sub, t = [{ typ: 'JWT', alg: 'ES256' }, { aud: new URL(s.endpoint).origin, exp: Math.floor(Date.now() / 1000) + 43200, sub: SITE }].map(x => b64(enc.encode(JSON.stringify(x)))).join('.');
    const sig = b64(await crypto.subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, key, enc.encode(t)));
    const r = await fetch(s.endpoint, { method: 'POST', redirect: 'error', signal: AbortSignal.timeout(8000), body: await encrypt(s, JSON.stringify(msg)),
      headers: { authorization: `vapid t=${t}.${sig}, k=${v.pub}`, 'content-encoding': 'aes128gcm', 'content-type': 'application/octet-stream', ttl: '259200', urgency: 'high' } });
    if (r.status === 404 || r.status === 410) await store.del(d.k);
    else if (!r.ok) console.error('push', r.status, (await r.text()).slice(0, 200));
    return r.ok;
  }));
  return sent.filter(x => x.value).length;
}

/* ---------- verzoeken ---------- */
async function tooMany(store, k, max, ms) {
  for (let i = 0; i < 5; i++) {
    const d = await store.get(k), fresh = !d || Date.now() - d.body.since > ms, b = fresh ? { n: 1, since: Date.now() } : { n: d.body.n + 1, since: d.body.since };
    if (d ? await store.cas(k, d.ver, b) : await store.add(k, b)) return b.n > max;
  }
  return true;
}
// Logboek van spelerwissels, één document per toestel. n telt de wissels op het toestel zelf: zo telt een trage oude
// aanvraag niet mee, en komt een wissel die de server miste er alsnog bij.
const KIND = ['iPhone', 'iPad', 'Android', 'Windows', 'Mac', 'Linux'];
async function track(store, p, dev, open, act) {
  if (typeof dev?.id !== 'string' || !/^[a-f0-9-]{36}$/.test(dev.id) || !Number.isInteger(dev.n) || dev.n < 0) return;
  const k = 'dev/' + dev.id, t = Date.now(), entry = (from, to) => ({ from, to, t, games: act.map(d => ({ id: d.k.slice(5), type: d.body.type })) });
  for (let i = 0; i < 5; i++) {
    const d = await store.get(k);
    if (!d) {
      if (await store.add(k, { p, n: dev.n, kind: KIND.includes(dev.kind) ? dev.kind : 'Toestel', since: t, log: [entry(null, p)] })) return;
      continue;
    }
    const b = d.body, steps = Math.min(10, dev.n > b.n ? dev.n - b.n : dev.n === b.n && p !== b.p ? 1 : 0);
    if (dev.n < b.n) return;
    for (let j = steps - 1; j >= 0; j--) { const to = j % 2 ? other(p) : p; b.log.push(entry(other(to), to)); }
    const g = b.log.at(-1).games.find(g => g.id === open && !g.open); if (g) g.open = true;
    if (!steps && !g) return;
    if (await store.cas(k, d.ver, { ...b, p, n: dev.n, log: b.log.slice(-100) })) return;
  }
  no('stale');
}
async function state(store, p, dev, open) {
  const [pl, act, fin, v] = await Promise.all([store.get('players'), store.active(), store.finished(), vapid(store)]);
  if (dev && p !== null) await track(store, p, dev, open, act);
  return { ok: true, names: pl?.body.names ?? null, pub: v.pub, finished: fin,
    games: p === null ? [] : act.map(d => ({ id: d.k.slice(5), ...view(norm(d).body, p) })) };
}
export async function handle(store, b, ip, later) {
  try {
    if (b.a === 'open') {
      const k = 'try/' + await sha(ip);
      if (await tooMany(store, k, 10, 9e5)) no('wait');
      const app = (await store.get('app')).body;
      if (typeof b.code !== 'string' || b.code !== app.code) { if (await tooMany(store, 'try/all', 100, 36e5)) no('wait'); no('code'); }
      await store.del(k); return { ok: true, key: app.key };
    }
    const app = (await store.get('app')).body;
    if (typeof b.key !== 'string' || b.key !== app.key) no('key');
    const p = b.p === 0 || b.p === 1 ? b.p : null;
    if (b.a === 'state') return await state(store, p, b.dev, b.g);
    if (b.a === 'names') {
      const names = Array.isArray(b.names) && b.names.length === 2 ? b.names.map(n => String(n).trim().slice(0, 16)) : no();
      if (names.some(n => !n) || names[0].toLowerCase() === names[1].toLowerCase()) no();
      const d = await store.get('players');
      if (!(d ? await store.cas('players', d.ver, { names }) : await store.add('players', { names }))) no('stale');
      return await state(store, p);
    }
    if (b.a === 'unsub') { await store.del('sub/' + await sha(String(b.endpoint))); return { ok: true }; }
    if (p === null) no();
    const names = (await store.get('players'))?.body.names ?? no();
    const change = async (id, f) => {
      for (let i = 0; i < 5; i++) {
        const k = 'game/' + String(id), d = /^[a-f0-9]{8}$/.test(id) ? await store.get(k) : null; if (!d) no('gone');
        const g = norm(d).body; f(g); if (await store.cas(k, d.ver, g)) return g;
      }
      no('stale');
    };
    const ping = (id, title, body, q = other(p)) => later(notify(store, q, { title, body, id }).catch(e => console.error('push', String(e))));
    if (b.a === 'sub') {
      const s = b.sub; if (!s || !pushHost(s.endpoint) || !s.keys?.p256dh || !s.keys?.auth || JSON.stringify(s).length > 2000) no();
      const k = 'sub/' + await sha(s.endpoint), old = await store.get(k), body = { p, sub: { endpoint: s.endpoint, keys: { p256dh: s.keys.p256dh, auth: s.keys.auth } } };
      if (!old && (await store.list('sub/')).length >= 12) no('full');
      old ? await store.cas(k, old.ver, body) : await store.add(k, body);
      return { ok: true };
    }
    if (b.a === 'new') {
      if ((await store.active()).length >= 8) no('full');
      // Wie dit spel de vorige keer verloor, begint.
      const prev = (await store.finished()).filter(f => f.type === b.type).reduce((a, f) => !a || f.t > a.t ? f : a, null);
      const g = create(b.type, b.opt, p, b.stake, prev && prev.w >= 0 ? other(prev.w) : undefined), id = crypto.randomUUID().slice(0, 8);
      if (!await store.add('game/' + id, g)) no('stale');
      const q = needs(g).includes(other(p));
      ping(id, q ? 'Jij bent!' : 'Nieuw spel', `${names[p]} startte ${LABEL[g.type]}. ` + (BEGIN[g.type] ?? (q ? 'Jij mag beginnen.' : `${names[p]} begint.`)) + (g.stake ? ` Inzet voor de verliezer: ${g.stake.m}` : ''));
      return { ...await state(store, p), id };
    }
    if (b.a === 'move') {
      const o = other(p), dict = {}; let before, turns, g;
      while (!g) try {
        g = await change(b.id, g => { if (g.rev !== b.ver && !GAMES[g.type].free?.(g, p, b.m)) no('stale'); before = needs(g).includes(o); turns = g.log.at(-1)?.n ?? -1; move(g, p, b.m, dict); });
      } catch (e) { if (!e?.need) throw e; await Promise.all(e.need.map(async l => { dict[l] = await store.words(l); })); }
      const txt = () => GAMES[g.type].text(g, p, names[p]);
      if (g.done) ping(b.id, g.sum.w === o ? 'Gewonnen!' : g.sum.w === p ? 'Verloren' : 'Gelijkspel', `${LABEL[g.type]}: ` + (g.sum.quit ? `${names[p]} geeft op.` : g.sum.w === o ? 'jij bent de winnaar.' : g.sum.w === p ? `${names[p]} wint.` : 'niemand wint.'));
      else if (needs(g).includes(o) && (!before || g.log.at(-1)?.n > turns)) ping(b.id, 'Jij bent!', `${LABEL[g.type]}: ${txt()}`);
      return { ...await state(store, p), game: { id: b.id, ...view(g, p) } };
    }
    if (b.a === 'react' || b.a === 'stake') {
      let tell = true;
      const g = await change(b.id, g => { if (b.a === 'react') tell = react(g, p, b); else answer(g, p, b.ok); }), r = b.a === 'react' && g.log.find(l => l.n === b.n).r[p];
      if (tell) ping(b.id, needs(g).includes(other(p)) ? 'Jij bent!' : LABEL[g.type], r ? `${names[p]}: ${[r.e, r.m].filter(Boolean).join(' ')}` : `${names[p]} ${g.stake.ok ? 'gaat akkoord met de inzet' : 'wil niet spelen voor de inzet'}: ${g.stake.m}`);
      return { ...await state(store, p), game: { id: b.id, ...view(g, p) } };
    }
    if (b.a === 'nudge') {
      const o = other(p), t = Date.now(); let old;
      if (!(await store.list('sub/')).some(d => d.body.p === o)) no('nopush');
      const g = await change(b.id, g => { const r = remind(g, p, t) ?? no('stale'); if (!r.ok) no('soon'); old = g.nudge; g.nudge = t; });
      // Wachten op de pushdienst, zodat de app niet zegt dat iets verstuurd is wat nergens aankwam.
      if (!await notify(store, o, { title: 'Jij bent!', body: `${names[p]} wacht al ${since(t - g.at)} op je beurt in ${LABEL[g.type]}.`, id: b.id }).catch(e => console.error('push', String(e)))) {
        await change(b.id, g => { if (g.nudge === t) g.nudge = old; }); no('unsent');
      }
      return { ...await state(store, p), game: { id: b.id, ...view(g, p) } };
    }
    if (b.a === 'switches') {
      const devs = (await store.list('dev/')).sort((x, y) => x.body.since - y.body.since);
      return { ok: true, log: devs.flatMap((d, i) => d.body.log.map(l => ({ ...l, kind: d.body.kind, nr: i + 1, self: d.k === 'dev/' + b.dev?.id }))).reverse().sort((x, y) => y.t - x.t).slice(0, 100) };
    }
    if (b.a === 'words') {
      const w = b.words; if (!Array.isArray(w) || !w.length || w.length > 10 || w.some(x => typeof x !== 'string' || !/^[a-z]{2,15}$/.test(x))) no();
      const d = Object.fromEntries(await Promise.all([...new Set(w.map(x => x[0]))].map(async l => [l, await store.words(l)])));
      return { ok: true, known: w.map(x => d[x[0]].includes('\n' + x + '\n')) };
    }
    if (b.a === 'game') {
      const d = /^[a-f0-9]{8}$/.test(b.id) ? await store.get('game/' + b.id) : null; if (!d) no('gone');
      return { ok: true, game: { id: b.id, ...view(norm(d).body, p) } };
    }
    no();
  } catch (e) { if (!e?.error) { console.error(e); return { ok: false, error: 'server' }; } return { ok: false, error: e.error, ...(e.word ? { word: e.word } : {}) }; }
}

/* ---------- Supabase ---------- */
function supabase(url, key) {
  const q = async (path, method = 'GET', body, prefer) => {
    const r = await fetch(`${url}/rest/v1/jb_docs${path}`, { method, body: body && JSON.stringify(body),
      headers: { apikey: key, ...(key.startsWith('ey') ? { authorization: 'Bearer ' + key } : {}), 'content-type': 'application/json', ...(prefer ? { prefer } : {}) } });
    if (!r.ok) throw new Error(`db ${r.status} ${await r.text()}`);
    return r.status === 204 ? null : r.json();
  };
  const lists = {};
  const is = k => '?k=eq.' + encodeURIComponent(k);
  return {
    words: l => lists[l] ??= fetch(`${SITE}woorden/${l}.txt`, { signal: AbortSignal.timeout(8000) }).then(async r => { if (!r.ok) throw new Error('woorden ' + r.status); return '\n' + await r.text(); }).catch(e => { delete lists[l]; throw e; }),
    get: async k => (await q(is(k) + '&select=k,body,ver'))[0] ?? null,
    list: p => q(`?k=like.${encodeURIComponent(p + '*')}&select=k,body,ver`),
    active: () => q('?k=like.game%2F*&body->>done=eq.false&select=k,body,ver&order=updated.desc'),
    finished: async () => (await q('?k=like.game%2F*&body->>done=eq.true&select=k,sum:body->sum&order=updated.desc&limit=1000')).map(d => ({ id: d.k.slice(5), ...d.sum })).sort((a, b) => b.t - a.t),
    add: async (k, body) => (await q('?on_conflict=k&select=k', 'POST', { k, body }, 'return=representation,resolution=ignore-duplicates')).length > 0,
    cas: async (k, ver, body) => (await q(is(k) + `&ver=eq.${ver}&select=k`, 'PATCH', { body, ver: ver + 1, updated: new Date().toISOString() }, 'return=representation')).length > 0,
    del: k => q(is(k), 'DELETE'),
  };
}
const D = globalThis.Deno;
if (D) {
  const store = supabase(D.env.get('SUPABASE_URL'), D.env.get('SUPABASE_SERVICE_ROLE_KEY') || Object.values(JSON.parse(D.env.get('SUPABASE_SECRET_KEYS') || '{}'))[0]);
  const cors = { 'access-control-allow-origin': '*', 'access-control-allow-headers': 'content-type, apikey', 'access-control-max-age': '86400' };
  D.serve(async req => {
    if (req.method === 'OPTIONS') return new Response(null, { headers: cors });
    let b; try { const t = await req.text(); b = t.length < 2e4 ? JSON.parse(t) : null; } catch { /* leeg */ }
    const h = n => req.headers.get(n);
    let ip = h('cf-connecting-ip') || h('x-forwarded-for')?.split(',')[0].trim() || '?';
    if (ip.includes(':')) ip = ip.split(':').slice(0, 4).join(':');
    const out = b && typeof b === 'object' ? await handle(store, b, ip, x => globalThis.EdgeRuntime ? globalThis.EdgeRuntime.waitUntil(x) : x) : { ok: false, error: 'rule' };
    return new Response(JSON.stringify(out), { headers: { ...cors, 'content-type': 'application/json', 'cache-control': 'no-store' } });
  });
}
