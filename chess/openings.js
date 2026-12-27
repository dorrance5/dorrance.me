// Opening names, and the first moves the computer picks from (levels 3 and up). One line each: name | moves.
(function (root) {
'use strict';
const LINES = `King’s Pawn|e4
Queen’s Pawn|d4
English Opening|c4
Réti Opening|Nf3
Bird’s Opening|f4
Larsen’s Opening|b3
Grob Opening|g4
Polish Opening|b4
Van Geet Opening|Nc3
King’s Pawn Game|e4 e5
King’s Knight Opening|e4 e5 Nf3
King’s Gambit|e4 e5 f4
King’s Gambit Accepted|e4 e5 f4 exf4 Nf3 g5
King’s Gambit Declined|e4 e5 f4 Bc5 Nf3 d6
Falkbeer Countergambit|e4 e5 f4 d5
Vienna Game|e4 e5 Nc3
Vienna Gambit|e4 e5 Nc3 Nf6 f4 d5
Bishop’s Opening|e4 e5 Bc4 Nf6 d3
Center Game|e4 e5 d4 exd4 Qxd4 Nc6
Danish Gambit|e4 e5 d4 exd4 c3
Scholar’s Mate Attack|e4 e5 Qh5
Petrov’s Defense|e4 e5 Nf3 Nf6
Petrov’s Defense|e4 e5 Nf3 Nf6 Nxe5 d6 Nf3 Nxe4 d4 d5 Bd3
Philidor Defense|e4 e5 Nf3 d6 d4 exd4 Nxd4 Nf6
Damiano Defense|e4 e5 Nf3 f6
Latvian Gambit|e4 e5 Nf3 f5
Elephant Gambit|e4 e5 Nf3 d5
Open Game|e4 e5 Nf3 Nc6
Ponziani Opening|e4 e5 Nf3 Nc6 c3
Three Knights Opening|e4 e5 Nf3 Nc6 Nc3
Four Knights Game|e4 e5 Nf3 Nc6 Nc3 Nf6
Four Knights Game, Spanish|e4 e5 Nf3 Nc6 Nc3 Nf6 Bb5 Bb4 O-O O-O
Scotch Game|e4 e5 Nf3 Nc6 d4 exd4 Nxd4
Scotch Game, Classical|e4 e5 Nf3 Nc6 d4 exd4 Nxd4 Bc5 Be3 Qf6 c3
Scotch Game, Mieses|e4 e5 Nf3 Nc6 d4 exd4 Nxd4 Nf6 Nxc6 bxc6 e5
Scotch Gambit|e4 e5 Nf3 Nc6 d4 exd4 Bc4
Italian Game|e4 e5 Nf3 Nc6 Bc4
Italian Game, Giuoco Piano|e4 e5 Nf3 Nc6 Bc4 Bc5
Italian Game, Giuoco Pianissimo|e4 e5 Nf3 Nc6 Bc4 Bc5 c3 Nf6 d3 d6 O-O
Italian Game, center attack|e4 e5 Nf3 Nc6 Bc4 Bc5 c3 Nf6 d4 exd4
Evans Gambit|e4 e5 Nf3 Nc6 Bc4 Bc5 b4
Hungarian Defense|e4 e5 Nf3 Nc6 Bc4 Be7
Two Knights Defense|e4 e5 Nf3 Nc6 Bc4 Nf6
Two Knights Defense, Knight Attack|e4 e5 Nf3 Nc6 Bc4 Nf6 Ng5 d5 exd5 Na5
Fried Liver Attack|e4 e5 Nf3 Nc6 Bc4 Nf6 Ng5 d5 exd5 Nxd5 Nxf7
Traxler Counterattack|e4 e5 Nf3 Nc6 Bc4 Nf6 Ng5 Bc5
Two Knights Defense, quiet line|e4 e5 Nf3 Nc6 Bc4 Nf6 d3 Be7 O-O O-O
Ruy Lopez|e4 e5 Nf3 Nc6 Bb5
Ruy Lopez, Morphy Defense|e4 e5 Nf3 Nc6 Bb5 a6 Ba4 Nf6 O-O
Ruy Lopez, Closed|e4 e5 Nf3 Nc6 Bb5 a6 Ba4 Nf6 O-O Be7 Re1 b5 Bb3 d6 c3 O-O h3
Ruy Lopez, Open|e4 e5 Nf3 Nc6 Bb5 a6 Ba4 Nf6 O-O Nxe4 d4 b5 Bb3 d5
Ruy Lopez, Exchange|e4 e5 Nf3 Nc6 Bb5 a6 Bxc6 dxc6 O-O f6
Ruy Lopez, Berlin Defense|e4 e5 Nf3 Nc6 Bb5 Nf6
Ruy Lopez, Berlin Wall|e4 e5 Nf3 Nc6 Bb5 Nf6 O-O Nxe4 d4 Nd6 Bxc6 dxc6 dxe5 Nf5 Qxd8+ Kxd8
Ruy Lopez, Schliemann|e4 e5 Nf3 Nc6 Bb5 f5
Ruy Lopez, Steinitz|e4 e5 Nf3 Nc6 Bb5 d6
Sicilian Defense|e4 c5
Sicilian Defense, Closed|e4 c5 Nc3 Nc6 g3 g6 Bg2 Bg7 d3 d6
Sicilian Defense, Alapin|e4 c5 c3 Nf6 e5 Nd5 d4 cxd4 Nf3
Sicilian Defense, Smith-Morra Gambit|e4 c5 d4 cxd4 c3
Sicilian Defense, Grand Prix Attack|e4 c5 Nc3 Nc6 f4
Sicilian Defense, Moscow|e4 c5 Nf3 d6 Bb5+
Sicilian Defense, Rossolimo|e4 c5 Nf3 Nc6 Bb5
Sicilian Defense, Open|e4 c5 Nf3 d6 d4 cxd4 Nxd4 Nf6 Nc3
Sicilian Defense, Najdorf|e4 c5 Nf3 d6 d4 cxd4 Nxd4 Nf6 Nc3 a6
Sicilian Defense, Najdorf, English Attack|e4 c5 Nf3 d6 d4 cxd4 Nxd4 Nf6 Nc3 a6 Be3 e5 Nb3
Sicilian Defense, Najdorf|e4 c5 Nf3 d6 d4 cxd4 Nxd4 Nf6 Nc3 a6 Bg5 e6 f4 Be7
Sicilian Defense, Dragon|e4 c5 Nf3 d6 d4 cxd4 Nxd4 Nf6 Nc3 g6
Sicilian Defense, Dragon, Yugoslav Attack|e4 c5 Nf3 d6 d4 cxd4 Nxd4 Nf6 Nc3 g6 Be3 Bg7 f3 O-O Qd2 Nc6
Sicilian Defense, Classical|e4 c5 Nf3 d6 d4 cxd4 Nxd4 Nf6 Nc3 Nc6
Sicilian Defense, Scheveningen|e4 c5 Nf3 d6 d4 cxd4 Nxd4 Nf6 Nc3 e6
Sicilian Defense, Sveshnikov|e4 c5 Nf3 Nc6 d4 cxd4 Nxd4 Nf6 Nc3 e5
Sicilian Defense, Accelerated Dragon|e4 c5 Nf3 Nc6 d4 cxd4 Nxd4 g6
Sicilian Defense, Taimanov|e4 c5 Nf3 e6 d4 cxd4 Nxd4 Nc6
Sicilian Defense, Kan|e4 c5 Nf3 e6 d4 cxd4 Nxd4 a6
French Defense|e4 e6
French Defense, Exchange|e4 e6 d4 d5 exd5 exd5
French Defense, Advance|e4 e6 d4 d5 e5 c5 c3 Nc6 Nf3
French Defense, Tarrasch|e4 e6 d4 d5 Nd2 Nf6 e5 Nfd7
French Defense, Winawer|e4 e6 d4 d5 Nc3 Bb4 e5 c5
French Defense, Classical|e4 e6 d4 d5 Nc3 Nf6 Bg5 Be7
French Defense, Rubinstein|e4 e6 d4 d5 Nc3 dxe4 Nxe4 Nd7
Caro-Kann Defense|e4 c6
Caro-Kann Defense, Advance|e4 c6 d4 d5 e5 Bf5 Nf3 e6
Caro-Kann Defense, Exchange|e4 c6 d4 d5 exd5 cxd5 Bd3
Caro-Kann Defense, Panov Attack|e4 c6 d4 d5 exd5 cxd5 c4 Nf6 Nc3
Caro-Kann Defense, Classical|e4 c6 d4 d5 Nc3 dxe4 Nxe4 Bf5 Ng3 Bg6
Caro-Kann Defense, Fantasy|e4 c6 d4 d5 f3
Scandinavian Defense|e4 d5
Scandinavian Defense|e4 d5 exd5 Qxd5 Nc3 Qa5 d4 Nf6
Scandinavian Defense, Modern|e4 d5 exd5 Nf6
Alekhine’s Defense|e4 Nf6 e5 Nd5 d4 d6 Nf3
Alekhine’s Defense|e4 Nf6
Pirc Defense|e4 d6 d4 Nf6 Nc3 g6
Modern Defense|e4 g6
Nimzowitsch Defense|e4 Nc6
Owen’s Defense|e4 b6
Queen’s Pawn Game|d4 d5
London System|d4 d5 Bf4 Nf6 e3 c5 c3 Nc6 Nd2
London System|d4 d5 Nf3 Nf6 Bf4
London System|d4 Nf6 Bf4
Colle System|d4 d5 Nf3 Nf6 e3 e6 Bd3
Queen’s Gambit|d4 d5 c4
Queen’s Gambit Accepted|d4 d5 c4 dxc4 Nf3 Nf6 e3 e6 Bxc4 c5
Queen’s Gambit Accepted|d4 d5 c4 dxc4
Queen’s Gambit Declined|d4 d5 c4 e6
Queen’s Gambit Declined, Orthodox|d4 d5 c4 e6 Nc3 Nf6 Bg5 Be7 e3 O-O Nf3
Queen’s Gambit Declined, Exchange|d4 d5 c4 e6 Nc3 Nf6 cxd5 exd5 Bg5
Tarrasch Defense|d4 d5 c4 e6 Nc3 c5
Slav Defense|d4 d5 c4 c6
Slav Defense|d4 d5 c4 c6 Nf3 Nf6 Nc3 dxc4 a4 Bf5
Semi-Slav Defense|d4 d5 c4 c6 Nf3 Nf6 Nc3 e6
Albin Countergambit|d4 d5 c4 e5
Chigorin Defense|d4 d5 c4 Nc6
Blackmar-Diemer Gambit|d4 d5 e4 dxe4 Nc3 Nf6 f3
Indian Defense|d4 Nf6
Trompowsky Attack|d4 Nf6 Bg5
Nimzo-Indian Defense|d4 Nf6 c4 e6 Nc3 Bb4
Nimzo-Indian Defense|d4 Nf6 c4 e6 Nc3 Bb4 e3 O-O Bd3 d5 Nf3 c5
Queen’s Indian Defense|d4 Nf6 c4 e6 Nf3 b6 g3 Ba6
Queen’s Indian Defense|d4 Nf6 c4 e6 Nf3 b6
Bogo-Indian Defense|d4 Nf6 c4 e6 Nf3 Bb4+
Catalan Opening|d4 Nf6 c4 e6 g3 d5 Bg2 Be7 Nf3 O-O
Catalan Opening|d4 Nf6 c4 e6 g3
King’s Indian Defense|d4 Nf6 c4 g6 Nc3 Bg7
King’s Indian Defense, Classical|d4 Nf6 c4 g6 Nc3 Bg7 e4 d6 Nf3 O-O Be2 e5 O-O Nc6
King’s Indian Defense, Sämisch|d4 Nf6 c4 g6 Nc3 Bg7 e4 d6 f3
Grünfeld Defense|d4 Nf6 c4 g6 Nc3 d5
Grünfeld Defense, Exchange|d4 Nf6 c4 g6 Nc3 d5 cxd5 Nxd5 e4 Nxc3 bxc3 Bg7
Benoni Defense|d4 Nf6 c4 c5 d5 e6 Nc3 exd5 cxd5 d6
Benoni Defense|d4 Nf6 c4 c5
Benko Gambit|d4 Nf6 c4 c5 d5 b5
Budapest Gambit|d4 Nf6 c4 e5
Old Benoni Defense|d4 c5
Englund Gambit|d4 e5
Dutch Defense|d4 f5
Dutch Defense, Leningrad|d4 f5 g3 Nf6 Bg2 g6
English Opening, Symmetrical|c4 c5
English Opening, Symmetrical|c4 c5 Nc3 Nc6 g3 g6 Bg2 Bg7
English Opening, Reversed Sicilian|c4 e5
English Opening, Four Knights|c4 e5 Nc3 Nf6 Nf3 Nc6 g3
King’s Indian Attack|Nf3 d5 g3 Nf6 Bg2
Réti Gambit|Nf3 d5 c4
Fool’s Mate|f3 e5 g4 Qh4#`.split('\n').map(l => l.split('|'));

const C = root.Chess || require('./rules.js');
// Lines a sensible computer shouldn't choose for itself
const ODD = /Grob|Polish|Van Geet|Scholar|Damiano|Latvian|Elephant|Englund|Fool|Traxler|Falkbeer|Albin|Bird|Danish|Owen|Nimzowitsch D|Fried/;
let names = null, book = null;
const key = p => p.h1 + ':' + p.h2;
function build() {
  names = new Map(); book = new Map();
  for (const [name, line] of LINES) {
    const pos = new C.Position(), good = !ODD.test(name);
    for (const s of line.split(' ')) {
      const m = pos.parse(s); if (m === undefined) throw new Error(`${name}: ${s}`);
      if (good) { const k = key(pos), l = book.get(k) || book.set(k, []).get(k); l.push(C.uci(m)); }
      pos.make(m);
    }
    names.set(key(pos), name);
  }
}
const Openings = {
  LINES,
  name(pos) { if (!names) build(); return names.get(key(pos)) || null; },
  // A book move as uci, or null. Moves that start more lines come up more often.
  pick(pos, random = Math.random) { if (!book) build(); const l = book.get(key(pos)); return l ? l[random() * l.length | 0] : null; }
};
if (typeof module !== 'undefined' && module.exports) module.exports = Openings; else root.Openings = Openings;
})(typeof self !== 'undefined' ? self : globalThis);
