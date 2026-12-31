# dorrance.me

This is a static site of small phone apps. Cloudflare Pages (project `dorrance5`) deploys every push to `main` and serves dorrance.me. The GitHub Pages workflow `.github/workflows/static.yml` runs only by hand. The owner is the only user.

## Push rule

- Push every finished change to `main`. Do not ask first. The owner gave this permission for all sessions.
- Run the checks for the app before you push. Push only when they pass.
- If the session has its own branch, push that branch too.
- Do not rewrite the history of `main`. Fast-forward it or add commits.
- After the push, check that the "Cloudflare Pages" check on the commit succeeds: `curl https://api.github.com/repos/dorrance5/dorrance.me/commits/<sha>/check-runs`. Preview copies are at `<hash>.dorrance5.pages.dev`.

## Costs

- The site must cost nothing to run. The only bill is the yearly renewal of the domain `dorrance.me` at Cloudflare Registrar.
- Use only free services on free plans. Do not start a trial, a paid plan or a paid API, and do not add a payment method.
- Ask the owner before you add a service, an API key or a Cloudflare binding. Today the site uses only Cloudflare Pages, GitHub Pages (by hand only), GitHub Actions, the GitHub API (from the Worker), Cloudflare DNS, one Cloudflare Worker with one KV namespace and the owner's Google Apps Script (Parking), and a Durable Object in that Worker for online chess (the owner said yes on 2026-12-27; SQLite storage only, the Free plan has no other kind).
- GitHub: keep the repository public. Pages and Actions are free for public repositories. In workflows, use only standard runners such as `ubuntu-latest`. Larger runners cost money even for public repositories. Do not use Git LFS.
- Cloudflare Pages free plan: 500 builds a month (each push and each Recipes save is one), 20,000 files and 25 MiB a file.
- Keep the published site under 1 GB. Put photos in as small JPEGs.
- Cloudflare: the account stays on the Workers Free plan. On that plan, a request over a limit fails with an error. It is never billed. Do not move to Workers Paid.
- The Worker must fit the free limits: 100,000 requests a day and 10 ms of CPU for each request. For KV: 100,000 reads, 1,000 writes, 1,000 deletes and 1,000 lists a day, and 1 GB stored. Do not put a KV write, delete or list on a request that runs often, such as loading a page.
- If a change does not fit a free limit, change the design so it fits. Do not upgrade a plan.

## Layout

- Each app is a folder with its own `index.html`, `manifest.json` and `sw.js`.
- Converter, Counter, Parking, Triangle and Road Trip use `shared/base.css` and `shared/base.js`. Calculator and TV Mount use only `shared/base.js`. A change in `shared/base.js` affects all seven apps.
- `calculator/calc.js` is Calculator's math and number entry (global `Core`), with no page code. `calculator/index.html` draws it. The page is the owner's own from-scratch design of 2026-12-24, with its own colors and a script that places every key (`layout()`). It does fractions only: no feet key, no units. × and ÷ go before + and −.
- `tvmount/` is the owner's own design of 2026-12-24, with its own styles and keypad. `solver.js` takes every number that is typed, in any box, and works out the rest as linear equations; it has no page code. It hands the solved heights to `geometry.js`, which places the plate, studs, recessed box and viewing angle and writes the warnings. `store.js` only reads what the older app saved (`tvmount.data`, read once into `tvmount.jobs`, never changed) and keeps the form of saved TVs and mounts. Its rules: a standard TV size is an estimate and never gives a drill height; a half-typed number is never a number; sag always counts; a saved mount never changes the TV; heights over a mantle that isn't level count from its center line.
- `tvmount/motion.js` is how TV Mount moves. `app.js` draws the page anew on every change, so `Motion.look()` before the draw and `Motion.play()` after it slide what moved and fade what is new or gone. Keep it short (keypad and sheets 260 to 360 ms, the rest under 250), only position and opacity, never in the way of a tap, and fades only with Reduce Motion. The keypad lies over the page (`--kh` is its height) and the page keeps the tapped box where it is unless it would be hidden (`hold`, `reveal`). The owner wants the drill height small: one line while typing (`.slim`) and always one line on the open phone (`.two`). Scrolling down folds the title, buttons and locations away and leaves the slim drill height; scrolling up or reaching the top brings them back (`setFold`, on every screen size, as the owner asked). The top lies over the panes, and `--th` on each pane is the room kept for it. One finger on the sketch scrolls the page unless it is zoomed with more to show that way. The scrollers have no scroll bar, because a home screen app draws it 84 px in, over the boxes. The keypad types on `pointerdown`, not `click` (two thumbs overlap, fingers roll), and by where a key comes to rest, so typing works while the keypad still slides; Done and the arrows act when the finger lifts. A second quick tap in the same place is dropped when the first one put something else there. While typing, numbers change at once with no fade. Dragging the page either way puts the keypad away (`dropped`); the page is drawn anew only once it rests, never under a moving finger. `tvmount/test/flows.cjs` checks all of this with real touches (Chromium only).
- `shared/account.js` is the dorrance.me sign-in. Only pages that load it use it (Recipes and Road Trip). It does not affect the other apps above.
- All apps share one theme setting, the `theme` key in localStorage.

