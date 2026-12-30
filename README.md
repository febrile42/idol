# Clockwork Idol

A mobile-first clockwork idle game (codename and repo name `idol`): you are the mechanism inside a dormant brass automaton.
The whole game ships as one self-contained HTML file (vanilla JS, Canvas, WebAudio; no libraries, no assets).

Live: https://idol.joshgister.com

## Layout

- `src/` — sources, concatenated in filename order. `02-balance.js` holds every tunable number and all named content.
  The Guide (More → Guide) is two files: `38-guide-content.js` writes every topic from `I.BAL` and the live state, with no
  DOM, and `39-guide.js` / `39-guide.css` draw the list, the topic sheets and the "?" buttons. `tools/test-guide.js` checks
  the Guide's statements against the game.
- The Clocktower (the layer after Lucid) is `08-tower.js` (DOM-free logic, `I.tower`), `22-dial.js` (the dial painter),
  `23-towerstage.js` (the clock on the stage) and `36b-tower.js` / `36b-tower.css` (its tab). `CLOCKTOWER.md` is its design contract; Hours I to VIII are built.
- `dist/idol.html` — the built game, committed. CI fails if it is stale.
- `CONTRACT.md` — state shape, formulas, module APIs. `PACING.md` — measured milestone times.
- `EVENTS.md` — the play statistics the live site sends to Umami (`src/97-analytics.js`), and how to read them.
- `tools/` — Node tests, the headless pacing bot, browser smoke test and profiling scripts.
- `deploy/` — the static-asset Worker config. Only `deploy/public/` is uploaded.
  Beside the game it holds the app manifest, the icons (drawn by `tools/make-icons.js`) and `sw.js`, the service worker
  that makes it installable and playable offline. `src/98-pwa.js` links them in only when the file is served over http(s).
  `deploy/publish-staging.sh` puts the checked-out commit on idol-staging.joshgister.com, a separate Worker with its own saves.

## Working on it

```sh
node build.js                                   # src/ -> dist/idol.html
for t in core layers body endgame save format tower; do node tools/test-$t.js; done
node tools/test-guide.js                         # the Guide says what the game does
PW=/path/to/node_modules/playwright node tools/smoke.js
node tools/bot.js --policy greedy --until overhaul --line --quiet   # pacing
node tools/test-balance.js                                          # whole games against tools/balance.json (minutes; --update after a change that is meant)
NODE_PATH=/path/to/node_modules node tools/perf2-bench.js dist/idol.html 1 --state=retemper   # Rewind benchmark: one JSON line
#   also --state=keep and --mode=idle; second argument is the CPU throttle; usage and gates are at the top of the file
```

Tap the title seven times in the game for the dev panel (game-speed multiplier).

## Shipping

Branch, open a PR into `main`; CI runs the tests, the build check and the browser smoke test.
Merging to `main` deploys to idol.joshgister.com and verifies the live file matches the build.
The deploy needs a `CLOUDFLARE_API_TOKEN` repo secret; without one the Deploy job is skipped.
`deploy/publish.sh` does the same by hand.

## Licence

All rights reserved; see `LICENSE`. The source is here to read, not to copy or republish.
