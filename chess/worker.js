// Runs the engine away from the page. One request at a time; the page ends this worker to stop a search.
importScripts('rules.js', 'hex.js', 'engine.js', 'openings.js');
onmessage = ({ data: { id, job, hex, start, moves, level, time } }) => {
  const pos = new (hex ? Hex : Chess).Position(start);
  for (const u of moves) pos.make(pos.find(u));
  let r;
  if (job === 'play') { const b = !hex && level >= 3 && Openings.pick(pos); r = b ? { move: b, book: true } : Engine.play(pos, level); }
  else r = Engine.think(pos, { time });
  postMessage({ id, ...r });
};