## Design

- The TV Mount before 2026-12-25 is the model for how every app on `shared/base.css` looks. `docs/design-handoff.md` tells how they were restyled. Calculator and today's TV Mount have designs of their own.
- Wide screens, like the open iPhone Duo (upright or sideways; closed it is narrower): at `min-width:560px` an app may use two panes. Converter and Counter do (Converter sideways from 800 px swaps them: every unit on the left, the amount, the answer and its keypad on the right; while the keypad is open its category bar moves its buttons left of it); Triangle does only in landscape (open upright keeps the phone layout, on purpose). TV Mount picks its layout in `sizeOf()`: two panes sideways and open upright (sketch and results left, boxes right), one on the closed phone, where the drill height stays at the top. Its own keypad keys may lie under Lens's buttons, as in Calculator; nothing else may. Recipes: from 640 px ingredients and steps both show side by side with no tab bar (the open Duo, upright and sideways); sideways from 800 px (or any width from 900 px) the box stays on the left, 384 px wide with the tab bar under it, and the recipe sits beside it, showing the last opened recipe or "Pick a recipe" (`html.side`). Road Trip sideways from 800 px moves its tab bar to a rail on the right and puts Stats, Expenses and More in two columns. Calculator puts the display and whole numbers left, the fraction pads in the middle and the operators right from 600 px wide when the screen is wider than tall. Its keys use the whole screen. The clock and Lens's buttons may cover some of them; the owner chose that over smaller keys. Lens moves `<button>`s that lie under its controls to the left, over other keys (a guess from the owner's screenshot; Lens doesn't document it), so the operator keys are `<div>`s and `pin()` holds every key in place. Its menu (history, theme, home link) slides in from the left and copies its colors from `shared/base.css`. Below that, keep the phone layout as it is. Two apps side by side on the open Duo get about 385 px each, so they show the phone layout. The Duo's four tested screen sizes (closed, open, open sideways, split) are defined once in `test/devices.cjs`, the only place to change them (measured in iOS Safari: closed 382, open 669, open sideways 951, split 385; the keyboard-up heights are there too). Closed sideways (594) isn't tested because the owner doesn't use it. Calculator, Converter, Counter, Recipes, Triangle and TV Mount check closed, open and open sideways; Road Trip checks all four.

- The owner opens the apps from home screen icons and in Lens, a browser. Both give the page the Duo's whole screen (closed 466 × 678, open sideways 951 × 669, `wholeScreen` in `test/devices.cjs`). The upright status strip (camera, clock, battery) then covers the top right corner, 84 px wide and 205 px tall (open sideways about 115). A home screen app gets it as a right inset of 84 along the whole edge. In Lens its round buttons also cover the bottom right. Lens reports safe areas of 0 even with the camera over the page, and zooms pages to 90% (518 × 753), so `shared/base.css` goes by the page's size: `--strip` (top right corner), `--band` (the whole right side, kept clear by `body`, sheets and the keypad) and `--top`. Use them instead of the insets. TV Mount has its own copy. Open upright from the home screen, iOS starts the page below the clock, about 82 px down (owner's screenshots of 2026-12-25; Lens upright is still unseen), so TV Mount adds no top space there. `100vh` still counts those 82 px (WebKit bug 316008), so a page as tall as `100vh` loses its bottom row; TV Mount fixes `#app` to the visible page instead (`--cut`). Turned sideways, or opened sideways, iOS may keep those 82 px as an empty band over the page (WebKit bug 336512, owner's screenshot of 2026-12-26). The page can't draw there, so since 2026-12-26 TV Mount asks for `black-translucent`: the page goes behind the clock and clears it with `env(safe-area-inset-top)`, and `.clock` keeps that part dark in Day, because the clock is white there. iOS reads this only when an icon is added, so an older icon still works the old way; keep both working (`clock` in the browser checks). The other apps still use `default`. Calculator does not use them. Recipes (`--sr`, `--st`) and the home page have copies of these rules.
- Every app on `shared/base.css` except Calculator has its name at the top left and its menu button at the top right. Counter's +, Edit and sort are in a bottom bar built like Converter's category bar (`#bar`); like every bottom bar it hides while the phone keyboard is up (`html.kb`), as in Road Trip.
- A scrolled `main` fades out over 16 px under the header: `shared/base.js` sets `.scrolled`, `shared/base.css` masks it. A page with a sticky pane on the left sets `--nofade` to its width (Triangle sideways) so that pane stays crisp.
- The shared keypad (`shared/keypad.js`, `shared/keypad.css`) is used by Converter and Triangle. Its feet key reads `ft`.

