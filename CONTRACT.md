# idol — shared build contract

Codename `idol`: a mobile-first idle game. You are the mechanism inside a dormant brass automaton.
Deliverable: ONE self-contained `dist/idol.html` (vanilla JS + Canvas 2D + WebAudio; no libraries, no
network, no external assets, no images, no fonts fetched). Every lane writes only the files it owns
under `src/`; `node build.js` inlines them in filename order into `dist/idol.html`.

**Read `src/02-balance.js` first.** It is the content manifest and the only home of balance numbers.
Never hard-code a number that lives there, and never rename an id in it. A tuning pass will change its
numbers later; your code must keep working when they change.

## 1. Files, owners, load order

| File | Owner lane | Contents |
|---|---|---|
| `src/00-bignum.js` | core | `I.BN` |
| `src/01-format.js` | format | `I.fmt`, `I.fmtTime`, `I.fmtPct` |
| `src/02-balance.js` | contract (frozen for lanes) | `I.BAL` |
| `src/03-state.js` | core | `I.newState`, `I.on/emit`, `I.act/can/costOf` registries, `I.util` |
| `src/04-sim.js` | core | mods, train engine, gears, globals, crank/overwind, `I.sim`, `I.econ` |
| `src/05-layers.js` | layers | Rewind/Overhaul/Awaken resets + gains, Workshop, automation |
| `src/06-body.js` | body | parts, Chambers, Steam/warp, Mind |
| `src/07-endgame.js` | endgame | Journeys, Dreams, Menagerie, Lucid, Golden Cog + buffs |
| `src/08-tower.js` | core | the Clocktower (layer 4), `I.tower`; design in `CLOCKTOWER.md`, build notes in section 6 "The Clocktower" |
| `src/10-save.js` | save | save/load/export/import/hard reset/offline |
| `src/11-audio.js` | audio | WebAudio synth + haptics |
| `src/20-render.js` | render | gear canvas renderer |
| `src/21-fx.js` | fx | overlay: popups, particles, shake, golden cog, cinematics |
| `src/30-base.css` | css | design tokens + component classes |
| `src/31-shell.js` + `src/31-shell.css` + `src/index.html` | shell | layout, HUD, tabs, modal/toast, buy button |
| `src/32-mech.js/.css` | panel-mech | Mechanism tab (gears + globals) |
| `src/33-workshop.js/.css` | panel-workshop | Workshop tab (Rewind + Workshop + automation) |
| `src/34-automaton.js/.css` | panel-automaton | Automaton tab (silhouette nav + part screens) |
| `src/35-menagerie.js/.css` | panel-menagerie | Menagerie tab (Awaken, creatures, Dreams, teasers) |
| `src/36-more.js/.css` | panel-more | Stats + graph, Settings, dev panel |
| `src/97-analytics.js` | shell | play statistics, live host only (`EVENTS.md`) |
| `src/99-main.js` | shell | boot + loops |
| `tools/*.js` | whoever | Node tests / pacing bot (never shipped) |

Every JS file is a plain script wrapped as
`(function (I) { 'use strict'; ... })(globalThis.IDOL = globalThis.IDOL || {});`
ES2019 syntax, no modules, no `import`. Files `00`–`10` are **DOM-free and must run under Node**
(`require()` each in order). They take time as arguments; they never call `Date.now()`,
`requestAnimationFrame`, `window`, `document` or `localStorage` at load time (10-save may touch
`localStorage` inside functions only). All JS must pass `node --check`.

## 2. Big numbers — `I.BN`

Immutable value objects `{m, e}`: mantissa `m` with `1 <= |m| < 10` (or `m = 0, e = 0`), integer
exponent `e`. Non-negative values are all the game needs, but `sub` must clamp at zero rather than break.

```
BN.from(x)          x: Number | BN | string ("1.5e400") -> BN        BN.ZERO, BN.ONE
a.add(b) a.sub(b) a.mul(b) a.div(b)     b: BN | Number (auto-coerced); sub clamps at 0
a.pow(p)            p: Number            a.sqrt()      a.floor()
a.cmp(b) -> -1|0|1  a.gt(b) a.gte(b) a.lt(b) a.lte(b) a.eq(b)       a.isZero()
a.max(b) a.min(b)
a.log10() -> Number (zero -> -Infinity)   a.l1p() -> Number log10(1 + a) (zero -> 0, never negative)
a.toNumber() -> Number (Infinity above 1.79e308)
BN.pow10(x) -> BN 10^x for any real Number x
a.toJSON() -> "m:e" string ; BN.from accepts it back.  NaN anywhere must become BN.ZERO, never propagate.
```

Formatting (`01-format.js`): `I.fmt(x, opts?)` where x is BN or Number; reads the notation from
`I.S.settings.notation` unless `opts.notation` is given. `suffix`: `0`–`999` plain (up to 2 decimals
below 100 when not an integer), then `K M B T Qa Qi Sx Sp Oc No Dc` with 3 significant figures
(`1.23K`, `45.6M`, `789T`), then scientific `1.23e36`; above e9999 `1.23e1.2e4`. `sci`: `1.23e12` from
1e6 up. `eng`: exponent multiple of 3 (`12.3e12`). `opts.int` forces no decimals below 1000.
`I.fmtTime(secs)` -> `"42s"`, `"3m 05s"`, `"2h 14m"`, `"3d 4h"`. `I.fmtPct(frac)` -> `"+12.4%"`,
`"+1.2K%"`, `"+0%"`, and `"×1.2e6"` when frac >= 1e6.

## 3. State shape (`I.newState(nowMs)`), the save format

All resource values are BN. Plain JSON-able apart from BN (serialised via `toJSON`). `I.S` is the live state.

```js
{
  v: 2,                                              // save version; 1 -> 2 is migrated on load (section 6, Save API)
  time: { created, lastSave, lastSeen,            // ms epoch
          played, rewind, overhaul, awaken },     // seconds of game time: total, since last reset of each tier
  res:  { ticks, cogs, blueprints, sparks, pulse, steam, grip, reach, miles, thought, chimes },
  tot:  { ticks,            // all-time Ticks earned
          ticksRewind, ticksOverhaul, ticksAwaken,   // earned since the last reset of that tier
          cogs, blueprints, sparks, steam, chimes },  // all-time earned
  pawl: false,
  trains: { main: [gear x8], heart: [x4], lungs: [x5], larm: [x4], rarm: [x4], legs: [x6], head: [x6] },
     // gear = { lvl: 0, teeth: BN, mult: BN(1), revs: BN, phase: 0..1, temper: 0, star: 0 }   (main[0].lvl starts at 1)
     // star: integer >= 0, only main gears use it (Star-Iron gears at their cap, once the Heart is built); see section 5 "Star ranks".
     //   Save: sanitised to a non-negative integer (0 unless the gear is Star-Iron; <= 1e6); old saves get 0.
  globals: { bell: 0, ratchet: 0, oil: 0, esc: 0 },
  crank: { held: false, momentum: 0 },             // momentum 0..1
  overwind: { charge: 0, hold: 0, active: 0 },     // charge 0..1 (1 = ready), hold secs held, active secs left
  workshop: { /* id: level; ids of BAL.WORKSHOP and BAL.MASTERWORKS (Masterworks are uncapped, saved up to 1e6) */ },
  autoOwn: { gears: [false x8], globals: { bell: false, ratchet: false, oil: false, esc: false } },
     // installed per-item auto-buyers (bought with Cogs); part of the Workshop layer: cleared whenever the Workshop is
  built: 0,                                         // number of body parts built, in BAL.PARTS order (0..7)
  chambers: [0, 0, 0, 0],
  warp: { on: false, factor: 2, best: 0 },          // best: the fastest warp the Lungs have sustained this Awakening (-1: read silently on the next live step); every Awaken-tier reset zeroes it
  mind: { /* id: true */ },
  journeys: { done: {}, active: null },
  dreams:   { done: {}, active: null, aw: 0, deep: {}, deeper: false },     // deep: cleared a second time (Hour VIII); deeper: the one underway is the deeper one; aw: Dreams cleared since the last REAL Awaken (a Dream's entry or exit keeps it)
  creatures: { /* id: true */ },
  lucid: false,
  tower: { hour: 0,                                 // Hours struck, 0..BAL.TOWER.HOURS_BUILT
           strokes: BN, swings: 0, swingsTotal: 0,  // Strokes and swings since the last Strike; swings ever
           wide: 0, moon: 0,                        // width of the swings since the last quarter; the Moonphase's place, 0..MOON_SWINGS
           wheels: [{ lvl: 0, mult: BN(1) } x5],
           pend: { on: false, len: 'short', bestE: 0, bestT: 0, run: 0 },   // bestE/bestT: last full order climbed and time.awaken then (stall clock); run: secs the last automatic swing took
           comps: { tourbillon|fusee|repeater|moonphase: { own: false, wear: 0 } }, slots: [null, null, null],
           lastE: 0,                                // log10 Ticks of the last real Awakening
           peal: { active: null /* | [changeId] */, best: { <changeId>: 0 } },     // best: one record a change; a single number (older saves) is shared out
           march: { order: [6 ids], gone: [], part: 0, on: null, last: null, push: 1, wide: 0, lvl: { <id>: 0 } },   // Hour VI; wide: how wide the swings usually are, 0 before the first
           ninth: { lvl: 0, turns: BN, on: true } },   // Hour VII; no reset touches it; on: buys its own levels
  counts: { rewinds: 0, overhauls: 0, awakens: 0, golden: 0, overwinds: 0, tempers: 0 },
  auto: { gearOn: [true x8], globalOn: { bell: true, ratchet: true, oil: true, esc: true },   // the player's per-item switches; never reset
          gears: {on: true, t: 0}, globals: {on: true, t: 0}, temper: {on: true}, trains: {on: true, t: 0}, parts: {on: true},
          rewind:   { on: false, mode: 'gain', value: 2 },     // 'gain': rewind when Cog gain >= value x current Cogs (min 1); 'time': every value seconds
          overhaul: { on: false, mode: 'goal', value: 2 },     // Blueprints: 'goal' (default, value unused), 'gain' (as Rewind) or 'time' (value >= AUTO_OH_TIME_MIN s); see "Auto-Overhaul"
          warp:     { on: true } },                            // the Governor's switch (it acts only with M.autoWarp, section 6 "Steam and time warp")
  buyMode: 1,                                       // 1 | 10 | 'max'
  golden: { next: 150, life: 0 },                   // secs until next spawn; life > 0 while one is on screen
  buffs: [ /* { id, t } t = secs remaining */ ],
  stats: { graph: [ /* [playedSecs, log10(ticks/s)] <= 240 points */ ], bestRateE: 0,
           fastRewind: 0, fastOverhaul: 0, fastAwaken: 0, maxTicksE: 0, heartRevs: BN,
           bpPeak: 0,          // best Blueprints/min of this Overhaul run, stored as log10(1 + rate * 1000)
           bpBestPart: 0,      // best log10 Overhaul payout since the last part was built (the goal strip's record); zeroed by `build` and every Awaken-tier reset
           awBestE: 0,         // best log10 Ticks of any run this Awakening (read before every wipe); zeroed by every Awaken-tier reset
           bpSpentPart: BN0,   // Blueprints spent on body-train gears since the last part was built; zeroed like bpBestPart
           ohLog: [],          // [[played secs, log10 payout]] of the last <= BAL.OH_LOG_MAX real Overhauls this Awakening (cleared by Awaken-tier resets)
           ohRuns: [] },       // the last <= BAL.AUTO_OH_RUNS run lengths (secs) at which auto-Overhaul fired (never reset)
  settings: { sound: true, volume: 0.7, haptics: true, notation: 'suffix', reducedMotion: false,
              skipBuilds: false },                        // no scene or fanfare for a built part; obeyed once the Clocktower is open (I.tower.skipBuilds)
  seen: { /* string flags for one-time UI, e.g. tutorial steps */ },
  dev: { speed: 1 }
}
```
Non-saved runtime caches hang off the state as properties starting with `_` (e.g. `s._m`); save must skip them.

