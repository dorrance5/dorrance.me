/* TV Mount: the numbers and the solver. No DOM, no storage.
   Every box is an entry { s, w, n, d } (sign, whole, top and bottom of the fraction), so a half-typed number is never read as
   a number. The solver takes every number that is typed, in any box, and works out the rest. geometry.js then places the
   plate, the studs, the recessed box and the viewing angle from the solved heights, and writes the warnings.
   Browser: window.Solver. Node: require('./solver.js'). */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./geometry.js'));
  else root.Solver = factory(root.Geo);
})(typeof self !== 'undefined' ? self : this, function (Geo) {
'use strict';
const isNum = v => typeof v === 'number' && isFinite(v);

/* ============ numbers ============ */
const blank = () => ({ s: '', w: '', n: '', d: '' });
const DEN = [2, 4, 8, 16, 32, 64];
// An entry is empty, half typed, or a finished number. Half typed never counts as a number.
function parse(e) {
  if (!e || !(e.s || e.w || e.n || e.d)) return { st: 'empty' };
  if (!e.w && !e.n && !e.d) return { st: 'half', why: 'needs a number after the minus' };
  if (e.w === '.' || e.w.endsWith('.')) return { st: 'half', why: 'needs a digit after the point' };
  if ((e.n || e.d) && e.w.includes('.')) return { st: 'half', why: 'has a point and a fraction. Use one' };
  if (e.n && !e.d) return { st: 'half', why: 'needs the bottom of the fraction' };
  if (e.d && !e.n) return { st: 'half', why: 'needs the top of the fraction' };
  if (e.d && !DEN.includes(+e.d)) return { st: 'half', why: 'needs a fraction bottom of 2, 4, 8, 16, 32 or 64' };
  if (e.d && +e.n >= +e.d) return { st: 'half', why: 'has a fraction of 1 or more' };
  const v = (parseFloat(e.w || '0') + (e.d ? e.n / e.d : 0)) * (e.s ? -1 : 1);
  return { st: 'ok', v: v === 0 ? 0 : v };
}
function entry(v) {
  const e = blank(); if (v < -1e-9) e.s = '-'; v = Math.abs(v); const q = Math.round(v * 64);
  if (Math.abs(q / 64 - v) > 1e-7) { e.w = String(+v.toFixed(4)); return e; }
  let n = q % 64, d = 64; e.w = String((q - n) / 64); while (n && n % 2 === 0) { n /= 2; d /= 2; } if (n) { e.n = String(n); e.d = String(d); } return e;
}
// One key on the keypad. k is w7, w., n3, d8, neg or del. fresh says which parts still hold what the box had when it opened: the
// first key in a part replaces it. A whole number typed first starts over; typed after the fraction, it keeps the new fraction.
function press(e, k, fresh) {
  const p = k[0], c = k[1];
  if (k === 'neg') { e.s = e.s ? '' : '-'; fresh.s = 0; return; }
  if (k === 'del') { const f = e.d ? 'd' : e.n ? 'n' : e.w ? 'w' : 's'; e[f] = e[f].slice(0, -1); fresh.w = fresh.n = fresh.d = fresh.s = 0; return; }
  if (fresh[p]) {
    e[p] = '';
    if (p === 'w') { if (fresh.n && fresh.d) { e.n = ''; e.d = ''; fresh.n = fresh.d = 0; } if (fresh.s) e.s = ''; }
    if (p === 'n' && fresh.d) { e.d = ''; fresh.d = 0; }
    fresh[p] = 0;
  }
  if (c === '.') { if (!e.w.includes('.')) e.w = (e.w || '0') + '.'; }
  else if (e[p].length < (p === 'w' ? 6 : 2)) { if (p === 'w' && e.w === '0') e.w = ''; if (!(p === 'd' && !e.d && c === '0')) e[p] += c; }
}
const opts = { prec: 16, dec: false };
// Rounded to 1/8, 1/16 or 1/32. The ≈ sign means the exact value is between two of them.
function fmt(v) {
  if (opts.dec) return Geo.formatInches(v, { dec: true, prec: opts.prec });
  const P = opts.prec, off = Math.abs(Math.round(Math.abs(v) * P) / P - Math.abs(v)) > 1e-6;
  return (off ? '≈' : '') + Geo.formatInches(v, { prec: P });
}
const raw = e => (e.s ? '−' : '') + e.w + (e.n || e.d ? (e.w ? ' ' : '') + (e.n || '_') + '/' + (e.d || '_') : '');

/* ============ solver ============ */
// eqs: [{c:{name:coefficient},k:constant}]. Returns every value that is fixed by them.
function solve(eqs) {
  const names = [...new Set(eqs.flatMap(e => Object.keys(e.c)))];
  const M = eqs.map(e => [...names.map(n => e.c[n] || 0), e.k]); let r = 0; const piv = [];
  for (let c = 0; c < names.length && r < M.length; c++) {
    let p = r; for (let i = r; i < M.length; i++) if (Math.abs(M[i][c]) > Math.abs(M[p][c])) p = i;
    if (Math.abs(M[p][c]) < 1e-9) continue; [M[r], M[p]] = [M[p], M[r]];
    const q = M[r][c]; M[r] = M[r].map(x => x / q);
    M.forEach((row, i) => { if (i !== r && Math.abs(row[c]) > 1e-12) { const f = row[c]; M[i] = row.map((x, j) => x - f * M[r][j]); } });
    piv.push([r, c]); r++;
  }
  const v = {}; for (const [i, c] of piv) if (M[i].every((x, j) => j === c || j === names.length || Math.abs(x) < 1e-9)) { const x = M[i][names.length]; v[names[c]] = Math.abs(x) < 1e-9 ? 0 : x; }
  return { v, bad: M.slice(r).some(x => Math.abs(x[names.length]) > 1e-3), red: { names, M, piv } };
}
// Asks, without solving again, whether id would be fixed if more boxes were known. red is what solve() was left with: every box that isn't
// fixed is a sum of a few free ones, so this only looks at those sums. id is fixed when its sum is made of the sums of the known boxes.
function wouldFix({ names, M, piv }, id) {
  const free = names.map((_, c) => c).filter(c => !piv.some(p => p[1] === c)), sums = {};
  names.forEach((n, c) => { const p = piv.find(x => x[1] === c); sums[n] = free.map(f => p ? -M[p[0]][f] : f === c ? 1 : 0); });
  const lead = v => { let b = -1; v.forEach((x, i) => { if (Math.abs(x) > 1e-9 && (b < 0 || Math.abs(x) > Math.abs(v[b]))) b = i; }); return b; };
  return ids => {
    const rows = [], less = v => { v = [...v]; for (const [q, l] of rows) { const f = v[l] / q[l]; if (f) for (let i = 0; i < v.length; i++) v[i] -= f * q[i]; } return v; };
    for (const n of ids) if (sums[n]) { const v = less(sums[n]), l = lead(v); if (l >= 0) rows.push([v, l]); }
    return !!sums[id] && lead(less(sums[id])) < 0;
  };
}

/* ============ boxes ============ */
const L = { H: 'TV height', W: 'TV width', vw: 'VESA width', vh: 'VESA height', ht: 'Top holes to TV top', hb: 'Top holes to TV bottom',
  vt: 'VESA to TV top', hh: 'Top holes to hook', av: 'Arm hook to VESA', sag: 'Sag once hung',
  top: 'TV top', hole: 'Top holes', ctr: 'TV center', bot: 'TV bottom', bTop: 'Soundbar top', bHole: 'Soundbar holes', bBot: 'Soundbar bottom',
  gap: 'Gap below TV', bh: 'Bar height', bt: 'Holes to bar top', bw: 'Bar width', below: 'Console top above floor',
  mantle: 'Mantle above floor', counter: 'Counter above floor', ceiling: 'Floor to ceiling', ff: 'Finished floor adds', hR: 'Right end above floor', mlen: 'Length',
  whole: 'Whole distance', half: 'Center line', m1: 'First mark', m2: 'Second mark', mc: 'Center line',
  ph: 'Plate height', pl: 'Plate top to lag holes', pw: 'Plate width', slide: 'TV slides each way', up: 'Can raise TV', down: 'Can lower TV',
  st: 'A stud', s2: 'Stud 2', s3: 'Stud 3', s4: 'Stud 4', s5: 'Stud 5', s6: 'Stud 6', s7: 'Stud 7', s8: 'Stud 8', sp: 'Stud spacing',
  rw: 'Box width', rh: 'Box height', rc: 'Box center height', ro: 'Box center to center line', margin: 'Keep in from TV edges',
  eye: 'Eye height', dist: 'Eyes to wall', aHole: 'Top holes, measured', aTop: 'TV top, measured', aBot: 'TV bottom, measured',
  wl: 'Center line to left wall', wr: 'Center line to right wall' };
const MM = ['vw', 'vh'];                                                    // typed in millimeters, as TV specs list them
const STUDS = ['st', 's2', 's3', 's4', 's5', 's6', 's7', 's8'];
const HTS = ['top', 'hole', 'ctr', 'bot', 'bTop', 'bHole', 'bBot'];          // measured from the start point
const REL = [...HTS, 'rc'];
const PRO = ['vt', 'hh', 'av', 'sag', 'ff', 'hR', 'mlen', 'ph', 'pl', 'pw'];  // Pro boxes that change a Simple answer
const POSITIVE = ['H', 'bh', 'W', 'bw', 'vw', 'vh', 'ph', 'pw', 'sp', 'rw', 'rh', 'eye', 'dist', 'mantle', 'counter', 'ceiling', 'hR', 'mlen', 'whole'];
const NOTNEG = ['gap', 'bt', 'pl', 'ff', 'sag', 'slide', 'up', 'down', 'margin', 'below'];
const low = s => /^(TV|VESA)/.test(s) ? s : s[0].toLowerCase() + s.slice(1);
const list = (a, w) => a.length < 2 ? a.join('') : a.slice(0, -1).join(', ') + ' ' + w + ' ' + a[a.length - 1];

const SIZES = Geo.SIZES;
// bar: none, wall, tv. place: gap or center (halfway between the TV and what is under it). box: auto finds a spot, set is already in the wall.
const newJob = name => ({ name, start: 'floor', bar: 'none', place: 'gap', est: 0, center: 'half', from: 'left', studsFrom: 'center', need: 0, box: 'auto', tvName: '', mountName: '', f: {}, last: '' });
const num = (j, id) => { const p = parse(j.f[id]); return p.st === 'ok' ? p.v : undefined; };
const half = (j, id) => parse(j.f[id]).st === 'half';
const shelf = j => j.start === 'mantle' || j.start === 'counter';
const centered = j => j.bar === 'wall' && j.place === 'center';
const est = s => { const e = Geo.sizeEstimate(s); return { h: Math.round(e.h * 16) / 16, w: Math.round(e.w * 16) / 16 }; };
const widthOf = j => parse(j.f.W).st === 'empty' ? (j.est ? est(j.est).w : undefined) : num(j, 'W');

// Height of a start point above the floor as it is now. A mantle that isn't level counts at the center line: the average of its ends.
function refOf(j, kind) {
  if (kind === 'floor') return num(j, 'ff') || 0;
  const a = num(j, kind); if (kind === 'ceiling' || a === undefined) return a;
  if (half(j, 'hR')) return undefined;
  const b = num(j, 'hR'); return b === undefined ? a : (a + b) / 2;
}
// How far a mantle's high end rises over the center line, under something w wide.
function riseOf(j, w) {
  const a = num(j, j.start), b = num(j, 'hR'); if (!shelf(j) || a === undefined || b === undefined) return 0;
  const len = num(j, 'mlen'), span = len > 0 ? len : widthOf(j); return span > 0 ? Math.abs(b - a) / span * Math.min(w, span) / 2 : 0;
}
// The surface a centered soundbar sits over, from the start point. Undefined when its height isn't known.
function underOf(j) {
  if (shelf(j)) return riseOf(j, num(j, 'bw') || 0);
  const f = num(j, 'below') || 0; if (j.start === 'floor') return f;
  const c = num(j, 'ceiling'); return c === undefined ? undefined : f + (num(j, 'ff') || 0) - c;
}
const underNeeds = j => !centered(j) ? [] : shelf(j) ? [j.start, 'hR', 'mlen', 'bw'] : j.start === 'floor' ? ['below'] : ['below', 'ff', 'ceiling'];

function mainFields(j) { return ['H', 'vt', 'hh', 'av', 'sag', 'ht', 'hb', 'top', 'hole', 'ctr', 'bot', ...(j.bar === 'wall' ? ['gap', 'bh', 'bt', 'bTop', 'bHole', 'bBot'] : j.bar === 'tv' ? ['bh', 'bTop', 'bBot'] : [])]; }
// The bracket is measured before the TV hangs. Sag then drops the TV, so the holes go that much higher.
function rules(j) {
  const e = (c, k = 0) => ({ c, k }), sag = num(j, 'sag') || 0;
  const r = [e({ top: 1, bot: -1, H: -1 }), e({ ctr: 2, top: -1, bot: -1 }), e({ top: 1, hole: -1, ht: -1 }, -sag), e({ hole: 1, bot: -1, hb: -1 }, sag), e({ ht: 1, vt: -1, hh: 1, av: 1 })];
  if (j.bar !== 'none') r.push(e({ bTop: 1, bBot: -1, bh: -1 }));
  if (j.bar === 'wall') r.push(e({ bot: 1, bTop: -1, gap: -1 }), e({ bTop: 1, bHole: -1, bt: -1 }));
  if (j.bar === 'tv') r.push(e({ bot: 1, bTop: -1 }));
  if (centered(j)) { const u = underOf(j); if (u !== undefined) r.push(e({ bBot: 1, gap: -1 }, u)); }
  return r;
}
const centerFields = j => j.center === 'half' ? ['whole', 'half'] : ['m1', 'm2', 'mc'];
const centerRules = j => j.center === 'half' ? [{ c: { whole: 1, half: -2 }, k: 0 }] : [{ c: { m1: 1, m2: 1, mc: -2 }, k: 0 }];
const sign = (j, id) => j.start === 'ceiling' && REL.includes(id) ? -1 : 1;       // ceiling distances measure down
function group(j, fields, rl, skip) {
  const typed = [], halves = [], eq = [...rl];
  for (const id of fields) { if (id === skip) continue; const p = parse(j.f[id]);
    if (p.st === 'half') halves.push([id, p.why]); if (p.st === 'ok') { typed.push(id); if (id !== 'sag') eq.push({ c: { [id]: 1 }, k: p.v * sign(j, id) }); } }
  return { typed, half: halves, eq, ...solve(eq) };
}
const visible = (id, pro) => pro || !['vt', 'hh', 'av', 'sag', 'ff'].includes(id);

function compute(j, o) {
  const pro = !!(o && o.pro);
  const F = mainFields(j), G = group(j, F, rules(j)), one = id => parse(j.f[id]), val = id => num(j, id);
  underNeeds(j).forEach(id => { const p = one(id); if (p.st === 'half') G.half.push([id, p.why]); });
  const R = { G, val, one, v: G.v, est: false, need: [], geo: null, warnings: [] };
  // A size chip is an estimate. It draws the sketch but never produces a drill height.
  if (j.est && G.v.H === undefined && !G.half.some(h => h[0] === 'H')) { const S = solve([...G.eq, { c: { H: 1 }, k: est(j.est).h }]); if (!S.bad) { R.v = S.v; R.est = true; } }
  R.isEst = id => R.est && G.v[id] === undefined && R.v[id] !== undefined;
  R.W = widthOf(j); R.West = one('W').st !== 'ok';
  const ff = one('ff');
  R.ff = ff.st === 'ok' ? ff.v : 0; R.ref = j.start === 'floor' ? undefined : refOf(j, j.start);
  R.now = x => x === undefined ? undefined : j.start === 'floor' ? (ff.st === 'half' ? undefined : x + R.ff) : R.ref === undefined ? undefined : x + R.ref;
  R.mark = x => j.start === 'floor' ? x + R.ff : j.start === 'ceiling' ? -x : x;
  R.where = x => j.start === 'floor' ? (R.ff ? 'above the floor now' : 'above floor') : j.start === 'ceiling' ? (x <= 0 ? 'below ceiling' : 'above ceiling') : (x < -1e-9 ? 'below ' : 'above ') + j.start;
  R.show = x => j.start === 'floor' ? fmt(R.mark(x)) : fmt(Math.abs(x));
  R.text = x => R.show(x) + ' ' + R.where(x);
  R.C = group(j, centerFields(j), centerRules(j));
  const c = j.center === 'half' ? R.C.v.half : R.C.v.mc; R.center = R.C.bad || R.C.half.length ? undefined : c;
  R.hung = G.v.ht === undefined ? undefined : G.v.ht - (val('sag') || 0);
  // why there is no drill height
  const v = G.v; let t = '', m = '';
  const refs = shelf(j) ? [j.start, 'hR'] : j.start === 'ceiling' ? ['ceiling'] : [];
  if (G.half.length) { t = 'No drill height yet'; m = L[G.half[0][0]] + ' ' + G.half[0][1]; R.need = [G.half[0][0]]; }
  else if (j.start === 'floor' && ff.st === 'half') { t = 'No drill height yet'; m = L.ff + ' ' + ff.why; R.need = ['ff']; }
  else if (G.bad) { t = 'These numbers do not fit together'; m = 'Tap here to pick which one changes'; R.conflict = 'main'; }
  else {
    const neg = F.find(id => v[id] !== undefined && (POSITIVE.includes(id) && v[id] <= 0 || NOTNEG.includes(id) && v[id] < 0));
    const bad = ['sag', 'ff', ...refs, ...underNeeds(j)].find(id => { const x = val(id); return x !== undefined && (POSITIVE.includes(id) ? x <= 0 : x < 0); });
    if (neg) { t = 'Check the numbers'; m = L[neg] + ' works out to ' + fmt(v[neg]); R.need = [neg]; }
    else if (bad) { t = 'Check the numbers'; m = L[bad] + ' cannot be ' + (POSITIVE.includes(bad) ? '0 or less' : 'less than 0'); R.need = [bad]; }
    else if (v.hole === undefined) { t = 'No drill height yet';
      if (R.v.hole !== undefined) { m = 'Measure the TV height. The ' + j.est + '" size is only an estimate'; R.need = ['H']; }
      else { const n = missing(j, G, pro); R.need = n.ids; m = 'Type ' + n.text; } }
    else if (R.now(v.hole) !== undefined && R.now(v.hole) < 0) { t = 'Check the numbers'; m = 'The top holes work out below the floor'; }
  }
  R.no = t ? [t, m] : null;
  // lower holes and plate
  const ph = val('ph'), pl = val('pl');
  if (!R.no && ph > 0 && pl >= 0 && ph - 2 * pl > .5) R.low = v.hole - (ph - 2 * pl);
  // everything geometry.js knows, from the solved heights
  R.studs = studsOf(j, R);
  R.geo = Geo.compute(toTab(j, R), { mode: 'pro' });
  if (!G.bad && !G.half.length) R.warnings = R.geo.warnings.map(w => Geo.fill(R.geo.ref.slope ? w.replace(/below the (mantle top|countertop)\.$/, 'below the high end of the ' + j.start + '.') : w, fmt)).concat(overlaps(j, R));
  return R;
}
// With the floor or the ceiling as the start point, a mantle or a counter from the Room card can still be behind the TV.
function overlaps(j, R) {
  const out = [], a = R.now(R.v.bot), b = R.now(R.v.top); if (a === undefined || b === undefined) return out;
  for (const k of ['mantle', 'counter']) { const h = num(j, k); if (j.start !== k && h > a + 1e-6 && h < b - 1e-6) out.push('The TV covers the ' + k + ' by ' + fmt(h - a) + '.'); }
  const c = num(j, 'ceiling'); if (j.start !== 'ceiling' && c > 0 && b > c + 1e-6) out.push('TV top is ' + fmt(b - c) + ' above the ceiling.');
  return out;
}
// Stud centers from the center line, left is negative. Undefined when they are measured from the edge and the center line isn't known.
function studsOf(j, R) {
  const typed = STUDS.map(id => num(j, id)).filter(x => x !== undefined); if (!typed.length) return [];
  let at = typed; if (j.studsFrom === 'edge') { if (R.center === undefined) return undefined; at = typed.map(s => j.center === 'marks' && j.from === 'right' ? R.center - s : s - R.center); }
  const sp = num(j, 'sp'), reach = Math.max(R.W || 0, num(j, 'pw') || 0, 48) / 2 + 16, all = sp > 0 && num(j, 'st') !== undefined ? [...at, ...Geo.fillStuds(at[0], sp, -reach, reach)] : at;
  return [...new Set(all.map(x => Math.round(x * 1e4) / 1e4))].sort((a, b) => a - b);
}
// The solved job in geometry.js's own form.
function toTab(j, R) {
  const t = Geo.newTab(j.name), n = id => { const x = num(j, id); return x === undefined ? null : x; }, v = R.v, ok = !R.G.bad && !R.G.half.length;
  const nn = x => x === undefined ? null : x;
  Object.assign(t.tv, { src: 'measured', model: j.tvName || '', w: R.W > 0 ? R.W : null, h: ok && v.H > 0 ? v.H : null, vesaTop: ok ? nn(v.vt) : null, vesaW: n('vw'), vesaH: n('vh') });
  const parts = ['hh', 'av', 'vt'].every(id => num(j, id) !== undefined), bottom = num(j, 'hb') !== undefined && num(j, 'ht') === undefined;
  Object.assign(t.mount, { model: j.mountName || '', chain: parts ? 'split' : 'measured', hookDrop: n('hh'), armDrop: n('av'), sag: n('sag'), holesFrom: bottom ? 'bottom' : 'top',
    holesToTop: R.no ? null : nn(v.ht), holesToBottom: R.no ? null : nn(v.hb), plateW: n('pw'), plateH: n('ph'), holeDown: n('pl'), slide: n('slide'), adjUp: n('up'), adjDown: n('down'), studsNeeded: j.need || null });
  if (R.no) t.mount.chain = 'measured';
  const kind = shelf(j) ? 'mantle' : j.start; t.ref.kind = kind; t.ref.ff = n('ff');
  if (kind === 'mantle') Object.assign(t.ref.mantle, { what: j.start, h: half(j, 'hR') ? null : n(j.start), hR: n('hR'), len: n('mlen') });
  if (kind === 'ceiling') t.ref.ceiling.h = n('ceiling');
  // geometry.js adds the mantle's rise to a typed gap. These heights are from the center line already.
  if (ok && v.top !== undefined) { t.ref[kind].edge = 'top'; t.ref[kind].value = kind === 'ceiling' ? -v.top : v.top - (kind === 'mantle' ? riseOf(j, R.W || Infinity) : 0); }
  if (j.bar !== 'none') Object.assign(t.bar, { kind: j.bar, place: centered(j) ? 'center' : 'gap', w: n('bw'), h: ok ? nn(v.bh) : null, gap: ok ? nn(v.gap) : null, below: n('below'), holesToTop: ok ? nn(v.bt) : null });
  if (j.bar === 'wall' && !centered(j) && t.bar.gap === null) t.bar.h = null;                // no gap yet: geometry.js must not fill in its own
  if (R.center !== undefined) Object.assign(t.center, j.center === 'half' ? { mode: 'half', d: R.center * 2 } : R.C.v.m1 !== undefined ? { mode: 'two', from: j.from, a: R.C.v.m1, b: R.C.v.m2 } : {});
  t.studs.list = R.studs || [];
  const w = num(j, 'rw'), h = num(j, 'rh');
  if (w > 0 && h > 0) {
    Object.assign(t.box, { on: true, w, h, margin: n('margin'), place: j.box });
    const c = num(j, 'rc'), o = num(j, 'ro');
    if (j.box === 'set' && c !== undefined) { const x0 = (o || 0) - w / 2; Object.assign(t.box, { corner: 'bl', cornerH: R.mark(c * sign(j, 'rc') - h / 2), side: x0 < 0 ? 'left' : 'right', cornerX: Math.abs(x0) }); }
  }
  Object.assign(t.view, { eye: n('eye'), dist: n('dist') });
  Object.assign(t.built, { top: n('aTop'), bottom: n('aBot') });
  return t;
}
// Works out the shortest list of boxes that would finish the drill height.
function missing(j, G, pro) {
  const empty = mainFields(j).filter(id => id !== 'hole' && id !== 'sag' && visible(id, pro) && !G.typed.includes(id) && G.v[id] === undefined);
  const ok = wouldFix(G.red, 'hole');
  const bar = ['bBot', 'bTop', 'bHole'].some(id => G.typed.includes(id));
  let pref = ['H', 'ht', 'ctr', 'bot', 'top', 'hb', 'vt', 'hh', 'av', 'gap', 'bh', 'bBot', 'bTop', 'bt', 'bHole'];
  if (bar) pref = ['H', 'ht', 'gap', 'bh', ...pref.filter(id => !['H', 'ht', 'gap', 'bh'].includes(id))];
  if (centered(j)) {
    pref = [...pref.filter(id => id !== 'gap'), 'gap'];
    if (j.start === 'ceiling' && num(j, 'ceiling') === undefined && bar) return { ids: ['ceiling'], text: low(L.ceiling) + ', to center the soundbar' };
  }
  const singles = pref.filter(id => empty.includes(id) && ok([id]));
  const chain = ['vt', 'hh', 'av'].some(id => G.typed.includes(id));
  if (singles.length && !(chain && singles.includes('ht') && singles.length > 4)) return { ids: singles.slice(0, 3), text: list(singles.slice(0, 3).map(id => low(L[id])), 'or') };
  const drop = ['top', 'bHole', 'hb', ...(bar ? ['bot', 'ctr', 'bTop', 'bBot', 'bt'] : ['bt', 'bTop', 'bBot', 'gap', 'bh', 'bot']), ...(chain ? ['ht'] : ['vt', 'hh', 'av']), 'ctr', 'gap', 'bh', 'bTop', 'bBot', 'bot', 'ht', 'H', 'vt', 'hh', 'av'];
  let s = [...empty]; for (const id of new Set(drop)) if (s.includes(id)) { const n = s.filter(x => x !== id); if (ok(n)) s = n; }
  s = pref.filter(id => s.includes(id)); return { ids: s, text: list(s.map(id => low(L[id])), 'and') };
}

/* ============ from the app before this one ============ */
// A tab of the older TV Mount (store.js) as a job. mode is the mode the old app was in: in Simple it left the Pro values out of the
// answer, so the ones that would change the drill height stay behind. The old data itself is never changed.
function fromTab(t, mode) {
  const e = Geo.effective(t, mode), p = Geo.effective(t, 'pro'), r = Geo.compute(t, { mode }), j = newJob(t.name || 'TV'), put = (id, v) => { if (isNum(v)) j.f[id] = entry(v); };
  if (p.tvSrc === 'size') j.est = SIZES.includes(p.size) ? p.size : 0; else { put('H', p.h); put('W', p.w); }
  put('vt', p.vesaTop); put('vw', p.vesaW); put('vh', p.vesaH); j.tvName = p.model; j.mountName = p.mountModel;
  if (e.chain === 'split') { put('hh', e.hookDrop); put('av', e.armDrop); } else if (e.holesFrom === 'bottom') put('hb', e.holesToBottom); else put('ht', e.holesToTop);
  if (e.sag) put('sag', e.sag); if (e.ff) put('ff', e.ff);
  put('ph', p.plateH); put('pl', p.holeDown); put('pw', p.plateW); put('slide', p.slide); put('up', p.adjUp); put('down', p.adjDown); j.need = [1, 2, 3].includes(p.studsNeeded) ? p.studsNeeded : 0;
  const m = t.ref.mantle, what = m.what === 'counter' ? 'counter' : 'mantle', room = p.room;
  j.start = e.kind === 'mantle' ? what : e.kind;
  put(what, e.kind === 'mantle' ? m.h : room.mantle); put('ceiling', e.kind === 'ceiling' ? t.ref.ceiling.h : room.ceil); put('wl', room.left); put('wr', room.right);
  if (e.kind === 'mantle') { if (!isNum(m.h) && isNum(e.mantleR)) put(what, e.mantleR); else put('hR', e.mantleR); put('mlen', e.mantleLen); }
  if (isNum(e.value)) {
    const bar = e.edge === 'bar', rise = e.kind !== 'mantle' ? 0 : bar ? Math.abs(r.ref.slope) * Math.min(e.bar.w > 0 ? e.bar.w : 0, r.ref.span || 0) / 2 : r.ref.rise;
    put({ top: 'top', center: 'ctr', bottom: 'bot', bar: 'bBot' }[e.edge], e.value + rise);
  }
  if (e.bar) { j.bar = e.bar.kind; put('bw', e.bar.w); put('bh', e.bar.h); put('bt', e.bar.holesToTop);
    if (j.bar === 'wall') { if (e.bar.place === 'center') { j.place = 'center'; put('below', e.bar.below); } else put('gap', e.bar.gap); } }
  j.center = p.center.mode === 'half' ? 'half' : 'marks'; j.from = p.center.from; if (j.center === 'half') put('whole', p.center.d); else { put('m1', p.center.a); put('m2', p.center.b); }
  j.studsFrom = p.studsFrom; const near = p.studs.length > 8 ? [...p.studs].sort((a, b) => Math.abs(a) - Math.abs(b)).slice(0, 8).sort((a, b) => a - b) : p.studs; near.forEach((s, i) => put(STUDS[i], s));
  const b = p.box; if (b) { put('rw', b.w); put('rh', b.h); j.box = b.place; if (b.margin !== Geo.DEFAULTS.boxMargin) put('margin', b.margin);
    if (b.place === 'set' && isNum(b.cornerH) && b.w > 0 && b.h > 0) { const y = r.toY.fromMeasure(b.cornerH) + (b.corner[0] === 'b' ? 1 : -1) * b.h / 2, x = (b.side === 'left' ? -1 : 1) * b.cornerX + (b.corner[1] === 'l' ? 1 : -1) * b.w / 2; put('rc', y * sign(j, 'rc')); put('ro', x); } }
  const w = t.view || {}; put('eye', w.eye); put('dist', w.dist); put('aTop', p.built.top); put('aBot', p.built.bottom);
  return j;
}

/* ============ saved TVs and mounts ============ */
// Kept as plain numbers in store.js's form, the form the site's library has always had.
const TVF = { h: 'H', w: 'W', vesaTop: 'vt', vesaW: 'vw', vesaH: 'vh' };
const PARTS = { hookDrop: 'hh', armDrop: 'av', sag: 'sag', plateW: 'pw', plateH: 'ph', holeDown: 'pl', slide: 'slide', adjUp: 'up', adjDown: 'down' }, DIRECT = { holesToTop: 'ht', holesToBottom: 'hb' };
const read = (j, map) => { const o = {}; for (const k in map) { const v = num(j, map[k]); o[k] = v === undefined ? null : v; } return o; };
const tvItem = j => ({ model: j.tvName || '', ...read(j, TVF) });
// Top holes to TV top belongs to one TV and one mount together, so the height of the TV it was measured on is saved with it.
const mountItem = j => { const o = { model: j.mountName || '', holesFrom: 'top', ...read(j, DIRECT), ...read(j, PARTS), studsNeeded: j.need || null, tvH: null }; if (o.holesToTop === null && o.holesToBottom !== null) o.holesFrom = 'bottom'; if (o.holesToTop !== null || o.holesToBottom !== null) o.tvH = group(j, mainFields(j), rules(j)).v.H ?? null; return o; };
const hasDirect = x => isNum(x.holesToTop) || isNum(x.holesToBottom);
const fill = (j, map, x) => { for (const k in map) { if (isNum(x[k])) j.f[map[k]] = entry(x[k]); else delete j.f[map[k]]; } };
function applyTV(j, x) { fill(j, TVF, x); j.est = 0; j.tvName = x.model || ''; j.last = 'H'; }
// Never touches the TV. direct: also use the measurement that was made on one TV.
function applyMount(j, x, direct) {
  fill(j, PARTS, x); fill(j, DIRECT, direct ? x : {}); j.need = [1, 2, 3].includes(x.studsNeeded) ? x.studsNeeded : 0; j.mountName = x.model || ''; j.last = direct ? 'ht' : 'hh';
  if (!direct || !hasDirect(x)) return;
  // older items can hold both ends of the measurement, or the parts too: keep the one that was in use
  if (isNum(x.holesToTop) && isNum(x.holesToBottom)) delete j.f[x.holesFrom === 'bottom' ? 'ht' : 'hb'];
  if (group(j, mainFields(j), rules(j)).bad) { delete j.f.hh; delete j.f.av; }
}

return { blank, parse, entry, press, fmt, raw, opts, solve, L, MM, STUDS, REL, PRO, POSITIVE, NOTNEG, SIZES, low, list, newJob, num, est, shelf, centered, refOf, riseOf, mainFields, rules, centerFields, centerRules, sign, group, compute, missing, toTab, fromTab, tvItem, mountItem, hasDirect, applyTV, applyMount };
});