- iPhone home screen apps on iOS 26 (WebKit bug 301108): a page shorter than the screen gets a viewport cut short by the status bar, and nothing shows under it. Each app keeps its page at least the screen's height in `@media (display-mode:standalone)` (`shared/base.css`, Calculator, Recipes, the home page); keep that rule when you change page heights. Since iOS 26.1 a page cannot clear the haze behind the status bar; start content below it.

## Choices

- Menu bars and tab bars go at the bottom or on the right side, never on the left or at the top. One exception: Calculator's menu button is at the top left, so the number on the right never runs under it.
- TV Mount only: in every row of choice buttons, put the default option on the left. This is not a site-wide rule.

## Offline cache

- When you change a file that an app uses, increase `CACHE` in the `sw.js` of that app. Example: `tvmount-v6` becomes `tvmount-v7`.
- The home page has its own `sw.js` at the top of the site. Increase its `CACHE` when you change `index.html`, an app icon on it, or `photos/cat-thumb.jpg`. It answers only for the files in its list; everything else goes to the network.
- Recipes has `recipes/sw.js`. Increase its `CACHE` when you change a file in `recipes/` other than `recipes.json`, or `shared/account.js`. It never caches `recipes.json` or `/api/`.
- A page looks for a new version when it loads and when it comes back from the background (iOS keeps home screen apps open).
- After an update the page shows "Updated · Tap to reload". The new version is in the cache once that shows.

## TV Mount checks

- Run the unit tests: `node --test tvmount/test/*.test.js`
- Run the browser checks: `NODE_PATH=<folder with playwright> node tvmount/test/flows.cjs`
- Make the screenshots: `NODE_PATH=<folder with playwright> node tvmount/test/shots.cjs <output folder>`
- Look at the screenshots before you push.
- The browser scripts ask for WebKit. If only Chromium is installed, make a `playwright` module that exports `chromium` as `webkit`, and put it on `NODE_PATH`.

## Checks for the other apps and the home page

- Each has browser checks. Run the ones for what you changed: `NODE_PATH=<folder with playwright> node <app>/test/flows.cjs` for Calculator, Converter, Counter, Parking and Triangle, and `node test/flows.cjs` for the home page.
- `NODE_PATH=<folder with playwright> node test/strip.cjs [output folder]` checks every app on the Duo's whole screen: no control starts under the status strip or Lens's buttons. Calculator's covered keys are listed but do not fail. Run it after a layout change in any app.
- Calculator has unit tests too: `node --test calculator/test/*.test.js`. Screenshots: `NODE_PATH=<folder with playwright> node calculator/test/shots.cjs <output folder>`.
- A change in `shared/` affects Calculator, Converter, Counter, Parking, Triangle, TV Mount and Road Trip. Run the checks of all seven.
- Each one also checks the offline cache: the page opens with the network off, and an update shows "Updated · Tap to reload".

## Recipes

