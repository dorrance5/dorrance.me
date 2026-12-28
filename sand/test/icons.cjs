// Draws the home screen icons from sand poured by sim.js: a dune in layers under a falling stream.
//   NODE_PATH=<folder with playwright> node sand/test/icons.cjs
const { chromium } = require('playwright'), fs = require('node:fs'), path = require('node:path'), dir = path.join(__dirname, '..');
(async () => {
  const b = await chromium.launch(), p = await b.newPage(); await p.setContent('<canvas></canvas>'); await p.addScriptTag({ path: path.join(dir, 'sim.js') });
  const lut = fs.readFileSync(path.join(dir, 'app.js'), 'utf8').match(/const COLORS = [\s\S]*?\n}\)\);/)[0];
  for (const size of [180, 512]) {
    const url = await p.evaluate(([lut, size]) => { const { M, World } = Sand, LUT = new Function('Sand', lut + ';return LUT')(Sand), n = 30, w = World(n, n);
      for (let k = 0; k < 330; k++) { const i = w.w + 15; if (!w.T[i]) { w.set(i, M.SAND); w.C[i] = k * .72 + Math.random() * 14; } if (!w.T[i + 1]) { w.set(i + 1, M.SAND); w.C[i + 1] = k * .72 + Math.random() * 14; } w.tick(); }
      const c = document.querySelector('canvas'), g = c.getContext('2d'); c.width = c.height = size;
      for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { const i = (y + 1) * w.w + x + 1, v = LUT[w.T[i]][w.C[i]]; g.fillStyle = `rgb(${v & 255},${v >> 8 & 255},${v >> 16 & 255})`; const a = Math.round(x * size / n), q = Math.round(y * size / n); g.fillRect(a, q, Math.round((x + 1) * size / n) - a, Math.round((y + 1) * size / n) - q); }
      return c.toDataURL('image/png'); }, [lut, size]);
    fs.writeFileSync(path.join(dir, `icon-${size}.png`), Buffer.from(url.split(',')[1], 'base64'));
  }
  await b.close();
})();