## 4. Modifiers — `I.mods(s)` (core)

Returns the derived modifier object `M`, one field per key of `BAL.MODS`, starting from the default and
folding in every active effect by that key's op: `mul` (BN product), `nmul` (Number product), `add`,
`max`, `min`, `flag` (becomes 1). Cached on `s._m`; recomputed when `I.dirty(s)` was called and at least
every 0.25 s of sim time (resource-derived effects drift). **Every action that changes ownership calls
`I.dirty(s)`.**

Fold order (each `eff` is `[key, fn(n, s)]`, each `rules` entry is `[key, value]`):
1. Rules of the active Journey (`s.journeys.active`) and active Dream (`s.dreams.active`).
2. `BAL.WORKSHOP`, then `BAL.MASTERWORKS`, each at its level n — both skipped when `noWorkshop`.
3. `BAL.CHAMBERS[i]` at `s.chambers[i]` (n > 0, needs `s.built >= 1`) — skipped when `noChambers`.
4. `BAL.MIND` nodes owned (needs `s.built >= 7`).
5. `BAL.VERTEBRAE` with `atE <= log10(1 + tot.blueprintsAw)`: Blueprints earned in this Awakening, not the number of
   Overhauls (which could be spammed). Needs `s.built >= 6`. The marks (`at`) are fixed: nothing in the state moves them. They ascend,
   and only the first is within what the Spine costs. `was` is the place before v0.5.0. `atOh` (Overhauls, before v0.3.2) and
   `BAL.VERTEBRAE_WAS` (the marks before v0.5.0) only migrate old saves, so nobody loses a Vertebra; `s.vertV` 2 says it is done.
6. `BAL.JOURNEYS` in `s.journeys.done` — skipped when `noJourneyRewards`.
7. `BAL.DREAMS` in `s.dreams.done`: its eff, plus `sparks x BAL.DREAM_SPARK_MULT` each.
8. `BAL.CREATURES` owned — skipped when `noMenagerie`.
9. `BAL.DERIVED` whose `when(s)` is true. Besides the Steam/offline/auto-buyer/Reach-threshold entries (four Reach stages at `BAL.REACH_AT`: `autoTemper`, `autoRewind`, `autoWarp` (the Governor), `autoOverhaul`; `noAuto` zeroes every `auto*` flag, so all four): `gripTeeth` (Left Arm built):
   `teeth x (1 + log10(1 + Grip))^GRIP_TEETH_POW`; `reachBlueprints` (Right Arm built): `blueprints x (1 + log10(1 + Reach))^REACH_BP_POW`;
   `milesMomentum` (Legs built): `speed x (1 + log10(1 + Miles))^MILES_SPEED_POW`. `gripSpeed` / `gripBulk` and the four Reach thresholds are unchanged.
10. `BAL.BUFFS` listed in `s.buffs` with `t > 0` and an `eff`.
11. The Clocktower, once Lucid (`I.tower.effects(s)`): `tickPow x (1 + TOWER.HOUR_POW * Hours struck)`, `TOWER.PEND_EFF` from Hour I, then each mounted Complication's `eff` with n = its
   strength (0.6 to 1, more with upgrades and the deeper Fog), the creature next to cross (its mod x `1 + amt`), the Ninth Gear's `speed`, and the `deep.eff` of each deeper Dream
   cleared. `T.swing` and its preview then ease the Beetle and the Whale on a swing wider than usual (`eased`, 08). A Peal's changes are `rules` and fold in step 1 beside the Dream's; `keepMods` (05) leaves them out like a Dream's,
   so no Peal can wipe what the Menagerie keeps.
Finally, when `M.noAuto`, every `auto*` flag is forced to 0.

## 5. The cascade engine (core) — one engine for every train

Train ids: `main` plus the six part ids with a train (`heart lungs larm rarm legs head`). A train is
active when it is `main` or its part is built (`BAL.PARTS` index < `s.built`). Gear `i` of train `t` is
*usable* when `i < limit` (`M.gearLimit` for main, `M.trainGearLimit` for body trains), and *unlocked*
(`I.sim.unlocked(s, t, i)`) when any holds: `i == 0`; gear `i` is already owned (`lvl > 0`), on every train; main: gear `i-1` has
`lvl >= UNLOCK_LVL`, **or `lvl > 0` and it was Tempered or star-ranked in this run (`gear.tr`)**; body trains: gear `i-1` has `lvl >= TRAIN_UNLOCK_LVL`.
So an unlock sticks once earned in a run: a Temper (or star rank) drops the previous gear to `TEMPER_DROP`, and a not-yet-owned next gear
stays open. `gear.tr` (0/1) is set by the `temper` action and cleared by every reset that zeroes the gear (`zeroGear`): a Temper kept
through a `keepTemper` Rewind was earned last run, so in the new run the successor waits for `UNLOCK_LVL` again, as its "Needs X at level 10"
says. The sanitiser keeps `tr` only on an owned main gear with a Temper tier or star rank; a v1 save infers it from exactly that.
A reset relocks it, and a fresh run still needs level `UNLOCK_LVL`.
Owned = `lvl > 0`.

```
speed(t,i)  [rev/s, BN] = def.baseSpeed * lvl * (1 + teeth)^TEETH_EXP * S_t
   main:  S = M.speed * M.speedRule * oilFactor * overwindFactor
          oilFactor = (GLOBALS.oil.per + M.oilBase)^oil      (1 when noOil or noGlobals)
          overwindFactor = OVERWIND.mult * M.owPow while overwind.active > 0, else 1
          Heart Gear before the Pawl: speed is multiplied by crank.momentum (0 when not cranking)
   body:  S = M.trainSpeed
gain(t,i)   [multiplier growth per rev, BN] = def.baseGain * TEMPER_GAIN^temper * STAR_GAIN^star * G_t
   main:  G = M.gain * GLOBALS.ratchet.per^ratchet   (ratchet ignored when noGlobals)
   body:  G = 1
gearMult(t,i) = mult * LVL_MULT^lvl            (1 for unowned / unusable gears)
payout(t)   [resource per rev of gear 0, BN]
   main:  ((1 + bell*GLOBALS.bell.per*M.bell*2^floor(bell/BELL_OCTAVE)) * PROD_i gearMult * GLOBALS.esc.per^esc * M.tick) ^ M.tickPow
          (bell term dropped when noBell or noGlobals; esc dropped when noGlobals)
   body:  PROD_i gearMult * M[res]
rate(t)     [resource per real second] = speed(t,0) * payout(t) * timeMul(s, t)
timeMul(s,t) = M.gameSpeed * (warp active ? s.warp.factor : 1); the lungs train ignores warp.
cap(i)      main only = BASE_CAP + TEMPER_CAP_ADD*(temper + star) + M.capAdd
cost(t,i, level L -> L+1) = (def.baseCost * def.growth^L * TEMPER_COST_MUL^temper * STAR_COST_MUL^star) ^ M.costPow
          paid in Ticks (main) or Blueprints (body). Buy n / max use the closed-form geometric sum.
```