- `recipes/` is a standalone page, not one of the apps. It has no `manifest.json`. It has a `sw.js` so it opens offline (see Offline cache). The home page links it with the apps; its icon there is `docs/icons/recipes-home.svg`, rendered by `docs/icons/render.cjs`.
- `recipes/recipes.json` is the only copy of the recipes. The page saves to it through the API Worker (`worker/recipes.js`), which holds the GitHub token. `docs/recipes-handoff.md` has the data format.
- Run the unit tests: `node --test recipes/test/*.test.js`
- Run the browser checks: `NODE_PATH=<folder with playwright> node recipes/test/flows.cjs`
- Make the screenshots: `NODE_PATH=<folder with playwright> node recipes/test/shots.cjs <output folder>`
- Render the icons: `NODE_PATH=<folder with playwright> node docs/icons/render-recipes.cjs`
- Each recipe in `recipes/recipes.json` has an `owner`: the name of the account it belongs to. When you add a recipe from chat, set `owner` to the person it is for, and leave out `shared` unless they do not want it shared (`"shared": false`). `docs/recipes-handoff.md` has the format.
- `recipes/import.txt` tells AI assistants how to make an import file. Keep it in step with `parseImport` in `recipes/data.js`.
- The browser checks and most unit tests use `recipes/test/fixture-recipes.json`, a frozen copy of the book, so edits to `recipes/recipes.json` do not break them.

## Road Trip

- `roadtrip/` tracks household cars, fill-ups, expenses and reminders. Private data lives in the existing Worker KV, never in the public repository.
- `roadtrip/data.js` is shared with the Worker. Changes to it require a Worker deploy. `roadtrip/import.js` runs only in the browser.
- Import accepts Road Trip CSV files or their ZIP export. Reimport skips existing records, including archived ones. Keep real exports and screenshots of real data outside the repository; tests use fictional `roadtrip/test/fixture.json`.
- Unit tests: `node --test roadtrip/test/*.test.js`
- API tests: `node --test worker/test/*.test.js`
- Browser checks: `NODE_PATH=<folder with playwright> node roadtrip/test/flows.cjs` (includes the Duo sizes from `test/devices.cjs`, offline edits and updates).
- Screenshots: `NODE_PATH=<folder with playwright> node roadtrip/test/shots.cjs <output folder outside the repository>`. Look at them before pushing.
- Increase `roadtrip/sw.js` CACHE after changing Road Trip files or shared files it uses.

## Chess

- `chess/` stands alone, with its own design. It uses nothing from `shared/` except the `theme` key. The owner said it doesn't need to fit in (2026-12-27). The home page has a key for it; its glyph there is the knight from `pieces.js`, copied inline.
- `rules.js` has the rules, FEN, SAN and PGN. `engine.js` is the computer player, written for this app, and runs in `worker.js`. `openings.js` has the opening names and the computer's first moves. `pieces.js` has the piece drawings. `app.js` is the page. The first three and `hex.js` have no page code.
- The hexagonal board (`hex.js`, the owner sent a photo of one on 2026-12-31) is Gliński's chess: 91 cells, no j file, stalemate gives ¾ of a point. `Hex.Position` extends the one in `rules.js` and uses the same move numbers, so the engine, review, saving and online play serve both. `G.hex` marks such a game, and `R` in `app.js` is `Chess` or `Hex`. `hexEval` in `engine.js` has its values. `xy()`, `cw` and `ch` place cells and pieces on both boards. Its pieces are smaller on purpose, because the cells are low (the owner found the first spacing weird).
- `LEVELS` in `engine.js` sets how each level plays. `app.js` has its own list of the level names.
- Online games: `online.js` keeps the connection, `worker/chess.js` holds each game in a Durable Object (`ChessGame`) and checks every move with `chess/rules.js` or `chess/hex.js`. So a change to either needs a Worker deploy too. The server's game is the true one; `heard()` in `app.js` brings the phone in line with it. A game is deleted a day after its last move (the owner's choice). A seat is taken only by a tap on Join, because a link preview may run the page.
- Online checks: `NODE_PATH=<folder with playwright> node chess/test/online.cjs [folder for screenshots]` runs the real Worker on this computer with `wrangler dev`, two phones and lost connections.
- `playFinale()` is the end of a game (lines to the king, the king falls, the banner on the half without the king, confetti for a win). It plays once, when the game ends, never for a game that is opened again.
- A tap on a piece of the other side shows its moves in red (`look()`, `peek`), on both boards. It never moves anything. Your own pieces never show red, also not while you wait (the owner called that a bug).
- The board acts on pointer events. A touch that opens the promotion choice must not also press it (`press` in `askPromo`).
- The status strip rules (`--band`, `--top`, `--cut`) are copies in `chess/style.css`.
- Saved in localStorage: `chess.game`, `chess.games` (the last 60), `chess.rec` and `chess.set`.
- Unit tests: `node --test chess/test/*.test.js`. Browser checks: `NODE_PATH=<folder with playwright> node chess/test/flows.cjs [folder for screenshots]`. Icons: `node chess/test/icons.cjs`.
- Increase `CACHE` in `chess/sw.js` after any change in `chess/`. Files are served only from the cache, so a change without it never shows.

