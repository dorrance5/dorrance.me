// The solver against geometry.js, which works the same jobs out in a different way. Run: node --test tvmount/test/*.test.js
const { test } = require('node:test');
const assert = require('node:assert/strict');
const X = require('../solver.js'), Geo = require('../geometry.js'), S = require('../store.js');

let seed = 7;
const rnd = () => (seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff;
const q = (a, b) => Math.round((a + rnd() * (b - a)) * 16) / 16, pick = a => a[Math.floor(rnd() * a.length)];
const job = (o, f) => { const j = Object.assign(X.newJob('x'), o); for (const k in f) j.f[k] = X.entry(f[k]); return j; };
const run = j => X.compute(j, { pro: true });
const near = (a, b, msg) => assert.ok(a != null && b != null && Math.abs(a - b) < 1e-3, `${msg}: ${a} and ${b}`);

// a random job in the older app's form
function randomTab() {
  const t = Geo.newTab('x'), m = t.mount;
  Object.assign(t.tv, { src: 'measured', w: q(38, 88), h: q(22, 50), vesaTop: q(4, 16), vesaW: pick([200, 300, 400, 600]) });
  const way = pick(['top', 'bottom', 'split']);
  if (way === 'split') { m.chain = 'split'; m.hookDrop = q(0, 3); m.armDrop = q(-2, 3); }
  else if (way === 'top') m.holesToTop = q(-1, 15); else { m.holesFrom = 'bottom'; m.holesToBottom = q(5, 30); }
  if (rnd() < .5) m.sag = q(0, .5);
  Object.assign(m, { plateW: q(16, 34), plateH: q(6, 18), holeDown: q(.25, 2) });
  const kind = t.ref.kind = pick(['floor', 'mantle', 'ceiling']), k = t.ref[kind];
  if (rnd() < .5) t.ref.ff = q(0, 2);
  k.edge = pick(['top', 'center', 'bottom']); k.value = kind === 'ceiling' ? q(40, 70) : kind === 'floor' ? q(60, 90) : q(3, 40);
  if (kind === 'mantle') { k.what = pick(['mantle', 'counter']); k.h = q(30, 60); if (rnd() < .5) { k.hR = k.h + q(-1, 1); if (rnd() < .5) k.len = q(30, 90); } }
  if (kind === 'ceiling') k.h = q(110, 140);
  const b = t.bar; b.kind = pick(['none', 'wall', 'tv']);
  if (b.kind !== 'none') { b.h = q(2, 5); b.w = q(20, 60); if (b.kind === 'wall') { b.holesToTop = q(0, 3); if (rnd() < .4) { b.place = 'center'; if (kind === 'floor') b.below = q(10, 30); } else if (rnd() < .8) b.gap = q(0, 5); } }
  t.studs.list = [q(-20, 0), q(1, 20)];
  Object.assign(t.box, { on: true, w: 7.5, h: 7.5 });
  Object.assign(t.view, { eye: q(36, 60), dist: q(80, 200) });
  if (rnd() < .5) t.built.top = q(60, 100);
  return t;
}

test('a job from the older app keeps every height, the plate, the box and the warnings', () => {
  let n = 0;
  for (let i = 0; i < 8000; i++) {
    const t = randomTab(), a = Geo.compute(t, { mode: 'pro' }), j = X.fromTab(t, 'pro'), b = run(j), tag = JSON.stringify([t.ref, t.mount, t.bar, t.tv]);
    if (b.no) { assert.ok(/below the floor|works out to/.test(b.no[1]), b.no + tag); continue; }
    n++;
    near(b.mark(b.v.hole), a.m.hole, 'holes ' + tag); near(b.mark(b.v.top), a.m.top, 'top'); near(b.mark(b.v.bot), a.m.bottom, 'bottom'); near(b.now(b.v.hole), a.aff.hole + (t.ref.ff || 0), 'from the floor');
    if (a.holeRows.length > 1) near(b.mark(b.low), a.toMeasure(a.holeRows[1]), 'lower holes');
    if (t.bar.kind !== 'none') near(b.mark(b.v.bBot), a.bar.m.bottom, 'bar bottom');
    if (t.bar.kind === 'wall') near(b.mark(b.v.bHole), a.bar.m.hole, 'bar holes ' + tag);
    // geometry.js, given the solved heights, agrees with itself
    near(b.geo.m.hole, a.m.hole, 'handed back ' + tag);
    assert.equal(b.geo.slide.ok, a.slide.ok); if (a.slide.P != null) near(b.geo.slide.P, a.slide.P, 'plate');
    assert.equal(!!b.geo.box.at, !!a.box.at); if (a.box.at) { near(b.geo.box.at.x, a.box.at.x, 'box'); near(b.geo.box.at.cy, a.box.at.cy, 'box height'); }
    near(b.geo.view.center, a.view.center, 'view'); if (a.built) near(b.geo.built.sag, a.built.sag, 'built');
    assert.equal(b.geo.warnings.length, a.warnings.length, JSON.stringify([a.warnings, b.geo.warnings]) + tag);
  }
  assert.ok(n > 6000, String(n));
});

test('Simple jobs from the older app: values it left out do not change the drill height', () => {
  for (let i = 0; i < 2000; i++) {
    const t = randomTab(); if (t.mount.chain === 'split') t.mount.holesToTop = 5;
    const a = Geo.compute(t, { mode: 'simple' }), b = X.compute(X.fromTab(t, 'simple'), { pro: false });
    if (!b.no) near(b.mark(b.v.hole), a.m.hole, JSON.stringify(t));
  }
});

test('any two heights that fit give the same answer, whichever was typed', () => {
  const base = { H: 32.75, ht: 4.5 };
  for (const [k, v] of Object.entries({ top: 80, ctr: 63.625, bot: 47.25, hole: 75.5 })) near(run(job({}, { ...base, [k]: v })).v.hole, 75.5, k);
  near(run(job({}, { H: 32.75, hb: 28.25, top: 80 })).v.hole, 75.5, 'from the bottom');
});

test('worked example, Simple', () => {
  const f = { H: 32.75, ht: 4.5, mantle: 54.25, bBot: 4, bh: 3.25, gap: 2.5, bt: 1.5, bw: 45, m1: 30.25, m2: 96.5 }, r = run(job({ start: 'mantle', bar: 'wall', center: 'marks' }, f));
  assert.equal(r.text(r.v.hole), '38" above mantle'); assert.equal(X.fmt(r.now(r.v.hole)), '92 1/4"');
  assert.equal(r.text(r.v.bHole), '5 3/4" above mantle'); assert.equal(X.fmt(r.center), '63 3/8"');
});

test('worked example, Pro', () => {
  const f = { H: 32.75, W: 57.125, vt: 7.5, vw: 400, vh: 300, hh: 1.25, av: .5, sag: .125, pw: 26.5, ph: 10.75, pl: .75, up: .5, down: .5, ctr: 60, ff: .75, whole: 108, st: -13.5, s2: 2.5, s3: 18.5, rw: 7.5, rh: 7.5, eye: 40, dist: 144, aTop: 77.25 };
  const r = run(job({}, f));
  assert.equal(r.text(r.v.hole), '71 1/2" above the floor now'); assert.equal(r.show(r.low), '62 1/4"');
  assert.equal(r.geo.slide.P, -1.25); assert.equal(X.fmt(r.geo.slide.left), '≈5 7/8"'); assert.equal(X.fmt(r.geo.slide.right), '≈3 3/8"');
  assert.equal(r.geo.box.at.x, -2); assert.equal(r.show(r.geo.box.at.cy), '61 1/2"'); assert.equal(r.geo.view.center.toFixed(1), '7.9');
  assert.deepEqual(r.warnings, []);
});

test('sag raises the holes however the bracket was measured', () => {
  for (const f of [{ ht: 5 }, { hb: 27.75 }, { vt: 8, hh: 2, av: 1 }]) near(run(job({}, { H: 32.75, top: 70, ...f, sag: .25 })).v.hole, 65.25, JSON.stringify(f));
});

test('a size chip is an estimate: no drill height, and it says why', () => {
  const r = run(job({ est: 65 }, { ht: 4.5, bot: 40 }));
  assert.match(r.no[1], /Measure the TV height/); assert.equal(r.est, true);
  assert.equal(run(job({ est: 65 }, { ht: 4.5, top: 80 })).v.hole, 75.5);   // the TV height isn't needed here
});

test('half-typed and wrong numbers never give a drill height', () => {
  const j = job({}, { H: 30, top: 70 }); j.f.ht = { s: '', w: '5', n: '3', d: '' };
  assert.match(run(j).no[1], /bottom of the fraction/);
  assert.match(run(job({}, { H: 30, top: 70, ht: 5, hb: 24 })).no[0], /do not fit/);
  for (const id of ['hR', 'mlen', 'bw', 'mantle']) { const c = job({ start: 'mantle', bar: 'wall', place: 'center' }, { H: 30, ht: 5, bot: 20, bh: 3, mantle: 50 }); c.f[id] = { s: '', w: '5', n: '3', d: '' }; assert.match(run(c).no[1], /fraction/, id); }
  assert.match(run(job({ start: 'mantle' }, { H: 30, ht: 5, bot: 5, mantle: -54 })).no[1], /Mantle/);
  assert.match(run(job({}, { H: 30, ht: 5, bot: 50, sag: -1 })).no[1], /Sag/);
});

test('warnings: over the mantle, past the ceiling, below the floor, a mantle from the Room card', () => {
  const w = (o, f) => run(job(o, { H: 30, ht: 5, ...f })).warnings.join(' ');
  assert.match(w({ start: 'mantle' }, { bot: -3 }), /3" below the mantle top/);
  assert.match(w({ start: 'counter' }, { bot: -3 }), /3" below the countertop/);
  assert.match(w({ start: 'ceiling' }, { top: -4 }), /4" above the ceiling/);
  assert.match(w({}, { bot: -10 }), /below the floor/);
  assert.match(w({}, { bot: 50, mantle: 54 }), /covers the mantle by 4"/);
  assert.match(w({}, { bot: 70, ceiling: 96 }), /4" above the ceiling/);
  assert.match(w({}, { bot: 50, ht: -2 }), /plate may show/);
  assert.equal(w({ start: 'mantle' }, { bot: 5 }), '');
  assert.equal(w({}, { bot: 50, mantle: 45, ceiling: 96 }), '');
});

test('a mantle that is not level: heights are at the center line, and the gaps differ at the ends', () => {
  const r = run(job({ start: 'mantle' }, { H: 30, W: 60, ht: 5, bot: 4, mantle: 54, hR: 55 }));
  assert.equal(r.v.hole, 29); assert.equal(r.now(r.v.hole), 83.5);
  near(r.geo.ref.gapL, 4.5, 'left'); near(r.geo.ref.gapR, 3.5, 'right');
  assert.match(run(job({ start: 'mantle' }, { H: 30, W: 60, ht: 5, bot: .25, mantle: 54, hR: 55 })).warnings.join(), /1\/4" below the high end of the mantle/);
});

test('a centered soundbar sits halfway, from either side', () => {
  const o = { start: 'mantle', bar: 'wall', place: 'center' }, f = { H: 30, ht: 5, bh: 3, bt: 1, mantle: 50 };
  let r = run(job(o, { ...f, bot: 11 })); assert.equal(r.v.gap, 4); assert.equal(r.v.bBot, 4); assert.equal(r.v.bHole, 6);
  r = run(job(o, { ...f, bBot: 4 })); assert.equal(r.v.hole, 36);
  r = run(job({ ...o, start: 'floor' }, { H: 30, ht: 5, bh: 3, bot: 40, below: 25 })); assert.equal(r.v.gap, 6);
  assert.match(run(job({ ...o, start: 'ceiling' }, { H: 30, ht: 5, bh: 3, bBot: 60 })).no[1], /floor to ceiling/);
  assert.match(run(job(o, { ...f, bot: 2 })).no[1], /works out to −/);
});

test('saved mounts never change the TV', () => {
  const a = job({ mountName: 'M' }, { H: 32.75, ht: 4.5, bot: 40, pw: 26 }), item = X.mountItem(a);
  assert.equal(item.tvH, 32.75); assert.equal(item.holesToTop, 4.5);
  const b = job({}, { H: 28, bot: 50 });
  X.applyMount(b, item, false); assert.equal(X.num(b, 'H'), 28); assert.equal(X.num(b, 'ht'), undefined); assert.equal(X.num(b, 'pw'), 26);
  X.applyMount(b, item, true); assert.equal(run(b).v.hole, 73.5);
  assert.equal(S.conform(S.MOUNT_ITEM, item).tvH, 32.75);
});

test('saved TVs and mounts keep their form', () => {
  const j = job({ tvName: 'T' }, { H: 32.75, W: 57.125, vt: 7.5, vw: 400 });
  assert.deepEqual(X.tvItem(j), { model: 'T', h: 32.75, w: 57.125, vesaTop: 7.5, vesaW: 400, vesaH: null });
  const k = job({ est: 65 }, { vh: 100 }); X.applyTV(k, X.tvItem(j)); assert.equal(k.est, 0); assert.equal(X.num(k, 'vh'), undefined); assert.equal(X.num(k, 'H'), 32.75);
});

test('keypad: the first key in each part replaces that part', () => {
  const type = (from, keys) => { const e = { ...X.blank(), ...from }, fresh = { s: 1, w: 1, n: 1, d: 1 }; keys.split(' ').forEach(k => X.press(e, k, fresh)); return X.raw(e); }, old = { w: '5', n: '3', d: '8' };
  assert.equal(type(old, 'n1 d2 w4'), '4 1/2'); assert.equal(type(old, 'd4 w1 w2'), '12 3/4'); assert.equal(type(old, 'w4'), '4');
  assert.equal(type(old, 'w4 n1 d1 d6'), '4 1/16'); assert.equal(type(old, 'd4'), '5 3/4'); assert.equal(type(old, 'd4 n1'), '5 1/4'); assert.equal(type(old, 'n1'), '5 1/_');
  assert.equal(type(old, 'del'), '5 3/_'); assert.equal(type(old, 'neg w4'), '−4'); assert.equal(type({ s: '-', ...old }, 'w4'), '4'); assert.equal(type({}, 'n1 d2 w4 w0'), '40 1/2');
});