One step of `dt` seconds for an active train, outermost gear first:
`r = speed * dt * timeMul` revolutions (BN, fractional). `revs += r`; `phase = frac(phase + r)` (keep
phase as a Number; when r is huge just add `r mod 1`);
`mult = (mult^MULT_POW + MULT_POW * r * gain)^(1/MULT_POW)` (`I.sim.accMult(mult, r*gain)`: every revolution
still raises the gear's own multiplier, with diminishing returns; closed-form and exactly additive across steps;
`MULT_POW = 1` is the plain `mult += r * gain`); gear `i-1` `teeth += r * TEETH_PER_REV * M.teeth` (nothing when
`noTeeth`); for gear 0 the train's resource gains `r * payout`. No per-revolution loops anywhere: every quantity
is closed-form in `dt`.
Ticks earned add to `res.ticks` and all four `tot.ticks*`; while `!s.lucid` only `res.ticks` and `tot.ticks`
clamp at `10^CAP_E`. The per-tier totals (`ticksRewind`, `ticksOverhaul`, `ticksAwaken`) keep counting past the
cap, so Cog/Blueprint gains and challenge goals stay measurable on a pinned run (save sanitising clamps the same
two fields only). Steam also adds to `tot.steam` and is clamped to the tank (§7).
`I.sim.step` splits a step longer than `1.5 * STEP` at the moment the earliest buff or the time warp's Steam runs
out (warp lasts `I.body.warpSecs(s)` = `steam / (warpDrain(factor) - steamRate)` s, Infinity while the Lungs sustain
the factor), so a sliver of either never covers a whole long (offline / folded) step. Overwind already scales by the
covered fraction of the step, and so does warp: a step whose burn the tank plus that step's breathing cannot pay in
full runs at `1 + (factor-1) * I.body.warpCover(s, dt)` (0 with no Steam or no Lungs: an empty tank never warps a step).
Before the trains run, the step records the burn it is about to make (`s._wb = I.body.warpBurn(s, dt)`); Steam
credited during the step may fill the tank up to `steamCap + _wb`, and the warp hook burns first and clamps to
`steamCap` after. So one step of `T` seconds leaves `min(cap, steam + (rate - burn) * T)`, whatever `T` is, and a
sustained warp never switches off at offline-sized steps. Without the body module loaded, warp is the plain factor.

Bell Cams: every `BELL_OCTAVE`-th level "rings an octave higher": the whole Bell term is doubled once per full
octave (`2^floor(level / BELL_OCTAVE)`; with `BELL_OCTAVE` 75: level 74 -> x1, 75 -> x2, 150 -> x4), so the term is `1 + level*per*M.bell*2^floor(...)`.
(Values of the new constants after the 2026-12-04 pacing pass, for orientation only; `src/02-balance.js` is the source: `STAR_GAIN` 1.1,
`STAR_COST_MUL` 1e8, `BELL_OCTAVE` 75, `GRIP_TEETH_POW` 1, `REACH_BP_POW` 1, `MILES_SPEED_POW` 1.5, Masterworks 1e60 / 1e64 / 1e68 Cogs ×1e6 per
level; see PACING.md "No dead ends".)

Temper (main, `lvl >= cap`, `temper < MAX_TEMPER`): `lvl = TEMPER_DROP` (or `M.tempDrop` when that mod exists), `temper++` (cap and
gain follow from the formulas). `mult`, `teeth`, `revs` are kept.

Star ranks (endless Temper): a main gear with `temper == MAX_TEMPER` (Star-Iron) at its cap can be Tempered again, without limit,
once the Heart is built (`s.built >= 1`). Each such Temper does the same as a Temper but adds `star++` instead of `temper++`: level ->
`TEMPER_DROP`, cap `+TEMPER_CAP_ADD`, multiplier gain `x STAR_GAIN`, level cost `x STAR_COST_MUL` (all through the formulas above; `star`
is a BN exponent, so any rank stays finite). The metal stays Star-Iron, so the renderer is unchanged. Before the Heart, `I.info(temper)` is
`{ n: 0, max: false, locked: 'Build the Heart to temper beyond Star-Iron' }` (this reason wins over "Reach level N" for a Star-Iron gear);
the Temper action is therefore never `max`. `I.info(temper).star` is true when the next Temper would be a star rank. Resets: Rewind
resets `star` with `temper` and keeps it exactly when `M.keepTemper` keeps the temper (the kept level is clamped to the cap including
stars); Overhaul and Awaken reset it. Auto-Temper (`M.autoTemper`) takes star ranks like any Temper. Event `temper {i, tier, star}`.
A gear outside a challenge's `gearLimit` cannot be Tempered at all (`locked: 'Sealed in this challenge'`, checked first): it would drop to
`TEMPER_DROP` with no way to buy it back.

Crank and Overwind (`I.sim.setHold(s, bool)` is the only input): before the Pawl, holding ramps
`crank.momentum` to 1 over `CRANK.spinUp` s and releasing decays it over `CRANK.spinDown` s; the Heart
turns at `CRANK.speed * m̄` rev/s scaled by its normal factors, where `m̄` is the exact mean momentum over the
step (a linear ramp until it reaches 0 or 1, flat after), so step length never changes the revolutions. After the Pawl momentum is treated
as 1. Overwind exists only after the Pawl: `charge` fills 0→1 over `OVERWIND.cd` s while not active;
when `charge >= 1` and held, `hold` accumulates; at `OVERWIND.hold` s → `active = OVERWIND.dur + M.owDur`,
`charge = 0`, `hold = 0`, `counts.overwinds++`, emit `overwind {on:true}`. Releasing early resets `hold`.
Disabled when `noOverwind`. Crank/overwind timers run on real `dt` (not multiplied by timeMul).

## 6. Actions — the only way anything mutates state

```
I.act(s, a)    -> truthy on success (performs it, pays for it, calls I.dirty(s), emits events)
I.can(s, a)    -> boolean (affordable and allowed right now)
I.costOf(s, a) -> { res: 'ticks'|'cogs'|..., amt: BN } | null   (for n:'max' the cost of what would be bought)
I.info(s, a)   -> { n: levels that would be bought, max: boolean (already maxed), locked: string|null }
```
Each module registers handlers: `I.actions[k] = fn(s, a)`, `I.costs[k]`, `I.cans[k]`, `I.infos[k]`
(03-state.js owns the registries and the dispatchers; default `can` = has the cost and not maxed/locked).