## Sand

- `sand/` is a falling sand game. It stands alone and uses nothing from `shared/`. Since 2026-12-28 it is a remake of the Project Sand iPhone app, at the owner's wish and from the owner's screenshots: two rows of buttons under the sand, pop-ups over them, and sheets for scenes and settings. The app's paid parts (Undo, more brushes and shapes, unlimited saves) are simply in it. Rocket and Cloner are our own; the owner likes the rockets.
- `engine/` holds files of the open source Project Sand (github.com/joshdon/ProjectSand) with no changes: materials, explosions, zombies, helpers, and matter-js (MIT) for the zombies. Do not edit them; to update them, copy the new files. They are under the GNU GPL version 3, so all of `sand/` is: keep `LICENSE`, `README.md` and the notices.
- `sim.js` has the world around the engine: its size, the game loop, the brushes, the spigots, the floor, saving, the hand, the discoveries (`FINDS`), Rocket and Cloner. It loads before the engine. `app.js` is the page: drawing, glow, fingers, zoom, shapes (`SHAPES`) and the panel. A grain's color is also its material, so the colors can't be changed on their own.
- All these scripts share one global scope with the engine, so a new name at the top of `app.js` must not be one of the engine's (`elements` is taken).
- The elements are in a small window (`#win`, `materials()`) that stays open while the game runs and you draw, and moves by its top. The owner asked for it on 2026-12-28: do not cover the sand with a list again.
- Zombies have health (`wear()`, `hurt()` in `sim.js`) and a bar over the head (`health()` in `app.js`, a switch in Settings). At 0 a new one comes.
- `scenes.js` has the 15 sample scenes, each drawn by code at the size of the screen (`sketch()`). They are our own versions of the ones in the app. The disk button opens Scenes: the owner's own and the samples. Loading one also sets the spigots, the zombies and the floor; Undo brings them back.
- The floor has its own button on the panel (the owner's wish).
- One finger draws, two zoom and move the view. The status strip rules (`--band`, `--pb`, `--top`) are copies in `index.html`; the sand itself may run under the clock on purpose.
- The number of grains stays about the same on every screen (`fit()`), so opening the phone makes them bigger. In localStorage: `sand.world`, `sand.set`, `sand.found`, `sand.tip`. Saved pictures and the checkpoint are in IndexedDB (`sand`). Saved pictures hold the materials' numbers: add new ones at the end.
- Unit tests: `node --test sand/test/*.test.js`. Browser checks: `NODE_PATH=<folder with playwright> node sand/test/flows.cjs [folder for screenshots]`. The icons are kept as they are.
- Increase `CACHE` in `sand/sw.js` after any change in `sand/`. Set the `?v=` numbers of the scripts in `sand/index.html` to the same number, and `VERSION` in `app.js` and in the last script of `index.html` (a unit test checks it): Cloudflare lets browsers keep a script for 4 hours, and on 2026-12-28 the owner's phone paired a new page with old scripts and showed empty buttons. Files are served only from the cache. A new version loads by itself once the page is out of sight.

## Accounts and the API Worker

- `worker/` is the API Worker on `dorrance.me/api/*`: the TV Mount library, the dorrance.me accounts (`worker/auth.js`), the Recipes saves and online chess (`worker/chess.js`). `docs/accounts.md` tells how the accounts work and how to use them in an app.
- Run the Worker checks: `node --test worker/test/*.test.js`
- A push does not deploy the Worker. After a change in `worker/`, run the Worker checks and the checks of the apps that use the changed routes, then run `npx wrangler deploy` in `worker/`. In a cloud session with the owner's Cloudflare token saved as a network secret, put `CLOUDFLARE_API_TOKEN=proxy-injected NODE_USE_ENV_PROXY=1` before the command. Then check that `https://dorrance.me/api/tvmount/lib` still answers.
- `recipes/meals.js` is part of the Worker too: `worker/meals.js` imports it for the Recipes meal plan. A change to it needs the same Worker checks and deploy.

## Commits

- Start the commit title with the app name, for example `TV Mount: measure to the soundbar bottom`.
