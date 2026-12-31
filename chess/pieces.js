// The piece set, drawn for this app on a 100 x 100 grid. --pf is the fill, --ps the outline, --pd the inner lines.
(function (root) {
'use strict';
const base = '<path d="M25 80h50c4 0 6 3 6 6v5H19v-5c0-3 2-6 6-6z"/>';
const P = {
  1: `<path d="M39 47h22c3 0 4 5 1 7-3 1-4 2-4 5 1 9 6 16 12 21H30c6-5 11-12 12-21 0-3-1-4-4-5-3-2-2-7 1-7z"/><circle cx="50" cy="34" r="14"/>${base}`,
  2: `<path d="M31 80c-1-14 6-21 13-28 3-3 4-6 4-9-5 6-11 6-15 10-2 3-5 5-8 3l-5-5c-2-2-2-5 0-7 5-6 7-13 10-19 1-3 3-5 6-7l-1-9c0-2 2-3 4-2l10 7c19 1 31 19 30 43 0 9-1 16-3 23z"/><path class="d" d="M51 21c14 4 21 17 20 36 0 7-1 12-2 17"/><circle class="e" cx="39.500" cy="29" r="3.400"/><path class="d" d="M25.500 46.500l2-2"/>${base}`,
  3: `<path d="M37 63h26c1 7 4 12 9 17H28c5-5 8-10 9-17z"/><path d="M50 19c10 7 18 17 18 28 0 7-3 12-7 16H39c-4-4-7-9-7-16 0-11 8-21 18-28z"/><circle cx="50" cy="14" r="6"/><path class="d" d="M50 34v16M42 42h16"/><path class="d" d="M39 63h22"/>${base}`,
  4: `<path d="M34 41h32l4 39H30z"/><path d="M26 17c0-2 1-3 3-3h8c2 0 3 1 3 3v6h5v-6c0-2 1-3 3-3h4c2 0 3 1 3 3v6h5v-6c0-2 1-3 3-3h8c2 0 3 1 3 3v15c0 3-1 4-3 6l-5 3H34l-5-3c-2-2-3-3-3-6z"/><path class="d" d="M36 41h28"/>${base}`,
  5: `<path d="M50 21l8 24 12-20 1 24 15-14-11 33c-2 4-2 8-1 12H26c1-4 1-8-1-12L14 35l15 14 1-24 12 20z"/><circle cx="50" cy="15" r="6"/><circle cx="30" cy="20" r="5.500"/><circle cx="70" cy="20" r="5.500"/><circle cx="13" cy="31" r="5.500"/><circle cx="87" cy="31" r="5.500"/><path class="d" d="M29 68c14-4 28-4 42 0"/>${base}`,
  6: `<path d="M46 6h8v7h7v8h-7v10h-8V21h-7v-8h7z"/><path d="M50 40c-4-7-11-11-19-10-11 1-17 11-14 21 2 9 9 14 10 21v8h46v-8c1-7 8-12 10-21 3-10-3-20-14-21-8-1-15 3-19 10z"/><path d="M50 25c6 5 8 11 6 17l-6 9-6-9c-2-6 0-12 6-17z"/><path class="d" d="M28 69c14-4 30-4 44 0"/>${base}`
};
const sprite = '<svg width="0" height="0" style="position:absolute" aria-hidden="true">' + Object.entries(P).map(([k, v]) => `<symbol id="p${k}" viewBox="0 0 100 100"><g class="pc">${v}</g></symbol>`).join('') + '</svg>';
// piece as in rules.js: 1 to 6, black adds 8
const svg = p => `<svg class="piece ${p >> 3 ? 'black' : 'white'} p${p & 7}" viewBox="0 0 100 100" aria-hidden="true"><use href="#p${p & 7}"/></svg>`;
const Pieces = { P, sprite, svg };
if (typeof module !== 'undefined' && module.exports) module.exports = Pieces; else root.Pieces = Pieces;
})(typeof self !== 'undefined' ? self : globalThis);
