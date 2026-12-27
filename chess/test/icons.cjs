// Draws the app icon: NODE_PATH=<folder with playwright> node chess/test/icons.cjs
const { chromium } = require('playwright'), path = require('node:path'), { P } = require('../pieces.js');
(async () => {
  const b = await chromium.launch(), p = await b.newPage();
  for (const n of [180, 512]) {
    await p.setViewportSize({ width: n, height: n });
    await p.setContent(`<style>body{margin:0;background:#F7E6B8}svg{display:block;width:100vw;height:100vh}.pc{fill:#1B2748;stroke:#1B2748;stroke-width:4;stroke-linejoin:round;stroke-linecap:round}.d{fill:none;stroke:#F2E6C6;stroke-width:3.4}.e{fill:#F2E6C6;stroke:none}</style>
      <svg viewBox="0 0 100 100"><path fill="#DDA743" d="M50 0h50v50H0v50h50z"/><g class="pc" transform="translate(9.500 7) scale(.82)">${P[2]}</g></svg>`);
    await p.screenshot({ path: path.join(__dirname, `../icon-${n}.png`) });
  }
  await b.close();
})();
