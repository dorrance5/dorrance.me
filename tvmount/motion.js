/* TV Mount: how things move. app.js draws the page anew on every change, so motion here works on two pictures of it: Motion.look() before
   the draw and Motion.play() after it. What moved slides from where it was, what is new fades in, what is gone fades out.
   The rules (Apple's guidelines and common practice for touch screens): every move is short, nothing waits for it, a move that is cut
   short goes on from where it is, and only position and opacity change. With Reduce Motion on, things fade and do not slide. */
(function () {
'use strict';
// EASE: starts fast, lands softly. PANEL: close to the iPhone's own keyboard and sheets.
const EASE = 'cubic-bezier(.23,1,.32,1)', PANEL = 'cubic-bezier(.32,.72,0,1)', PANEL_IN = 360, PANEL_OUT = 260;
const $ = id => document.getElementById(id), calmQ = matchMedia('(prefers-reduced-motion: reduce)'), calm = () => calmQ.matches;

// from: the look it starts with. It ends with its own look. still: what to start from instead with Reduce Motion on.
function enter(el, from, ms, ease = EASE, still = null) {
  if (!el || !el.animate) return;
  if (calm() && (from.transform || from.scale)) { from = still; if (!from) return; ms = Math.min(ms, 160); }
  el.animate([from, {}], { duration: ms, easing: ease });
}
// Ends with the look `to`, then leaves the page.
function exit(el, target, to, ms, ease = EASE) {
  const a = target.animate([{}, to], { duration: ms, easing: ease, fill: 'forwards' });
  a.onfinish = a.oncancel = () => el.remove(); setTimeout(() => el.remove(), ms + 200);
}
const shiftOf = el => { const t = getComputedStyle(el).transform; return t === 'none' ? 0 : new DOMMatrix(t).m42; };
// A copy on its way out is only a picture: it can't be tapped, found by id or read aloud.
function picture(el) {
  el.setAttribute('aria-hidden', 'true'); el.inert = true; el.style.pointerEvents = 'none';
  for (const x of [el, ...el.querySelectorAll('[id],[data-a]')]) { x.removeAttribute('id'); x.removeAttribute('data-a'); }
  return el;
}
const place = (el, r) => Object.assign(el.style, { position: 'fixed', left: r.left + 'px', top: r.top + 'px', width: r.width + 'px', height: r.height + 'px', margin: 0 });

/* ---- the keypad ---- */
let padGhost = null;
function padIn(pad) {
  let y = pad.offsetHeight; if (padGhost && padGhost.isConnected) { y = shiftOf(padGhost); padGhost.remove(); } padGhost = null;
  enter(pad, { transform: `translateY(${y}px)` }, PANEL_IN, PANEL, { opacity: 0 });
}
// Empties the pad. Its keys slide away in a copy, so the page has its room back at once.
function padOut(pad) {
  if (!pad.firstChild) return;
  const y = shiftOf(pad), r = pad.getBoundingClientRect(), g = document.createElement('div'); g.className = 'pad ghost';
  pad.getAnimations().forEach(a => a.cancel()); g.append(...pad.childNodes); picture(g); place(g, { left: r.left, top: r.top - y, width: r.width, height: r.height });
  g.style.transform = `translateY(${y}px)`; document.body.append(g); if (padGhost) padGhost.remove(); padGhost = g;
  exit(g, g, calm() ? { opacity: 0 } : { transform: `translateY(${r.height}px)` }, calm() ? 140 : PANEL_OUT, PANEL);
}

/* ---- the page ---- */
const nodes = () => { const m = new Map(); for (const p of ['top', 'left', 'right']) for (const n of $(p).children) if (!n.classList.contains('ghost')) m.set(p + ' ' + (n.id || n.dataset.k || n.className.split(' ')[0]), n); return m; };
const seen = r => r.height > 0 && r.bottom > 0 && r.top < innerHeight;
const marks = q => new Set([...document.querySelectorAll('#app ' + q)].map(b => b.dataset.a + ' ' + b.dataset.v));
const drillText = () => { const d = $('drill'); return d ? (d.querySelector('.v') || d).textContent : ''; };
function look() {
  if (!$('drill')) return null;
  const o = { at: new Map(), on: marks('.on'), sel: marks('.sel'), boxes: marks('.f'), drill: drillText(), svg: document.querySelector('#skw>svg:not(.ghost)'), main: $('main').getBoundingClientRect(), top: $('top').getBoundingClientRect() };
  o.view = o.svg && o.svg.innerHTML; for (const [k, n] of nodes()) o.at.set(k, { n, r: n.getBoundingClientRect(), shut: n.classList.contains('shut') });
  return o;
}
// pad: the keypad came or went, so the page keeps its pace. job: another location, from the right (1) or the left (-1). tap: what was tapped.
function play(o, { pad = false, job = null, tap = null } = {}) {
  if (!o) return;
  const now = nodes(), ms = pad ? PANEL_IN : 240, ease = pad ? PANEL : EASE;
  if (job !== null) for (const p of ['left', 'right']) enter($(p), { opacity: 0, transform: `translateX(${job * 16}px)` }, 220, EASE, { opacity: 0 });
  for (const [k, n] of now) {
    const was = o.at.get(k), r = n.getBoundingClientRect(); if (!r.height) continue;
    if (job !== null && !k.startsWith('top')) continue;
    if (!was || !was.r.height) { if (seen(r)) enter(n, { opacity: 0 }, 220); continue; }
    const dx = was.r.left - r.left, dy = was.r.top - r.top;
    if ((Math.abs(dx) > 1 || Math.abs(dy) > 1) && (seen(r) || seen(was.r))) {
      if (Math.abs(dx) > 40 || Math.abs(dy) > innerHeight) enter(n, { opacity: 0 }, 220);
      else enter(n, { transform: `translate(${dx}px,${dy}px)` }, ms, ease);
    }
    if (!k.startsWith('right')) continue;
    if (was.shut !== n.classList.contains('shut')) {
      enter(n.querySelector('.ch'), { transform: `rotate(${was.shut ? -90 : 0}deg)` }, 240);
      if (was.shut) for (const c of n.children) if (!c.classList.contains('hd')) enter(c, { opacity: 0 }, 240);
    }
    // a card that got shorter: its old self fades under the cards that slide up over it
    if (was.r.height - r.height > 4 && seen(was.r)) {
      const g = picture(was.n); g.classList.add('ghost'); Object.assign(g.style, { position: 'absolute', zIndex: -1, left: n.offsetLeft + 'px', top: n.offsetTop + 'px', width: r.width + 'px', height: was.r.height + 'px' });
      n.parentNode.append(g); exit(g, g, { opacity: 0 }, 200);
    }
  }
  // the title, the tabs and the sketch make room for typing on a small screen
  const top = $('top').getBoundingClientRect(), layer = (r, bg) => { const c = document.createElement('div'); c.className = 'ghost clip'; place(c, r); c.style.overflow = 'hidden'; if (bg) c.style.background = 'var(--bg)'; document.body.append(c); return c; };
  if (pad && job === null && o.top.bottom - top.bottom > 4) { const c = layer(o.top, true); exit(c, c, { opacity: 0 }, 140); }
  // the header comes back: what it lies over fades instead of being cut off
  if (pad && job === null && top.bottom - o.top.bottom > 4) {
    const c = layer({ left: 0, top: o.top.bottom, width: innerWidth, height: top.bottom - o.top.bottom });
    for (const [k, was] of o.at) if (!k.startsWith('top') && !was.n.isConnected && was.r.height && was.r.top < top.bottom && was.r.bottom > o.top.bottom) { const g = picture(was.n); place(g, { left: was.r.left, top: was.r.top - o.top.bottom, width: was.r.width, height: was.r.height }); g.style.position = 'absolute'; c.append(g); }
    exit(c, c, { opacity: 0 }, 180);
  }
  if (job === null) for (const [k, was] of o.at) {
    if (k.startsWith('right') || !seen(was.r)) continue; const n = now.get(k); if (n && n.getBoundingClientRect().height) continue;
    const clip = document.createElement('div'), b = k.startsWith('left') ? o.main : null, g = picture(was.n); clip.className = 'ghost clip';
    if (b && b.height) { place(clip, b); clip.style.overflow = 'hidden'; place(g, { left: was.r.left - b.left, top: was.r.top - b.top, width: was.r.width, height: was.r.height }); g.style.position = 'absolute'; } else place(g, was.r);
    clip.style.pointerEvents = 'none'; clip.append(g); document.body.append(clip); exit(clip, clip, { opacity: 0 }, 140);
  }
  for (const f of document.querySelectorAll('#right .f')) if (!o.boxes.has('sel ' + f.dataset.v) && job === null) enter(f, { opacity: 0 }, 220);
  // choices and the box being typed change color softly
  const tint = (q, set, off, on) => { for (const b of document.querySelectorAll('#app ' + q)) { const k = b.dataset.a + ' ' + b.dataset.v, y = b.matches('.on,.sel'); if (y !== set.has(k)) enter(b, y ? off : on, 180, 'ease'); } };
  if (job === null) tint('.c', o.on, { backgroundColor: 'var(--box)', borderColor: 'var(--line)', color: 'var(--tx)' }, { backgroundColor: 'var(--ab)', borderColor: 'var(--ac)', color: 'var(--ac)' });
  tint('.tab', o.on, { backgroundColor: 'var(--card)', borderColor: 'var(--line)', color: 'var(--tx)' }, { backgroundColor: 'var(--bluebg)', borderColor: 'var(--onln)', color: 'var(--blue)' });
  tint('.f', o.sel, { borderColor: 'var(--fline)', boxShadow: '0 0 0 0 var(--ab)' }, { borderColor: 'var(--ac)', boxShadow: '0 0 0 3px var(--ab)' });
  if (o.drill !== drillText()) for (const x of $('drill').querySelectorAll('.v,.s,.m,.w')) enter(x, { opacity: .35 }, 200, 'ease');
  if (tap && tap.isConnected) enter(tap, { scale: '.98' }, 160);
  // the old sketch fades off the new one
  const w = $('skw'), v = w && w.querySelector('svg');
  if (v && o.svg && v !== o.svg && job === null && w.clientWidth && seen(w.getBoundingClientRect()) && v.innerHTML !== o.view) { const g = picture(o.svg); g.classList.add('ghost'); Object.assign(g.style, { position: 'absolute', inset: 0 }); w.append(g); exit(g, g, { opacity: 0 }, 220, 'ease'); }
}

/* ---- sheets and the screenshot view ---- */
let sheetGhost = null, swap = 0;   // swap: the height of the sheet that closed a moment ago, in the same tap
// Call it with the new sheet in place. was: what was in #sheet before, if it was open.
function sheetIn(was) {
  const s = $('sheet'), p = s.firstChild; let h = was ? was.h : swap, y = p.offsetHeight, bg = 'rgba(0,0,0,0)';
  if (was && was.t === p.getAttribute('aria-label')) return;
  if (sheetGhost && sheetGhost.isConnected) { if (!h) { y = Math.min(y, shiftOf(sheetGhost.firstChild)); bg = getComputedStyle(sheetGhost).backgroundColor; } sheetGhost.remove(); } sheetGhost = null; swap = 0;
  if (h) { if (y > h) enter(p, { transform: `translateY(${y - h}px)` }, 280, PANEL); for (const c of p.children) enter(c, { opacity: 0 }, 180); return; }
  s.animate([{ backgroundColor: bg }, {}], { duration: 240, easing: 'ease' });
  // a sheet with a text box stays near its place: the iPhone would scroll the page to find a box that is still off the screen
  if (p.querySelector('#nm')) enter(p, { opacity: 0, transform: 'translateY(24px)' }, 240, EASE, { opacity: 0 }); else enter(p, { transform: `translateY(${y}px)` }, PANEL_IN, PANEL, { opacity: 0 });
}
function sheetOut() {
  const s = $('sheet'), p = s.firstChild; if (!p) return;
  const y = shiftOf(p), h = p.offsetHeight, top = p.scrollTop, bg = getComputedStyle(s).backgroundColor, g = document.createElement('div'); g.className = 'scrim ghost';
  s.getAnimations().forEach(a => a.cancel()); g.append(p); picture(g); document.body.append(g); p.scrollTop = top; if (sheetGhost) sheetGhost.remove(); sheetGhost = g;
  g.animate([{ backgroundColor: bg }, { backgroundColor: 'rgba(0,0,0,0)' }], { duration: PANEL_OUT, easing: 'ease', fill: 'forwards' });
  p.style.transform = `translateY(${y}px)`; exit(g, p, calm() ? { opacity: 0 } : { transform: `translateY(${h}px)` }, calm() ? 140 : PANEL_OUT, PANEL);
  swap = h; setTimeout(() => { swap = 0; });
}
function shotIn() { enter($('shot'), { opacity: 0, scale: '.985' }, 220, EASE, { opacity: 0 }); }
function shotOut() {
  const s = $('shot'); if (!s.firstChild) return; const g = document.createElement('div'); g.className = s.className + ' ghost'; g.append(...s.childNodes); picture(g); document.body.append(g); exit(g, g, { opacity: 0 }, 160);
}

/* ---- touch ---- */
// A key lights up under the finger at once and fades after it, long enough to see on a quick tap.
let lit = null;
const unlit = () => { const k = lit; lit = null; if (k) setTimeout(() => k.classList.remove('hit'), 50); };
document.addEventListener('pointerdown', e => { unlit(); lit = e.target.closest && e.target.closest('.key'); if (lit) lit.classList.add('hit'); });
for (const t of ['pointerup', 'pointercancel']) document.addEventListener(t, unlit);
document.addEventListener('touchstart', () => {}, { passive: true });   // without a listener iOS does not show :active

window.Motion = { look, play, padIn, padOut, sheetIn, sheetOut, shotIn, shotOut, enter, calm };
})();