| `a.k` | fields | owner | effect |
|---|---|---|---|
| `pawl` | | core | buy the Ratchet Pawl |
| `gear` | `t, i, n` (1, 10, 'max'; default `s.buyMode`) | core | a number buys exactly that many levels (or all that fit under the cap) or nothing; 'max' buys as many as affordable |
| `temper` | `i` | core | Temper main gear i; at Star-Iron (with the Heart built) it adds a star rank |
| `global` | `id, n` | core | buy global upgrade levels |
| `rewind` / `overhaul` / `awaken` | | layers | perform the reset if available |
| `workshop` | `id, n?` | layers | buy Workshop levels (1 by default, a count, or `'max'`); `id` from `BAL.WORKSHOP` or `BAL.MASTERWORKS` |
| `autobuy` | `kind:'gear', i` or `kind:'global', id` | layers | buy one per-item auto-buyer with Cogs (sets `s.autoOwn`) |
| `setAuto` | `key, patch` · or `key:'gearOn', i, on` · or `key:'globalOn', id, on` | layers | shallow-merge patch into `s.auto[key]` (`on`, `mode`, `value` only); `mode` is `'gain'`/`'time'` for `rewind` and also `'goal'` for `overhaul`; Overhaul time is floored at `AUTO_OH_TIME_MIN` s (also when switching to `'time'`); `key:'warp'` with no patch toggles the Governor's switch; the `gearOn`/`globalOn` forms flip one auto-buyer's switch (`on` omitted toggles) |
| `build` | | body | build the next body part (`BAL.PARTS[s.built]`) |
| `chamber` | `i` | body | buy one Chamber level with Pulse |
| `warp` | `on?, factor?` | body | toggle/set time warp. While the Governor holds (below) it refuses "off" and any factor under what the Lungs sustain (`I.info.locked`: "The Governor holds warp. Switch it off first.") |
| `mind` | `id` | body | buy a Mind node with Thought |
| `journey` / `dream` | `id` | endgame | start that challenge (forces the reset, no reward) |
| `leave` | | endgame | abandon the active Journey/Dream (forces the reset) |
| `creature` | `id` | endgame | buy a Menagerie creature with Sparks |
| `golden` | | endgame | tap the Golden Cog on screen |
| `towerWheel` | `i, n` (1, 10, 'max'; default `s.buyMode`) | tower | buy tower wheel levels with Sparks; a count is all or nothing |
| `strike` | | tower | strike the Hour: takes held Sparks, wheels, Strokes; pays Chimes |
| `compUp` | `id` | tower | one level of an owned Complication, for Chimes, up to `COMP_UP_MAX`; kept for good (`tower.comps[id].lvl`) |
| `compBuy` / `compMount` | `id` / `id, slot?` | tower | buy a Complication for good / mount it (free). `id: null` empties the slot; no slot: the first empty one; a mounted one moves and the one in its new slot takes the old |
| `pendSet` | `on?, len?` | tower | the Pendulum. Switching it on also switches `auto.rewind` and `auto.overhaul` on |
| `marchMove` / `marchUp` | `id, to` (0..5) / `id` | tower | a creature's place in the Procession, free / one level of its training, for Chimes |
| `ninth` / `ninthSet` | / `on` | tower | one level of the Ninth Gear, for Ticks held / whether it buys them itself |
| `pealStart` / `pealEnd` | `changes: [id]` / | tower | start a Peal / ring out (both wipe like a Dream's entry and exit) |

`I.econ.pct(s, a)` (core) -> Number: the fraction by which **Ticks per second** (`rate('main')`) rises the
instant after action `a`, e.g. 0.124. Generic implementation: `I.util.clone(s)`, `I.act(clone, a)` with
events muted, compare `rate`. For a body-train gear pass `{res:true}` in the action to compare that train's
own `rate(t)` instead. Results may be 0 (Ratchets, outer gears' cascade value) — that is deliberate: it is the
number-only helper and stays the Ticks/s change alone. When Ticks/s is 0 the answer is 0, except
for the Pawl, which turns a stopped Heart: `Infinity` (shown `×∞`). **Buy controls print `I.econ.effect` (below), not pct**: the
Ticks/s change when there is one, else the first thing the purchase really changes, with its unit; never a best-buy hint
(gears, globals, Temper, Pawl, Workshop, Chambers, Mind, creatures and the body-part Build chip); body-train gears show their own
train's rate (`+x% Pulse/s`). Must be cheap enough for ~40 calls
per UI refresh at 4 Hz (cache per state revision `s._rev`, bumped by `I.dirty`, plus a 250 ms time bucket).

`I.econ.effect(s, a)` (core) -> `{ pct: Number, unit: String }`: what a buy control should print (the UI uses this, not pct).
`pct` is a relative change like `I.econ.pct`, measured without the spend (see below) (0.3 = +30%; `Infinity` for the Pawl; negative for Temper). Computed on one clone,
comparing before and after the action, and cached like `pct` (state revision + 250 ms bucket + action key). The first line that changes wins:
1. the Ticks/s change when non-zero (`unit 'Ticks/s'`; a body-train gear passed with `res:true` reports that train's own resource,
   `'Pulse/s'` etc.; Temper always reports its Ticks/s, even `0`);
2. otherwise the first quantity that does change: effective multiplier gain of the main train (so the Ratchet counts, not just `M.gain`)
   -> `'multiplier gain'`; `M.cogs` (or `I.layers.cogGain`) -> `'Cogs per Rewind'`; `M.blueprints` (or `bpGain`) -> `'Blueprints per Overhaul'`;
   `M.sparks` -> `'Sparks per Awaken'`; `M.teeth` -> `'cascade teeth'`; `M.speed` -> `'gear speed'`; `M.trainSpeed` -> `'body train speed'`;
   `M.autoInt` -> `'auto-buyer speed'` (pct of 1/autoInt, so halving the delay is +100%); then `M.pulse steam grip reach miles thought` ->
   `'Pulse/s' 'Steam/s' 'Grip/s' 'Reach/s' 'Miles/s' 'Thought/s'`;
3. otherwise `{ pct: 0, unit: 'Ticks/s' }` (for a `res:true` train gear, `{ 0, '<Resource>/s' }`).
Unlike pct, effect measures the purchase with the purse as it is now: the price is lent to the clone before the action and the held
balance is put back exactly afterwards, affordable or not. So a spend never shows up as a dip in Cog Memory / Obsession, never outvotes the
purchase's own unit, and a price far above the balance cannot erase it to BigNum precision (1e40 + 1e68 - 1e68 = 0 read -99.9%).
pct still charges an affordable price (that dip is part of its Ticks/s answer) and also restores the exact balance on an unaffordable
preview. A change smaller than 1e-6 (below display precision) counts as no change. `wound:true` is honoured as in pct.

Other core API:
```
I.sim.step(s, dt)                 one fixed step: mods refresh, crank/overwind, all active trains, then I.hooks.step[*](s, dt)
I.sim.advance(s, secs, maxSteps)  run secs of real time in n = min(maxSteps||1e9, ceil(secs/BAL.STEP)) equal steps
I.sim.speed(s,t,i) gearMult(s,t,i) gain(s,t,i) payout(s,t) rate(s,t) timeMul(s,t) cap(s,i)
I.sim.usable(s,t,i) unlocked(s,t,i) trainActive(s,t)  resOf(t) -> 'ticks'|'pulse'|...
I.sim.setHold(s, bool)
I.sim.addRes(s, res, bn)          the one place that credits a resource (totals, caps)
I.hooks.step = []                 fn(s, dt) run every step in file order: layers (automation), body (steam/warp), endgame (buffs, golden, challenge goals)
I.on(evt, fn) / I.emit(evt, data) / I.mute(fn)  -> runs fn with events suppressed
I.util.clone(s)                   deep copy incl. BN, without `_` caches
I.dirty(s)
```

Per-item auto-buyers (05, action `autobuy`): one for each main gear (`BAL.AUTO_GEAR_COST[i]` Cogs) and one for each
global upgrade (`BAL.AUTO_GLOBAL_COST[id]` Cogs), installed in `s.autoOwn` and switched on/off in `s.auto.gearOn[i]` /
`s.auto.globalOn[id]` (default on). `I.info`: `max` when installed (owned **or** granted by the mods below); `locked`
is `'No automation in this challenge'` under `M.noAuto`, and for a gear `'Own this gear first'` when it has level 0 or is not
usable under `M.gearLimit`; a global is never locked otherwise. `n` is 1 when it can be afforded, else 0. Emits
`buy {k:'autobuy', kind, i|id, n:1}`. `I.econ.pct` and `I.econ.effect` of it are always 0 / `{0,'Ticks/s'}`. The Workshop's Hand and Apprentice no longer
install anything: each is `autoInt ×0.5` ("auto-buyers work twice as fast"). `M.autoGears` / `M.autoGlobals` (the Vertebrae) mean
*every gear / every global auto-buyer is installed for free*.

Layers API (05): `I.layers.cogGain(s)`, `bpGain(s)`, `sparkGain(s)` -> BN gain if reset now; `I.layers.sparkPreview(s, withActive)` -> BN: the Sparks the next
Awaken strikes before the Lucid Ticks term, closed form (`floor(prod over cleared Dreams of DREAM_SPARK_MULT x its sparks reward x prod over owned creatures of their sparks)`; no `I.mods`, no challenge rules; `withActive`
counts the Dream underway as cleared); outside a challenge it equals `floor(I.mods(s).sparks)`;
`I.layers.canRewind(s)`, `canOverhaul(s)`, `canAwaken(s)`; `I.layers.reset(s, tier, opts)` with tier
`'rewind'|'overhaul'|'awaken'` and `opts.noGain` for challenge starts/exits; `I.layers.workshopCost(s, id)` (either list).
**Goal strip**: `I.layers.nextGoal(s)` is the strip's only source; it returns null (before the Pawl, or in a Journey); once Lucid it is the Clocktower's goal (below); otherwise
`{ kind: 'rewind'|'overhaul'|'part'|'awaken'|'dreams', name, v, sub, frac, ghost, notches, ready, to, res, have: BN, need: BN, gain: BN, log }`:
`v` the figure line, `sub` one line of " · "-joined facts (any clause that would take it past `BAL.GOAL_SUB_MAX` characters is dropped), `frac` the bar 0..1
and `ghost` (frac..1) the lighter bar, `notches` the bar is the part's log scale (marks at 1/3 and 2/3, each third x10), `ready`, `to` = the arguments for
`ui.go` (`['mech','rewind']`, `['automaton']`, `['menagerie']`). Kinds, in order of precedence:
`'rewind'` (Pawl fitted, nothing reset yet: v "at 1e10 Ticks", frac log10(1 + Ticks)/10); `'dreams'` (no challenge, `awakens >= 1`, not Lucid, a Dream is startable,
Awaken not ready, and (`built == 0`, or `dreams.aw >= 1` and no part built since the last clear: `built <= dreams.at`)): name "Another Dream" / "A Dream", v "N open", full bar, ready, sub "Or Awaken at the limit: +N Sparks"); `'overhaul'` (as before:
log bar to 1e40 before the first Overhaul); `'part'` (v "have / need Blueprints"; `frac = clamp((log10 held - log10 need + BAL.GOAL_BAR_ORDERS) / BAL.GOAL_BAR_ORDERS)`, empty below
price/1000, `ghost` the same on held + gain; sub: "Ready to build" (or the Spark facts) when held >= price (no record, `shortBy` null), "This Overhaul finishes the Legs" when the ghost reaches the price, else the Spark facts, else "+X on Overhaul · best since the Right Arm: Y (×N short)" from
`stats.bpBestPart` (the record wins when both do not fit), else, with no gain and no record, "Overhaul pays from 1e40 Ticks this run"); `'awaken'` (`frac` this run's Ticks over the cap, `ghost` the Awakening's record `awBestE`; sub: the Spark facts, else "46 orders to go · best this Awakening 1e262").
Spark facts (`awakens >= 1`, not Lucid): in a Dream "Clear it: next Awaken strikes N Sparks" (`withActive`), else "Next Awaken strikes N Sparks · 3 Dreams open". In a Dream the strip shows the climb.
`I.layers.bpPace(s)` -> `{ part, mode: 'time'|'last', earned: BN, n, span, short: BN|null, eta, spent: BN, since }`: what the last `BAL.PACE_WINDOW_SECS` s of Overhauls paid (if at least 2; else the last
`BAL.PACE_LAST_N` over the time since just before them) from `stats.ohLog`, the Blueprints still missing for the next part, `eta` = `short / (earned / span)` seconds (null with no pace yet or when over `BAL.PACE_ETA_MAX` (a day: a straight line over a growing income), 0 when
enough), `spent` = `stats.bpSpentPart`, `since` = the last part built (null before any).
Workshop lists: `I.layers.workshopDef(id)` -> the entry of `BAL.WORKSHOP` or `BAL.MASTERWORKS` (or null); `I.layers.isMasterwork(id)`;
`I.layers.workshopLists()` -> `{ workshop, masterworks }`; `I.layers.masterworksOpen(s)` -> Tempered Mainspring level >= `BAL.MASTERWORKS_AT`.
**Masterworks**: three repeatable, uncapped Workshop entries (`BAL.MASTERWORKS`: Drafting Table = Blueprints, Master Lathe = body train
speed, Mainspring of Stars = Ticks), same `workshop` action, same Cog price rule (`cost * growth^level`, whole Cogs, closed-form bulk), `max: Infinity` so
`I.info.max` is always false. Until `masterworksOpen`, `I.info` reports `locked: 'Tempered Mainspring level 20 opens the Masterworks'`
(the number is `BAL.MASTERWORKS_AT`), `n: 0`; `I.costOf` still reports the price. Under `noWorkshop` the reason is the Workshop's usual one.
They are Workshop levels in every other respect: saved in `s.workshop`, folded into the mods with the Workshop, reset and kept with it.
Auto-buyer queries (UI and bot read these, never the raw fields):
`I.layers.autoInstalled(s, kind, key)` (`kind` `'gear'` + index, or `'global'` + id) -> owned in `s.autoOwn` **or** granted by
`M.autoGears` / `M.autoGlobals`; `I.layers.autoGearActive(s, i)` / `autoGlobalActive(s, id)` -> installed **and** the player's
switch is on **and** not `M.noAuto` (the one rule the automation pass uses); `I.layers.autoFitted(s)` -> `{ n, of }` (installed
count over all 12, for "5 of 12 fitted"); `I.layers.autoInterval(s)` -> seconds between passes (`max(STEP, AUTO_INTERVAL * M.autoInt)`).
Reset rules:
- Keeps and start values: the keep flags (`keepGlobals keepTemper keepLvl keepWorkshop keepWorkshopAw keepChambers keepMind
  keepSpine`) are read from the mods **without** any Journey/Dream rules (starting the Dream of Waking, whose
  `noMenagerie` hides the Owl and Fox, must not let its own reset wipe the Mind, Chambers and Vertebrae); the start
  values (`startGears startTicks startCogs`) come from the mods in force when the lever is pulled, rules included.
- **Rewind** (needs `tot.ticksRewind >= REWIND_AT`): gain Cogs; reset `res.ticks`, `tot.ticksRewind`, main
  train (lvl/teeth/mult/revs/temper/star), globals, crank/overwind, buffs untouched. Then apply keeps:
  `M.keepGlobals`, `M.keepTemper`, `M.keepLvl` (each gear keeps `min(lvl, keepLvl)`), `M.startGears`
  (first k gears at least level 10), `M.startTicks`. The Pawl is kept forever once `counts.rewinds >= 1`.
  Heart Gear is always at least level 1.
- **Overhaul** (needs `tot.ticksOverhaul >= 10^OVERHAUL_AT_E`): gain Blueprints; do a Rewind-style reset
  with no keeps except startGears/startTicks, and also reset `res.cogs` (to `M.startCogs`), Workshop
  (unless `M.keepWorkshop` or `M.keepWorkshopAw`), `tot.ticksOverhaul`, `counts.rewinds` stays. Body parts, trains, Chambers,
  Mind, Journeys survive. Emits `vertebra {n}` for each newly crossed Vertebra when the Spine is built.
- **Awaken** (needs `s.built >= 7` and `res.ticks >= 10^CAP_E`; a Dream clear does not open it): gain Sparks;
  Overhaul-style reset plus `res.blueprints`, `built = 0`, all body trains, `res.pulse/steam/grip/reach/
  miles/thought`, Chambers (unless `M.keepChambers`), Mind (unless `M.keepMind`), `counts.overhauls = 0` and `tot.blueprintsAw = 0`
  (unless `M.keepSpine`), the Workshop with its Masterworks and installed auto-buyers (unless `M.keepWorkshopAw`, the Fox; the
  Overhaul Vertebra `keepWorkshop` does not apply to Awaken). The Fox's `keepWorkshopAw` also keeps the Workshop on every Overhaul:
  Awaken sets `built = 0`, which switches the Vertebrae off, so otherwise the new Awakening's first Overhaul would wipe what the Fox kept.
  With the Fox the Workshop and Masterworks therefore follow the player into and out of Dreams too (only the Dream of Fog seals them). Journeys done, Dreams done, creatures, `lucid`, stats, settings survive.
  The new run is seeded only from what survives: `startTicks` (Workshop) is 0 unless the Fox kept the Workshop, and `startGears`/`startCogs`
  (Vertebrae) apply only when `M.keepSpine` (the Owl) keeps the Vertebrae. A Dream's entry is an Awaken reset and keeps the same things.
- Installed auto-buyers (`s.autoOwn`) belong to the Workshop layer: **Rewind keeps them**; Overhaul (and a Journey start,
  which is an Overhaul reset) and Awaken clear them exactly when they clear the Workshop (kept on Overhaul when
  `M.keepWorkshop` or `M.keepWorkshopAw`; kept on Awaken only when `M.keepWorkshopAw`). The player's switches (`auto.gearOn/globalOn`) are never reset.
- Each reset emits `reset {tier, gain}`, zeroes that tier's `time.*` clock, updates `stats.fast*`,
  bumps `counts`, and calls `I.dirty`.
- Records (goal strip): before any wipe `stats.awBestE` takes `log10(res.ticks)` if higher (the 1 Hz pace hook also samples it); a real Overhaul
  (not `noGain`) raises `stats.bpBestPart` to `log10(gain)` and appends `[time.played, log10(gain)]` to `stats.ohLog` (kept to `BAL.OH_LOG_MAX`).
  **Every Awaken-tier reset** (a real Awaken, and a Dream's entry and exit) zeroes `bpBestPart`, `awBestE`, `bpSpentPart`, `ohLog` and `warp.best`;
  every one also zeroes `dreams.at`; only a real Awaken (not `noGain`) zeroes `dreams.aw`. `build` zeroes `bpBestPart` and `bpSpentPart`.
Automation hook (05): every `AUTO_INTERVAL * M.autoInt` s (never faster than one step) one pass runs, in this fixed order:
auto-Overhaul (the rule below), auto-Rewind (by the player's `s.auto.rewind/overhaul` settings), auto-Temper (`M.autoTemper`), **gears** on
main from the Heart outward (1 level per gear per pass, max when `M.autoBulk`) but only gears whose
`autoGearActive(s, i)`; **globals** in `GLOBAL_ORDER`, only those with `autoGlobalActive(s, id)` (with `M.autoBulk` the budget is
split across the *active* globals only); `M.autoTrains` buys body-train gears, only for trains whose `auto.trains.feed[id]` is not false and never for Lungs that sustain `WARP_MAX` (`L.mothFull`), and, when `auto.trains.reserve` is on, only with Blueprints beyond the next part's cost (`L.mothFeeds`, `L.mothReserve`, `L.mothKept`, `L.mothBudget`); `M.autoParts` builds parts; `M.autoChambers` (switch `auto.chambers.on`) buys Chambers with Pulse, always the cheapest next level, until none fits.
`s.auto.gears.on` / `s.auto.globals.on` are no longer master switches (their `t` still holds the timer). Under `M.noAuto`
nothing auto-buys. Auto-Rewind/Overhaul never fire inside the first 0.5 s of a run, and never while an Overwind is active (they wait for it to end; `ohRule().state` is then `'overwind'`).

**Auto-Overhaul** (`s.auto.overhaul`, needs `M.autoOverhaul`): `L.ohRule(s)` is the one source of the rule, for the engine and the Workshop's
live readout. Modes: `'goal'` (default; due on any of (a) the payout finishes the next part: `built < PARTS.length`, `held < partCost` and
`held + gain >= partCost`; (b) it pays twice the Blueprints held: `gain >= max(1, AUTO_OH_DOUBLE x held)`, where, once Lucid with
every part built (`L.ohEarned`), "held" is at least all Blueprints earned this Awakening (`L.ohBase`, runtime `s._bpAw`), because the Moth keeps the purse empty; (c) the pace has dropped: a best
Blueprints/min is recorded (`bpPeak > 0`), the run is `AUTO_OH_PACE_MIN` s old and `bpRate < AUTO_OH_PACE_FRAC x bpPeak`), `'gain'` (as
before: `gain >= max(1, value x held)`) and `'time'` (every `value` s, never under `AUTO_OH_TIME_MIN`). It never fires mid-Journey, in the first
0.5 s, or below `1e40` Ticks this run, and now **holds at the limit in every mode** (`canAwaken && !lucid`: an unattended run pinned at 1.8e308 is
not thrown away). Firing pushes the run length onto `stats.ohRuns` (kept to `AUTO_OH_RUNS`).
`L.ohRule(s)` -> `{ mode, state, due, gain: BN, held: BN, value, firesAt: BN|null, firesWhy: 'part'|'double'|'gain'|null, partName, pace, paceIn,
timeLeft, clock, usual, long }`: `state` is the first of `'off'` (switch off or no `M.autoOverhaul`), `'journey'`, `'early'` (clock < 0.5 s),
`'locked'` (cannot Overhaul yet), `'cap'`, then `'due'` or `'wait'`; `firesAt` (goal) = the smaller of the part shortfall and `max(1, 2 x held)`,
`firesWhy` names which; (gain) = `max(1, value x held)`; null in time mode; `partName` the next part's name (null once all are built);
`pace` = this run's Blueprints/min over its best (null before a best exists), `paceIn` = seconds until the pace check starts (goal mode);
`timeLeft` = seconds to the timed Overhaul (time mode); `usual` = median of `stats.ohRuns` (null under `AUTO_OH_USUAL_MIN`), `long` = `clock > AUTO_OH_LONG x usual`.
`L.ohRule(s, opts)` (v0.3.4): `opts.asIf` (boolean) evaluates `state`, `due`, `firesAt`, `firesWhy`, `pace` ... as if the switch were on, so the Workshop can
describe what the rule WOULD do while it is off; the Reach grant (`M.autoOverhaul`), Journey, `'early'`, `'locked'`, `'cap'` and `'overwind'` still apply
(no grant -> still `'off'`). The engine never passes it, `ohRule(s)` is unchanged, and `asIf` never makes anything fire. The result also carries
`conds`: `[]` outside goal mode, else exactly three entries in order: `{ id:'part', met, pays: BN (the payout now), needs: BN|null (the shortfall; null when the
part is already affordable or no part is left), partName|null }`, `{ id:'double', met, needs: BN (max(1, AUTO_OH_DOUBLE x held)) }`,
`{ id:'pace', met, armed (clock >= AUTO_OH_PACE_MIN), pace: Number|null (same as `pace`), frac: AUTO_OH_PACE_FRAC, min: AUTO_OH_PACE_MIN, clock }`.
`due` in goal mode is exactly `part.met || double.met || pace.met`. `pace` is null until a best is recorded; `met` for pace needs a best, `armed` and `rate < frac x best`.
`L.bpOutlook(s)` -> `{ can, gain: BN, rate: BN (Blueprints/min this run, ZERO in the first second), peak: BN (the recorded best, or `rate` if that is higher, so
rate <= peak), pace: Number|null (rate / peak, null with no recorded best, as `ohRule`), past: boolean (the run is >= AUTO_OH_PACE_MIN old and rate < AUTO_OH_PACE_FRAC x peak: the
pace trigger's own test, independent of the switch), stepK: Number (10^(BP_DIV x log10 1.1): the Tick multiple that raises the payout 10%), stepSecs: Number|null
((stepK - 1) x ticksOverhaul / I.sim.rate(s,'main'); null at 24 h or more, with no income, or when `can` is false; instantaneous, so with auto-Rewind it swings by orders of magnitude within each Rewind cycle: the card does not show it) }`. A few BN operations: safe at 8 Hz.
The first live step after a v1 -> v2 migration that moved a switched-on gain-x2 rule to `'goal'` (`seen['note:oh03'] === 1`) emits one `toast`
("Auto-Overhaul now fires when an Overhaul finishes the next part, pays twice what you hold, or its pace drops. Change it in the Workshop.") if `M.autoOverhaul`
is granted (the flag waits until it is), then spends the flag. Likewise `seen['note:gov03'] === 1` (a v1 save with warp off): one toast "The Governor now holds time warp at what
your Lungs sustain. Switch it off in the Lungs." if the Governor is active and the Lungs sustain at least x2 then, else spent silently.
At most `MAX_PASSES` (20) passes per step; a reset ends its pass and the next pass buys. The first-time
`unlock {what:'rewind'|'overhaul'|'awaken'}` is not consumed during offline catch-up: it fires on the first live step.

Body API (06): `I.body.partCost(i)` -> BN; `I.body.nextPart(s)` -> PARTS entry or null;
`I.body.steamCap(s)` -> BN; `I.body.chamberCost(s,i)`; `I.body.mindAvail(s,id)` (reqs met). `build`
emits `build {part}`.

Steam and time warp (06):
- `I.body.steamRate(s)` -> BN: Steam breathed per real second = `I.sim.rate(s, 'lungs')` (game speed included, warp
  never), 0 without the Lungs.
- `I.body.steamCap(s)` -> BN: the tank = `max(STEAM_CAP, steamRate * STEAM_CAP_SECS) * M.steamCap`: about ten minutes
  of the Lungs' own breathing, refilled in that time (and while away) with warp off. The part before `M.steamCap` is
  cached on the mods object (`M._sc`), so it is recomputed with the mods (any purchase, or every 0.25 s of play).
- `I.body.warpDrain(f)` -> Number: Steam burnt per real second at factor `f` (clamped to `WARP_MIN..WARP_MAX`, rounded)
  = `WARP_DRAIN * WARP_DRAIN_GROWTH^(f - WARP_MIN)`. With 1 and 1000: x2 1/s, x3 1e3/s ... x10 1e24/s.
- `I.body.warpSustain(s)` -> the highest factor with `steamRate >= warpDrain(f)` (1 when none): the warp the Lungs pay
  for indefinitely. Growing the Lungs raises it one notch at a time; anything faster is a burst paid from the tank.
- `I.body.warpSecs(s)` -> Number: real seconds the tank lasts at the selected factor, net of breathing:
  `steam / (warpDrain - steamRate)`, `Infinity` when sustained.
- `I.body.warpCover(s, dt)` -> 0..1 and `I.body.warpBurn(s, dt)` -> Number: what `I.sim.step` uses (§5).
- `I.body.warpLocked(s)` -> reason string or null (no Lungs, `noWarp`, or exactly 0 Steam); `clampWarpFactor(f)`.
- Each step, after the trains, the warp hook: while `warp.on`, switches warp off when the Lungs are gone or `noWarp`
  holds; otherwise burns `warpDrain(factor) * dt` and, when the Steam (with this step's breathing) is short of that,
  zeroes it and switches warp off (emit `toast`, not during offline catch-up; with the Governor holding it drops a burst to `sus` instead, below). Then it clamps Steam to `steamCap`.
- **The Governor** (Right Arm, the 3rd Reach stage `BAL.REACH_AT[2]`, mod `autoWarp`; zeroed by `noAuto`): active when `M.autoWarp && s.auto.warp.on && Lungs && !noWarp`
  (`I.body.governor(s)` -> `{ granted, on, active, sus, holding }`, `holding` = active and `sus >= 2`). With `sus = warpSustain(s)` (cached per mods refresh) the hook, each step, sets warp that is
  off or below `sus` to `sus` and switches it on; a factor above `sus` (a burst the player chose) is left alone; a dry tank drops it to `sus` (warp stays on; toast "Steam ran low. Warp is back
  to ×N.", not offline). The `warp` action refuses "off" and any factor under `sus` while it holds. Switching `auto.warp.on` off hands warp back to the player.
- **Notches**: `warp.best` is the fastest warp the Lungs have sustained this Awakening. On live steps only (never `_offline`, never under `noWarp`, Lungs built): `best < 0` is set to `sus` silently (a migrated save);
  else `sus >= 2 && sus > best` sets `best = sus` and emits `warpNotch {factor, held, on, cur, msg}` (`held`: the Governor holds it; `on`/`cur`: warp state) and a `toast` with `msg`: the first x2
  (`factor === 2` and not held): "The Lungs sustain ×2 time warp. Set it in the Lungs."; otherwise "Your Lungs now sustain ×N." + "The Governor holds ×N." / "Time warp is at ×F." / "Time warp is off.".
  A jump over several notches is one event, for the highest.
- `I.body.warpChip(s)` -> `{ f, sub, cls }` or null (no Lungs, or `noWarp`, or warp off with nothing sustained): `'off'` ("Warp off", "×N sustained"), `'below'` ("×F", "×N sustained"), `'at'` ("×F", "held" with the Governor or
  "sustained"), `'burst'` ("×F", "2.1e5 Steam"). Tapping it opens the Lungs. `I.body.warpNext(s)` -> `{ factor, drain, rate: BN, frac }` for the next notch ("×5 sustained at 1e9 Steam/s (now 1e7.4)";
  `frac = clamp(1 + (log10 rate - log10 drain) / log10 WARP_DRAIN_GROWTH)`), null at x10 or without Lungs. `I.body.reachStage(s)` -> 0..4.
  `addRes('steam')` clamps to the tank too (plus the step's pending burn) and adds only what fit to `tot.steam`.

Endgame API (07): `I.challenge.active(s)` -> `{kind:'journey'|'dream', def, deep, goalE, reward}`|null (the goal of what is running is `goalE`, never `def.goalE`: a deeper Dream has its own);
`I.challenge.unlocked(s, kind, id)`; `I.challenge.open(s, kind)` -> how many of that kind could be started right now; `I.challenge.progress(s)` -> 0..1 (log scale to goal).
**Dream tiers**: `BAL.DREAMS` is in menu order (d3 One Hand, d2 Silence, d7 Stillness, d5 Small, d4 Fog, d6 Lead, d1 Rust, d8 Waking) and each has `needDone` (0, 0, 2, 2, 2, 2, 6, 6). After the
`awakens >= 1` check ("Awaken once first"), `I.challenge.reason`/`I.info(dream).locked` is "Requires N Dreams cleared" while fewer than `needDone` Dreams are done. Locks apply only at the start:
a Dream underway runs on. Every not-all-done subset of cleared Dreams leaves one startable. Clearing a Dream increments `dreams.aw` and sets `dreams.at = built`. Starting a
Journey = Overhaul reset with `noGain`; a Dream = Awaken reset with `noGain` (Dreams need
`counts.awakens >= 1`). Every Journey and Dream has its own `goalE` in BAL (Dreams 77–230, not the cap); after a
Dream clears, the run continues to the cap for its Awaken. Whale: Ticks × `(1 + tot.sparks)^WHALE_POW`. Reaching `10^goalE` Ticks (`tot.ticksOverhaul` for Journeys, `tot.ticksAwaken`
for Dreams) completes it: mark done, clear active, emit `challenge {type:'done', kind, id}`, and the run
simply continues. When all 8 Dreams are done: `s.lucid = true`, emit `lucid`. Golden Cog: `golden.next`
counts down real seconds (÷ `M.goldFreq`); at 0 set `golden.life = GOLDEN.life`, emit `golden
{type:'spawn'}`; if it expires emit `{type:'miss'}`; action `golden` picks a random `BAL.BUFFS` entry
(`Math.random` is fine here), applies it (`dur * M.goldDur`), `counts.golden++`, emits `golden
{type:'tap', buff}`; then `next` = random in `[minGap, maxGap]`. The Windfall pays `secs * M.goldDur` seconds of Ticks/s, so its text
must say that: `I.golden.buffText(s, id)` -> the buff's description as it is for state `s` right now (a buff with `text(M)`, the Windfall,
reports the real amount, e.g. "4 minutes of Ticks at once" with Gilded Luck; the others their `desc`). `BAL.BUFFS` windfall `desc` is only the
base text (goldDur 1): every place that shows a buff's description should call `buffText`. It never spawns during offline catch-up
(`s._offline` true). Buff timers tick in real seconds.

Save API (10): `I.save.serialize(s)` -> string, `I.save.parse(str)` -> state (deep-merged over
`I.newState` so old saves gain new fields; BN revived), `I.save.store(s, nowMs)`, `I.save.load(nowMs)`
-> state|null, `I.save.exportString(s)` (base64), `I.save.importString(str)` -> state (throws on junk),
`I.save.wipe()`, `I.save.offline(s, nowMs)` -> summary `{secs, capped, before:{..}, gained:{ticks,
cogs, ...}, rewinds, overhauls, awakens}` or null when away < 10 s: cap = `(OFFLINE_HOURS + M.offlineHrs)` h,
runs `I.sim.advance(s, secs, OFFLINE_STEPS)` with `s._offline = true` (automation runs, golden does
not). `time.lastSeen` is a high-water mark: a clock that steps backwards never lowers it (so stepping it forward
again is not credited twice; nothing is credited until real time passes it), except that a mark more than 7 days
ahead is treated as a broken clock and repaired. `store` follows the same rule. `parse` revives `{m, e}` objects
with a fractional exponent by folding the fraction into the mantissa (`BN.from` never yields a non-integer `e`).
localStorage key `idol.save.v1`, plus a rolling `idol.save.bak`.
Star ranks and Masterworks: `star` is sanitised per gear (a non-negative integer, at most 1e6, 0 for body gears and for any gear that is not
Star-Iron; an old save has none and gets 0). `workshop` accepts the ids of both lists; Masterwork levels are floored, non-negatives, clamped to 1e6.
v2 (this release): `s.v` is 2. A raw save whose `v` is not >= 2 is migrated after the template merge: an Overhaul setting of `gain` x2 (on or off) becomes `'goal'`, and if it was on sets `seen['note:oh03'] = 1` (the
one-time toast, see "Auto-Overhaul"); raw `warp.on === false` sets `seen['note:gov03'] = 1`; each owned main gear with a Temper tier or star rank gets `tr = 1`; an Overhaul `time` under `AUTO_OH_TIME_MIN` is raised to it; everything else is kept; `warp.best` is set to -1. The sanitiser keeps the Overhaul mode in goal/gain/time (else goal),
Rewind in gain/time (else gain), Overhaul time >= `AUTO_OH_TIME_MIN` (the floor applies only in time mode), `warp.best` in -1..`WARP_MAX`, `dreams.aw` a non-negative integer, `dreams.at` in 0..PARTS, the new stats numbers >= 0, and
`stats.ohLog` / `ohRuns` to well-formed entries (the newest `OH_LOG_MAX` / `AUTO_OH_RUNS`); both are free-length arrays in the merge.
Save migration: a save without `autoOwn` (made before per-item auto-buyers) that has `workshop.hand >= 1` gets every gear
auto-buyer installed, `workshop.apprentice >= 1` every global one; an old master switch (`auto.gears.on` / `auto.globals.on`)
that was off becomes all-off per-item switches whether or not the Hand / Apprentice is owned (it also governed
Vertebra-granted auto-buyers). A save that has `autoOwn` is never migrated. The new fields are sanitised by
the template merge: arrays keep length 8, unknown ids are dropped, non-booleans fall back to the default.

**The stage** shows what `I.view.train` names: `'main'`, a body part's train, or `'tower'`, the clock on the canvas `#tower` over the undrawn gear canvas
(`I.towerStage`, 23-towerstage.js: `paint`, `layout`, `hit`, `hourAt`). `ui.askAwaken()` opens the Awaken prompt from any tab.

**The Clocktower** (08, `I.tower`; design and API in `CLOCKTOWER.md` 4-6, numbers in `BAL.TOWER`). What the code adds to that file:
- `arc`: a swing's gains and Strokes are both multiplied by `T.arc(s) = min(time.awaken / ARC_SECS, ARC_MAX) x M.arc`. A Lucid player with
  every creature can Awaken every 3 s, not every 80; without the arc the pace of the whole layer would be tapping speed.
- The quarter's extra (QUARTER_MULT - 1) goes by the average width of its QUARTER_EVERY swings, and the Moonphase moves on by
  `min(arc, 1)` a swing: no pattern of taps and one wide swing beats even swings by more than a few percent (test-tower.js).
- `LENGTHS[].secs`: the Pendulum swings when the Awakening has lasted `secs` **and** is `past` orders over the limit (or has stalled).
- `L.reset` calls `T.swing(s)` directly for a real Awaken, before the wipe. Never move this to an event listener: offline automation is muted.
- `T.pendTry(s)` is the first thing in an automation pass, before auto-Overhaul and auto-Rewind spend the Ticks that make it due.
- `I.can(awaken)` is false inside a Peal ("Ring out of your Peal first"): an Awaken there would wipe the score unread. Peal, Dream and
  Journey exclude each other in `startState` (07), `pealStart` (08) and the save sanitiser (10).
- `T.quiet(s)`: Lucid, with the Pendulum or auto-Overhaul on: a hundred Overhauls and thousands of Tempers a minute. 11-audio and 21-fx then
  leave out the scenes and sounds of resets (`auto: true`), Tempers, unlocks and rebuilt parts the player did not make. Once Lucid the
  Lungs' `warpNotch` sends no `toast`.
- `T.pendulum(s).hands`: what a hands-off climb still lacks, as text, or null. `T.pealSize(ids)`: 0 when the list is not a valid Peal.
  `T.pealRaises(s)`: ids whose record the live score beats. `T.pealBonus(s, live)`: `live` counts the Peal as if rung out now.
- `nextGoal` once Lucid is `T.goal(s)`, `to: ['tower']`, or `['tower', 'wheel' | 'strike']` when there is something to act on (the panel's `go` scrolls to it), kind `'wheel'` | `'strike'` | `'peal'` | `'dream'` (inside one) | `'deeper'` (how many are cleared; to the Menagerie's Dreams) | `'built'` (the next Hour is not built: no number).
- With the game closed the Pendulum swings at the live rate for `AWAY_FULL_SECS`, then at `AWAY_SWINGS` of it (`T.awaySwings`, called by `save.offline`; `pendTry` stands still while `s._away`). Hour IX is meant to make it the full rate.

## 7. Events (`I.emit`) — audio, fx and UI subscribe; logic never calls them directly

`buy {k, t?, i?, id?, n}` · `pawl` · `gearUnlock {t, i}` (gear `i` of train `t` went from locked to unlocked by a purchase; never when an already-open gear is re-bought) · `warpNotch {factor, held, on, cur, msg}` (the Lungs sustain a faster warp than this Awakening has seen; logic also sends `msg` as a `toast`) · `temper {i, tier, star}` (`tier` is the metal 1..MAX_TEMPER, `star` the rank, 0 until Star-Iron is full) ·
`heartRev {n, payout}` (once per step in which the Heart completed >= 1 whole revolution; n = count as
Number, payout = BN per rev) · `overwind {on}` · `reset {tier, gain, auto?}` (`auto: true` when auto-Rewind, auto-Overhaul or the Pendulum made it) · `swing {strokes, quarter, n}` · `strike {hour, chimes}` (`hour` = the Hour struck, 1-based) · `march {id, next}` (after `swing`: who has crossed) · `comp {id, slot}` · `peal {type:'start'|'end', score, raised, bonus?}` · `build {part}` ·
`vertebra {n}` · `challenge {type:'start'|'done'|'exit', kind, id, deep?}` · `golden {type, buff?}` ·
`buffEnd {id}` · `lucid` · `unlock {what}` (first time a layer/tab becomes available:
`'rewind' 'overhaul' 'awaken' 'workshop' 'automaton' 'menagerie'`) · `toast {msg, kind?}` ·
`saved` · `loaded {fresh}` (once at boot: the state exists, time away not yet credited) · `ui {type}` (pure UI clicks: `'tab' 'tap' 'deny' 'open' 'close'`).

## 8. Presentation lanes

Layout (portrait first, 360–430 px wide; on desktop the app is a centred phone-shaped column, max 480 px
wide, full height, with a dark vignette around it):
```
#app
  #hud        top bar: title "idol" (tap x7 -> dev panel), Ticks (huge), Ticks/s, secondary currencies
  #stage      <canvas id="gears"> — top ~46% of the height; the gear spiral / current train
  #panel      scrollable panel area (one .panel per tab; -webkit-overflow-scrolling: touch; overscroll-behavior: contain)
  #tabbar     5 tabs, bottom, safe-area padded: Mechanism · Workshop · Automaton · Menagerie · More
<canvas id="fx">  fixed full-viewport overlay, pointer-events: none
```
Use `env(safe-area-inset-*)`, `100dvh`, 44 px minimum touch targets, no hover-only affordances,
`touch-action: manipulation`, `user-select: none`, `-webkit-tap-highlight-color: transparent`.
`<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover, user-scalable=no">`.

Art direction: a jeweller's workbench at night. Deep warm near-black (`#0d0a07` → `#1a130c`), brass and
gold as the hero colours (`#d9a441`, `#f4d27a`, `#8a5a1c`), verdigris teal as the accent (`#3fb8a6`),
ember red for danger/reset (`#e2593b`), ivory text (`#f3e9d2`). Engraved, serif display numerals with
system fonts only (`"Iowan Old Style", "Palatino Linotype", Palatino, Georgia, serif` for display;
`system-ui` for body; tabular numerals everywhere numbers change). Metal tiers per `BAL.METALS`: brass
(warm gold), steel (cool grey-white, blue specular), cobalt (deep blue, cyan sheen), titanium (iridescent
violet→teal anodised), star-iron (near-black with a moving starfield glint and white-gold rim).
Reduced motion (`I.S.settings.reducedMotion`): no shake, no cinematic camera moves (cross-fade instead),
particles cut to ~25%, gears still turn.

Render (20) — `I.render`:
`init(canvas)`; `resize()`; `draw(s, view, nowMs, dtMs)` where `view = { train: 'main'|partId }`
(`I.view`); `gearPos(t, i)` -> `{x, y, r, ax, ay, vis}` in CSS px relative to the canvas: true centre and tip
radius, the middle of the part on stage, and the fraction on stage (outer spiral gears are cropped; fx anchors use
`ax, ay`); `hit(x, y)` -> `{t, i}`|null. A view whose part has no train (the Spine) draws the main spiral. Main spiral: eight gears on fixed positions spiralling outward
from the Heart at the centre, each visibly larger than the one inside it, adjacent gears visually meshed;
locked gears are ghosted outlines, unlocked-but-unowned ones a dim silhouette with a lock glint.
Rotation uses each gear's `phase` (alternate direction per gear). Above ~6 rev/s a gear must switch to a
motion-blurred rendering (radial smear rings + streak highlights) instead of aliasing; blend smoothly.
Device-pixel-ratio aware (cap DPR at 3), pre-render static gear sprites per (gear, metal tier, size) to
offscreen canvases, 60 fps on a mid-range phone. Also draws: mainspring/crank affordance on the Heart
before the Pawl (press-and-hold ring, winding key), the Overwind meter ring around the Heart, a glow
when Overwind is active, per-gear level pips and temper metal.
Fx (21) — `I.fx`: `init(fxCanvas)`, `frame(nowMs, dtMs)`, `popup(x, y, text, kind)` (viewport px;
kinds `tick gold cog blue spark`), `burst(x, y, {n, color, speed, life})`, `shake(power 0..1)`
(transform on `#app`), `flash(color, ms)`, `cinematic(partId)` -> Promise (full-screen, 4–6 s,
skippable by tap after 1 s: the automaton silhouette in darkness, the new part forged in light and
slotted in, its name engraved; unique flourish per part), `towerOpens()` -> Promise or null (the Clocktower's opening at Lucid: 31-shell plays it, holds toasts until it ends, then opens the tab), `resetFx(tier)`, `cinematicActive()`, `cinematicOpaque()` (true while the cinematic's backdrop covers the
screen: main, the Automaton hub and the Menagerie skip their canvas drawing then), and it owns the Golden Cog
element (a DOM button containing a small canvas, rolling and bouncing across the viewport for
`golden.life` seconds; pointerdown -> `I.act(I.S, {k:'golden'})`). Fx subscribes to events itself.
Audio (11) — `I.audio`: `init()` (lazy, resumes the AudioContext on the first user gesture),
`frame(s, dtMs)` (drives the ticking: one mechanical tick per Heart revolution at low speed, rising in
pitch and blending into a purring ratchet-whirr as speed climbs; use log10 of Heart speed), `play(name)`,
`setEnabled(bool)`, `setVolume(0..1)`. Subscribes to events for buy / deny / unlock / temper (metallic
ring) / overwind (wind-up + release) / reset (reverse whoosh + bell) / build (chord swell) / golden
(sparkle) / tab. Master compressor, no clipping, everything synthesized. `I.haptic(kind)` kinds
`tap buy big reset` -> `navigator.vibrate` patterns when `settings.haptics` and the API exists.

Shell (31) — `I.ui`: `init()`; `update(s, nowMs)` (called at ~8 Hz; updates HUD + the visible panel
only); `panels[id] = { mount(el), update(s), onShow?(), onHide?() }` registered by the panel files
(`mech workshop automaton menagerie more`); `go(tab, sub?)`; `toast(msg, kind?)`;
`modal({ title, html|node, buttons: [{label, kind, onTap}], dismissable })` -> `{close()}`;
`confirm(title, text, okLabel)` -> Promise<boolean>;
`buyButton({ action: () => a, title, desc: (s) => string, showPct: true|false, res?: true })` -> an
element with `.update(s)`: shows title, description, cost (with the resource's icon), the exact
`+x% <unit>` from `I.econ.effect` (Ticks/s, or what the purchase really changes; a gear, global, Temper or Pawl shows a real `+0%`,
any other control whose effect is exactly 0 — a flag, a cap, golden frequency, the Head's Build — shows no figure rather than `+0% Ticks/s`), affordability state (never a "best buy" hint), press feedback, and
hold-to-repeat after 350 ms; calls `I.act` and plays deny feedback when it fails;
`icon(name)` -> inline SVG string for `ticks cogs blueprints sparks pulse steam grip reach miles thought lock check`;
`buyModeToggle()` element (1 / 10 / Max, bound to `s.buyMode`). Tabs show a locked state until their
layer unlocks (Workshop: first time `tot.ticksRewind >= 1e7` or any Rewind; Automaton: `tot.ticksOverhaul
>= 1e30` or any Overhaul; Menagerie: Head built or any Awaken) and a dot badge when something affordable
is new. `I.view = { train }` is set by the shell/automaton panel; Mechanism shows `main`.
Main (99): boot (`I.save.load` → offline summary modal "While you were away" → init render/fx/audio/ui),
`requestAnimationFrame` loop: accumulate `realDt * s.dev.speed`, run fixed `BAL.STEP` steps (at most 8
per frame; when further behind, fold the remainder into `I.sim.advance(s, rest, 8)`), then
`render.draw`, `fx.frame`, `audio.frame`; UI update at 8 Hz; stats graph sample every 5 s of play;
autosave every 10 s and on `visibilitychange`/`pagehide`; a hidden spell shorter than 10 s is added to the step
accumulator (longer ones go through the offline catch-up); pointer input on `#stage` (press and hold
anywhere on the stage = `setHold(true)`; release/cancel/blur = false).

## 9. Lane rules

- Write only the files your lane owns. If the contract is wrong or missing something you need, do the
  sensible thing inside your files, and list the deviation in your final report — do not edit other lanes' files.
- Do not run git. Do not start servers. No TODOs, no placeholder art, no `console.log` left in shipped code
  (console.error inside a catch is fine). Guard against other modules being absent (`I.audio && I.audio.play(..)`).
- Verify before you report: `node --check` every JS file you wrote; logic lanes also run a Node smoke test.
- Final report: files written, public API actually exported, deviations from the contract, known gaps.
