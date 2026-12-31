# idol — pacing (balance pass, 2026-12-01)

Measured with the pacing bot, `node tools/bot.js --line --quiet [--seed N] [--policy sloppy]`, in simulated
wall-clock time (no offline time). The greedy policy plays an attentive player: it acts every second,
Overwinds, taps Golden Cogs, and buys with x10/Max. It Rewinds when the haul multiplies the Cogs earned this
Overhaul by 10 (its first Rewind waits for 2 Cogs). It Overhauls on Blueprints-per-second peaking, on doubling
the Blueprints in hand, or on completing the next part, and pushes the final run to the cap once the Head is
built. The sloppy policy acts every 5 s, buys the cheapest thing, never Overwinds, ignores Golden Cogs, saves
Blueprints for the next part (a quarter of each Overhaul's gain goes to body trains), and hands its resets to
Reach automation. Both policies only call `I.act` / `I.sim`.

## Milestones, greedy (3 seeds)

| Milestone | greedy seed 1 | greedy seed 2 | greedy seed 3 |
|---|---|---|---|
| Ratchet Pawl | 0:00:21 | 0:00:21 | 0:00:21 |
| Gear unlocks 1..7 | 0:01:08 / 0:01:31 / 0:03:04 / 0:07:35 / 0:35:15 / 0:41:09 / 0:43:17 | 0:01:08 / 0:01:31 / 0:03:04 / 0:07:14 / 0:34:30 / 0:41:16 / 0:43:39 | 0:01:08 / 0:01:31 / 0:03:04 / 0:07:35 / 0:33:53 / 0:40:04 / 0:42:25 |
| Temper tier 1..4 | 0:02:15 / 0:05:10 / 0:16:55 / 0:27:16 | 0:02:15 / 0:05:10 / 0:16:34 / 0:26:14 | 0:02:15 / 0:05:10 / 0:16:41 / 0:25:27 |
| Rewind #1 | 0:08:26 | 0:07:58 | 0:08:27 |
| Rewind #2 | 0:18:48 | 0:17:46 | 0:17:13 |
| Rewind #3 | 0:28:31 | 0:27:52 | 0:26:51 |
| Overhaul #1 (Heart) | 0:43:59 | 0:45:32 | 0:43:45 |
| Rewinds before Overhaul #1 | 13 | 15 | 14 |
| Overhaul #2 | 0:58:33 | 0:59:41 | 0:59:21 |
| Lungs | 1:09:50 | 1:10:23 | 1:09:22 |
| Left Arm | 1:27:12 | 1:29:22 | 1:27:29 |
| Right Arm | 2:20:29 | 2:18:50 | 2:18:51 |
| Legs | 3:52:29 | 3:48:27 | 3:59:35 |
| Spine | 6:26:36 | 6:06:29 | 6:09:23 |
| Head | 9:15:03 | 8:50:15 | 8:42:38 |
| First Awaken | 12:20:21 | 11:58:31 | 11:48:46 |
| Lucid | 33:51:54 | 33:29:05 | 33:11:41 |
| Journeys / Dreams / creatures done | 6 / 8 / 5 | 6 / 8 / 5 | 6 / 8 / 5 |
| Peak log10(Ticks/s) - CAP_E before Lucid | 3.76 | 3.13 | 3.22 |
| Longest wait between purchases, run 1 | 22s@91 | 25s@344 | 22s@91 |
| Longest novelty gap, first 5 min | 68s@184 | 68s@184 | 68s@184 |
| Bot wall time | 53554ms | 53980ms | 53344ms |

Challenge durations are measured from a Journey or Dream's start to DONE. A Dream marked `x` was abandoned.

- greedy seed 1 challenge durations: The Silent Road 0:03:31 | The Long Climb 0:03:00 | Four Wheels 0:04:07 | Dry Bearings 0:02:05 | Loose Teeth 0:05:15 | Barehanded 0:01:05 | Dream of One Hand 2:16:40 | Dream of Silence 1:30:57 | Dream of the Small 1:59:35 | Dream of Stillness 1:20:07 | Dream of Fog 0:08:53 | Dream of Lead 2:30:25 | Dream of Rust 0:27:18 | Dream of Waking 0:25:11
- greedy seed 2 challenge durations: The Silent Road 0:02:46 | The Long Climb 0:03:03 | Four Wheels 0:00:04 | Dry Bearings 0:04:38 | Loose Teeth 0:04:43 | Barehanded 0:00:50 | Dream of One Hand 2:30:19 | Dream of Silence 1:32:25 | Dream of the Small 2:03:18 | Dream of Stillness 1:13:57 | Dream of Fog 0:07:14 | Dream of Lead 2:28:32 | Dream of Rust 0:24:31 | Dream of Waking 0:30:46
- greedy seed 3 challenge durations: The Silent Road 0:03:22 | The Long Climb 0:02:03 | Four Wheels 0:00:03 | Dry Bearings 0:02:57 | Loose Teeth 0:03:58 | Barehanded 0:01:01 | Dream of One Hand 2:22:42 | Dream of Silence 1:37:11 | Dream of the Small 1:54:32 | Dream of Stillness 1:18:39 | Dream of Fog 0:07:22 | Dream of Lead 2:29:54 | Dream of Rust 0:24:43 | Dream of Waking 0:25:13
- greedy seed 1 seconds from run start to the Rewind threshold, runs 1..: 458 412 336 171 93 33 9 4 3 2 1 1 1 1
- greedy seed 2 seconds from run start to the Rewind threshold, runs 1..: 442 460 339 220 104 10 17 4 3 1 1 1 1 1 1 1
- greedy seed 3 seconds from run start to the Rewind threshold, runs 1..: 458 420 310 211 87 39 8 8 3 1 1 1 1 1 1

## Milestones, sloppy (seed 12345, `NO_STALL_STOP=1`, 130 h)

| Milestone | sloppy |
|---|---|
| Ratchet Pawl | 0:00:40 |
| Gear unlocks 1..7 | 0:00:55 / 0:01:40 / 0:05:25 / 0:13:55 / 1:22:30 / 1:48:56 / 1:55:37 |
| Rewind #1 / #2 / #3 | 0:14:00 / 0:27:10 / 0:42:15 |
| Overhaul #1 (Heart) | 2:02:36 (22 Rewinds) |
| Lungs / Left Arm / Right Arm | 2:43:51 / 5:46:36 / 10:46:46 |
| Legs / Spine / Head | 17:29:21 / 28:24:31 / 44:25:51 |
| Journeys (all six) | 19:55 – 44:40 |
| First Awaken / #2 / #3 | 54:52:46 / 88:32:06 / 121:38:11 |
| Dreams cleared by 130 h | 0. It attempts each and abandons after 6 h, then plays one plain Awakening. |
| Flat stretches (60 min with no milestone, record or order of magnitude) | 11:46–17:29, right after the Right Arm and before Reach automation kicks in, then repeated 1–2 h stretches in every later Awakening |

Sloppy never stalls permanently. Every layer keeps advancing. It is, however, 3–5x slower than greedy from
the second layer on. See "Misses" below.

## Targets vs measured (greedy unless noted)

| Target | Measured | |
|---|---|---|
| Pawl at ~18–22 s of hand cranking | 21 s. Pure cranking without buying also takes 21–22 s (browser smoke: 22.0 s). | ok |
| Second gear within ~1 min | unlocked 1:08, bought ~1:10 | ok (just over) |
| Something new every 20–40 s in the first 5 min | median gap ~20 s; one 68 s gap (3:04 → 4:12) | miss (one gap) |
| No dead wait over ~60 s in run 1 | longest wait between purchases 22–25 s | ok |
| First Rewind ~8 min (7–9) | 7:58 – 8:27 | ok |
| Rewinds get faster; gear auto-buyer after Rewind 1–2 | Seconds to reach 1e10, run by run: 458, 412, 336, 171, 93, 33, 9, 4 ... The Hand is bought at Rewind #1. | ok |
| First Overhaul 45–60 min (aim 50) | 43:45 – 45:32, 13–15 Rewinds | low edge |
| 4–5 gears before Rewind #1; all 8 + several Tempers before Overhaul #1 | 4 gears. The 8th gear is unlocked at ~43 min but first bought only ~20 s before the Overhaul (45:05 vs 45:26). Temper tier 4 by ~27 min. | ok (8th gear tight) |
| Heart at Overhaul #1 | yes | ok |
| Lungs ~+20 min | 1:09 – 1:10 (+25 min) | ok |
| Left Arm ~1:45 | 1:27 – 1:29 | early |
| Right Arm ~2.5–3 h | 2:18 – 2:20 | early |
| Legs ~4 h | 3:48 – 4:00 | ok |
| Spine ~6 h | 6:06 – 6:27 | ok |
| Head ~8–10 h | 8:42 – 9:15 | ok |
| First Awaken ~12–16 h | 11:49 – 12:20 | ok (low edge) |
| Lucid ~30–45 h | 33:12 – 33:52 | ok |
| Journeys take minutes, beatable when unlocked | 1–5 min each; Four Wheels 3–4 s in 2 of 3 seeds | 1 miss |
| Every Dream completable | all 8 cleared in every greedy seed, 7 min – 2.5 h each | ok |
| Creatures in sequence | Moth aw1, Beetle aw2, Owl aw6, Fox aw7, Hare aw8; Whale (400) is the first post-Lucid buy | see misses |
| Ticks/s not far past the cap before Lucid | peak log10(Ticks/s) − CAP_E = +3.1 to +3.8 | ok |
| Sloppy: Rewind < ~15 min, Overhaul < ~2 h, no permanent stall | 14:00, 2:02:36, no permanent stall | ok (Overhaul ≈ 2 h) |

## Policy sensitivity (first Overhaul, default seed)

| Rewind rule (gain ≥ X × Cogs earned this Overhaul) | X = 3 | X = 10 (default) | X = 30 |
|---|---|---|---|
| First Overhaul | 59:54 (20 Rewinds) | 45:26 (14) | 38:08 (11) |

The Temper rule is less sensitive. Tempering only when the dip keeps 100% of Ticks/s gives 43:01; 50%
(the default) gives 45:26; 20% gives 48:36. Because fewer, fuller Rewinds win, a very patient player gets the
first Overhaul ~15% sooner than the bot.

## Instrument checks

- Late-game step size: from a current Head checkpoint, 30 sim-minutes at `STEP_FIXED=0.1` vs the bot's 1 s
  steps gave 528 vs 529 Overhauls and 6.5e6 vs 8.1e6 Blueprints. The difference is within ~20%. Run 1 at
  `--step 0.05` reaches Rewind #1 at 8:40, against 8:42 at the default 0.25 s.
- Sim speed, on current checkpoints: 200k `I.sim.step` calls take 0.69 s at the first Overhaul (main train
  only) and 3.7 s at the Head (every body train running).
- Bot speed: a full greedy run to Lucid (~34 h simulated) takes ~53 s.

## Formula changes (for the contract)

1. **Multiplier accumulation (§5)**: `mult += r * gain` is now `mult = (mult^MULT_POW + MULT_POW * gain * r)^(1/MULT_POW)`
   with `BAL.MULT_POW = 3`. Every revolution still adds to the gear's own multiplier. The law is closed-form
   and exactly additive across steps (`mult^q` is a running sum), and `g.mult` is still the real multiplier.
   It is exported as `I.sim.accMult(mult, gain * revs)`. Setting `MULT_POW = 1` restores the old law.
2. **Ticks cap (§5)**: only `res.ticks` and `tot.ticks` clamp at `10^CAP_E` before Lucid. The per-tier totals
   `tot.ticksRewind / ticksOverhaul / ticksAwaken` keep counting past the cap. Cogs, Blueprints and challenge
   progress therefore stay live at the cap, and the Overhaul card's "next Blueprint at ..." is reachable
   instead of frozen.
3. **Whale**: Ticks × `(1 + all-time Sparks)^WHALE_POW` with `BAL.WHALE_POW = 3`, replacing `10^(3·sqrt(Sparks))`.
   It is ×1 at 0 Sparks, ×1.7e7 at 255, and stays a finite BN even past a Number.
4. **Dreams (§6)**: each Dream has its own `goalE` (67–215), no longer 308 for all. Clearing one still lets the run
   continue to the cap for the Awaken.
5. New BAL constants: `MULT_POW`, `WHALE_POW`.

Retuned numbers (no formula change):
- **Engine**: `TEETH_EXP` 0.8→0.4, `TEETH_PER_REV` 1→0.007, `LVL_MULT` 1.10→1.01, `TEMPER_COST_MUL` 30→200,
  `PAWL_COST` 15→21, Overwind ×10/20 s → ×3/10 s, Golden Cog gap 120–240 → 180–360 s, `AUTO_INTERVAL` 1→0.25.
- **Gears**: base costs 10 / 50 / 8e3 / 6e7 / 2e12 / 2e20 / 1e28 / 1e36; growth 1.15–1.25; base gains 0.0006–0.15.
- **Globals** (effect per level / cost growth): Bell +1 / ×2 from 40; Ratchet ×1.25 / ×100; Oil ×1.10 / ×50;
  Escapement ×2 / ×1000.
- **Workshop**: Mainspring ×1.5 (max 40, ×25). Fine Oil ×1.1 (max 25, ×20). Jewels ×1.3 (max 25, ×15).
  Fine-Cut ×1.3 (max 20, ×6). Compound ×1.3 (max 25, ×8). Hand costs 1. Twin Barrel is Overwind ×2 and +5 s.
  Cog Memory costs 5e3, Annealing 3e4. Every `desc` matches its effect.
- **Layer 2**: `BP_DIV` 20→30. Parts cost 1 / 3 / 40 / 350 / 3e3 / 2e4 / 2e6. Chambers are Ticks ×3, speed ×1.5,
  gain ×2 and Cogs ×3 per level. `REACH_AT` [2,5,9]→[1,2,4].
- **Journeys**: Miles thresholds `atE` 1 / 4 / 5 / 7 / 9 / 10; goals 110 / 114 / 74 / 130 / 130 / 121.
- **Vertebrae**: thresholds 4 … 500, spread from the Spine (~6 h) to ~12 h; the 1e6 Vertebra is now Ticks ×1e8.
- **Mind**: Cogito ×1e4; Self ×1e30.
- **Creatures**: cost 1 / 2 / 40 / 64 / 128 / 400.
- **Dreams**: goals d1 210, d2 75, d3 170, d4 67, d5 90, d6 215, d7 100, d8 112.
- **Fixes**: Dream d2's reward text now reads "Ticks ×1e6", matching its effect.

## Notes for other lanes

- `10-save.js` `sanitise` still clamps every `tot.ticks*` at the cap on load. To match change 2 it should clamp
  only `res.ticks` and `tot.ticks`. Until it does, a reload while pinned at the cap freezes the tier totals back
  to 10^CAP_E. They keep growing again from there, so this is cosmetic.
- `32-mech.js` shows "Every level then costs ×TEMPER_COST_MUL" (now ×200), which is still accurate.

## Misses and caveats

- The first five minutes have one 68 s stretch (3:04 → 4:12) with nothing new to buy or unlock.
- The Left Arm (~1:28) and Right Arm (~2:19) arrive 15–30 min early. The first Overhaul (44–45.5 min) and the
  first Awaken (11:49–12:20) sit at the low edge of their windows.
- Four Wheels can finish in seconds: it unlocks at 1e5 Miles, which in 2 of 3 seeds arrives just after the
  Spine's boost. Barehanded takes ~1 min.
- After the Owl (Awaken 6), Awakenings take minutes, because it keeps the Mind and the Vertebrae. The Dreams
  played there (Fog, Rust, Waking) take 7–30 min, against 1.3–2.5 h for the earlier ones. Fog is capped near
  1e72 by its rule, so its goal cannot rise much.
- The Whale (400 Sparks) is the first purchase after Lucid. Before Lucid the 8 Awakenings strike 255 Sparks
  and the other five creatures cost 235.
- Casual play is slow from layer 2 on. Sloppy reaches the Legs at 17.5 h, the Head at 44 h, the first Awaken at
  55 h, and clears no Dream within 130 h. Blueprint income depends heavily on Overhaul frequency, and Overhauls
  get short (~1 min) for an attentive player. Sloppy also has a 6 h flat stretch after the Right Arm until Reach
  automation arrives.
- The greedy bot Rewinds by hand (~15k Rewinds by Lucid; ~8 a minute in the second layer). Handing only the
  Rewinds to Reach once it arrives (`GREEDY_AUTO=rw`, auto-Rewind at gain ×10) gives, from the Overhaul #1
  checkpoint: Legs 4:09, Spine 6:43, Head 9:36, first Awaken 13:02. That is within ~8% of the hand-played
  times, so the targets do not depend on superhuman clicking once the Right Arm is built. Before it, they do
  depend on ~1–2 Rewinds a minute.
- Rewind cadence matters (table above). Players who Rewind on a ×3 haul get the first Overhaul at ~60 min.

## Bot additions (`tools/bot.js`)

Options:
- `--set K=V`
- `--save-at / --save-file / --load` checkpoints, with milestone keys `rwN ohN awN partsN tSECS`
- `--until` accepts the same milestone keys
- `--dream ID` and `--journey ID` probes
- `--trace` (every purchase with its instant ×Ticks/s)
- `--dump N` (main-train state)
- `--line` (one-line milestone summary plus `CHAL`, `TORW` and `NOVEL` lines)

Environment knobs (all with competent defaults):
- `REWIND_X`, `REWIND_FIRST`, `TEMPER_KEEP`, `DREAM_ORDER`, `DREAM_TIMEOUT_MIN`, `STEP_FIXED`
- `NO_DREAMS`, `NO_JOURNEYS`, `NO_STALL_STOP`, `GREEDY_AUTO` (`1` or `rw`)
- `SL_AUTO_RW`, `SL_AUTO_OH`, `SL_OH_FRAC`

Competence fixes:
- Buys Heart levels before the Pawl only when that gets the Pawl sooner.
- Tempers only when the dip is shallow.
- Keeps tapping Max alongside a non-bulk auto-buyer.
- Saves up for a newly unlocked gear.
- Does not rush the Apprentice.
- Waits an hour after a failed Journey.
- Tries Dreams easiest-first.
- Pushes the final run to the cap.

## Release check: the real built file vs the bot (2026-12-01)

Method: one simple competent player (`policy.js`, kept outside the repo in a
scratch directory) driven through `I.act` about once per simulated second. It holds the crank
until the Pawl, holds for Overwind whenever it is ready, Tempers everything at cap, buys the Hand then the cheapest
Workshop item, buys Ticks upgrades by best `log10(+%) - log10(cost)` (a new gear's first level counts as +100%),
Rewinds on a first haul of 2 Cogs and then on ×10 the Cogs earned so far, and Overhauls the first time it can.
The identical function ran in Node on `I.sim.step` (fixed steps) and inside `dist/idol.html` in Chromium at
`I.S.dev.speed = 50` (390×844, fresh save, the page's own rAF loop doing the stepping and folding).

| run | Pawl | first Rewind | first Overhaul | Rewinds before it |
|---|---|---|---|---|
| Node, step 0.05 | 0:32 | 11:40 | 57:42 | 15 |
| Node, step 0.25 | 0:32 | 11:41 | 58:33 | 15 |
| Node, step 0.8 | 0:30 | 11:56 | 1:00:36 | 14 |
| Browser, built file, ×50 (48 fps, worst frame 142 ms) | 0:34 | 11:56 | 59:03 | 14 |
| `bot.js --policy greedy` after this round's fixes | 0:21 | 8:42 | 45:26 | 14 |

- **Browser loop vs sim: within 2.5%** on all three milestones. No sign of step folding drifting at ×50; even
  0.8 s steps stay within 5%.
- **Simple player vs greedy bot:** the simple player is ~35% slower (no feeder floors, no Temper judgement,
  cheapest-first Workshop, buys Heart levels before the Pawl). It still lands inside the 45–60 min Overhaul
  window; its Rewind (11:40) is later than the 7–9 min target, which only the attentive bot meets.
- A first draft of the policy also Rewound after 180 s without a manual purchase. Once the Hand buys gears, that
  rule fires on every run, and at 0.8 s steps the Overhaul never arrived in 3 h. That was the policy, not the
  game: with no purchases at all, 300 s from the same state at 0.05 s vs 0.8 s steps differ by 0.005 in log10 Ticks.
- After this round's logic fixes (Dream keeps, Awaken seeding, exact crank integral, split steps), the greedy bot
  to Lucid: Pawl 0:21, Rewind 8:42, Overhaul 45:26, Head 9:02, Awaken 12:02, Lucid 32:50, all 6 Journeys and 8 Dreams.
  The Dream of Waking now clears in ~1.5 min instead of ~25 min, because entering it no longer wipes the Mind,
  Chambers and Vertebrae.

## Final re-measure after the fix round (2026-12-01)

Two challenge goals were raised after the fix round shortened them: Four Wheels `goalE` 74 → 90 and Dream of
Waking `goalE` 112 → 200 (its rules cap a run near 1e207, so 200 is close to the ceiling). Greedy, seeds 1/2/3:
Pawl 0:21; first Rewind 8:26 / 7:58 / 8:27; first Overhaul 43:59 / 45:32 / 43:45; Head 9:07 / 9:28 / 9:27;
first Awaken 12:16 / 12:38 / 12:25; Lucid 33:44 / 33:35 / 33:43; 6 Journeys, 8 Dreams, 5 creatures, no stall.
Four Wheels takes 6 min when attempted at strength, but 1h40 on two seeds where the bot started it early,
abandoned and retried. Dream of Waking takes about 7 min. Sloppy (seed 12345, 130 h) is unchanged from the
table above: first Rewind 14:00, first Overhaul 2:02:36, Head 44:26, first Awaken 54:53, no Dreams cleared.

## Per-item auto-buyers bought with Cogs (2026-12-01)

The Hand and the Apprentice used to install every gear auto-buyer and every global auto-buyer, for 1 and 30 Cogs. Now each of
the 8 main gears and the 4 globals has its own auto-buyer, bought with Cogs. The Hand and the Apprentice make all of them
work twice as fast. Overhaul clears the installed auto-buyers until the Vertebrae grant them. Measured with the same
commands as above, and with the final prices in `src/02-balance.js` (no `--set`).

### Final prices

| Item | Cogs |
|---|---|
| `AUTO_GEAR_COST` (Heart → Sun Wheel) | 1 / 4 / 15 / 50 / 150 / 1e3 / 1e4 / 1e5 |
| `AUTO_GLOBAL_COST` (Bell / Ratchet / Oil / Escapement) | 25 / 50 / 100 / 200 |
| Clockmaker's Hand, The Apprentice | 1 and 30, max 1 (unchanged) |

For scale, the greedy Rewind hauls in the first Overhaul are about 2, 20, 230, 2.6k and 30k Cogs, then grow ×10 or more
each Rewind. Only the inner ladder bites: Heart to Centre Wheel plus the four globals, all bought over Rewinds 1–4 against
the Mainspring. Each outer gear's auto-buyer is bought the moment that gear is owned, with 1e5–1e15 Cogs in hand, so their
prices do not matter in the first Overhaul. That ladder repeats after every Overhaul until the Spine's Vertebrae grant the
auto-buyers. A test run with every auto-buyer free gave a first Overhaul at 41:10 (seed 3). The prices are what moves the
first Overhaul from there into the 47–50 min window.

The Hand and the Apprentice keep costs of 1 and 30. Raising them to 10 and 300 (sweep F below) did not move the first
Overhaul. Its Spine came at 7:19–7:23 on all three seeds, but in each of those runs Four Wheels took 1:40–1:43 (see
below). Raising them showed no measured benefit, so they stay put.

### Milestones, greedy (3 seeds) and sloppy (seed 12345, `NO_STALL_STOP=1`, 60 h)

| Milestone | greedy 1 | greedy 2 | greedy 3 | sloppy |
|---|---|---|---|---|
| Ratchet Pawl | 0:00:21 | 0:00:21 | 0:00:21 | 0:00:40 |
| Rewind #1 / #2 / #3 | 8:26 / 17:43 / 29:14 | 7:58 / 17:16 / 29:26 | 8:27 / 16:53 / 28:25 | 14:00 / 31:25 / 48:05 |
| Auto: Heart / 2nd / 3rd / Centre (Rewind #) | rw1 / rw2 / rw2 / rw3 | rw1 / rw2 / rw2 / rw3 | rw1 / rw2 / rw2 / rw3 | rw1 / rw3 / rw6 / rw6 |
| Auto: Great / Barrel / Crown Wheel | 41:51 / 45:14 / 46:21 | 42:55 / 45:33 / 47:41 | 41:28 / 44:58 / 46:56 | 1:43:16 / 2:00:41 / 2:05:16 |
| Auto: four globals done | 38:32 (rw4) | 39:43 (rw4) | 38:06 (rw4) | 1:34:16 (rw6) |
| Auto: Sun Wheel | 1:15:07 | 0:49:15 | 1:15:38 | 4:07:16 |
| Overhaul #1 (Heart) | 0:47:29 | 0:49:17 | 0:47:47 | 2:07:46 |
| Rewinds before Overhaul #1 | 15 | 15 | 15 | 22 |
| Overhaul #2 | 1:03:43 | 1:06:17 | 1:04:18 | 2:43:36 |
| Lungs | 1:15:29 | 1:17:33 | 1:16:00 | 2:43:36 |
| Left Arm | 1:32:00 | 1:36:52 | 1:33:24 | 4:39:56 |
| Right Arm | 2:17:15 | 2:24:34 | 2:21:06 | 11:41:06 |
| Legs | 3:54:55 | 4:06:47 | 4:15:55 | 18:43:41 |
| Spine (the Vertebrae grant all 12 here) | 7:10:01 | 6:26:02 | 6:35:41 | 30:39:01 |
| Head | 9:58:59 | 9:44:33 | 9:04:18 | 48:51:16 |
| First Awaken | 13:10:25 | 12:57:15 | 12:07:32 | 59:18:06 |
| Lucid | 34:17:23 | 33:24:22 | 33:09:59 | not by 60 h (as before) |
| Journeys / Dreams / creatures | 6 / 8 / 5 | 6 / 8 / 5 | 6 / 8 / 5 | 6 / 0 / 1 |
| Stalled | no | no | no | no (run without `--quiet`: no `STALL` line in 60 h) |
| Longest wait in run 1 / novelty gap in the first 5 min | 22s / 68s | 25s / 68s | 22s / 68s | 10s / 110s |
| Peak log10(Ticks/s) − CAP_E before Lucid | 4.15 | 2.10 | 3.11 | — |

- Greedy seconds to the Rewind threshold, runs 1..: seed 1 `458 404 363 325 110 44 18 3 2 1 …`; seed 2
  `442 409 399 356 105 39 14 4 3 1 …`; seed 3 `458 363 325 336 123 44 9 4 3 2 …`.
- Greedy challenge durations are within the earlier spread. Four Wheels takes 1:44:45, 0:20:42 and 0:04:34; the bot
  starts it early and retries, as before. The Dreams take 6 min to 2.4 h each.
- Seeds 4 / 5 / 6, same prices: first Overhaul 49:00 / 48:38 / 45:52; Lungs 1:15:41 / 1:16:01 / 1:12:13; Spine
  7:16:39 / 6:28:29 / 7:11:58; Head 9:56 / 9:41 / 9:50; first Awaken 13:05 / 12:52 / 12:59; Lucid 33:59 / 34:41 / 34:12.
  None stalled; all 6 Journeys, 8 Dreams and 5 creatures.

### Against the previous measurements

| | before | now | change |
|---|---|---|---|
| Greedy first Overhaul | 43:45 – 45:32 | 47:29 – 49:17 | +3.5 min, moved into the 47–50 aim on purpose |
| Greedy Lungs | 1:09:22 – 1:10:23 | 1:15:29 – 1:17:33 | +8 to +10%. Overhaul #1 accounts for ~3.5 min; ~2.5 min is re-fitting |
| Greedy Left Arm / Right Arm | 1:27–1:29 / 2:18–2:20 | 1:32–1:37 / 2:17–2:25 | +5 to +8% / −2 to +4% |
| Greedy Legs / Spine | 3:48–4:00 / 6:06–6:27 | 3:55–4:16 / 6:26–7:10 | +1 to +8% / +5 to +11% (seed 1) |
| Greedy Head / Awaken / Lucid (final re-measure) | 9:07–9:28 / 12:16–12:38 / 33:35–33:44 | 9:04–9:59 / 12:08–13:10 / 33:10–34:17 | −4 to +10% / −2 to +7% / −2 to +2% |
| Sloppy first Rewind / Overhaul | 14:00 / 2:02:36 | 14:00 / 2:07:46 | +4%, under 2:15 |
| Sloppy Right Arm / Legs / Spine / Head / Awaken | 10:47 / 17:29 / 28:25 / 44:26 / 54:53 | 11:41 / 18:44 / 30:39 / 48:51 / 59:18 | +7 to +10% (the Left Arm is 19% earlier) |

The Spine spread is the bot's Four Wheels retries, not the prices. Over the six seeds, the runs where Four Wheels took
1:40–1:45 reached the Spine at 7:10–7:17, and the runs where it took 4–21 min reached it at 6:26–6:36. The same split
shows with ladder A and ladder F.

### Re-fitting after each Overhaul

From Overhaul #1 until the Spine (~6.5–7.2 h greedy, ~30.6 h sloppy), every Overhaul starts with nothing fitted. Every
Awakening before the Owl starts that way too, until its Spine is rebuilt. The `REFIT1` line covers only the window from
Overhaul #1 to the first Spine:

| | greedy 1 | greedy 2 | greedy 3 | sloppy |
|---|---|---|---|---|
| Overhauls in the window | 213 | 204 | 221 | 201 |
| …of which all 12 got fitted before the next reset | 199 | 189 | 197 | 182 |
| Time to fit all 12: median / p90 | 21 s / 48 s | 22 s / 62 s | 23 s / 47 s | 164 s / 169 s |
| Median share of an Overhaul spent before all 12 were in | 30% | 32% | 34% | 55% |
| Share of the window's time with an auto-buyer unlocked but short of Cogs | 10% | 11% | 10% | 8% |

Most of the time before all 12 are in is waiting for the gears themselves. A gear's auto-buyer needs that gear owned in
the run, and the Sun Wheel comes last or not at all. Hence most of the unfinished Overhauls lack only the Sun Wheel.
The Cogs are the binding limit for 8–11% of the window. Over the second layer the re-fit shrinks:

- Overhauls #2–#4, the first 15–20 min of the second layer, replay the Rewind ladder from 2 Cogs. In seed 1 they took
  974 s (not finished; 601 s short of Cogs), 684 s and 279 s.
- Overhauls #5–#11 take 1.5–3 min to re-fit, in runs of 1–4.5 min. Seed 1: 82–137 s, and 5–50% of each run short of
  Cogs for one.
- From about Overhaul #12, a re-fit takes ~20 s in a ~95 s run. 200 or so of the ~210 Overhauls in the window are like
  this, so the median is 21–23 s.
- Sloppy takes 2–3 min in Overhauls of 12–16 min, with 2–4 min of each short of Cogs, every time until its Spine at 30.6 h.

This re-fitting accounts for the ~2.5 min the Lungs lose beyond the Overhaul #1 shift, and for most of sloppy's +7–10%.
Ladder A, the cheaper placeholders, is only a little cheaper here. Over all re-fit runs it was short of Cogs 8% of the
time for greedy and 7% for sloppy, against 10–11% and 8% with B. Its later milestones still come in earlier (see the
fallback below).

### Sweep (greedy first Overhaul, mean of seeds 1–5, with sloppy's)

| Ladder (gears; globals; Hand, Apprentice) | greedy mean [per seed] | sloppy |
|---|---|---|
| A: 1/3/10/30/100/300/1e3/3e3; 20/30/40/60; 1, 30 (the logic lane's placeholders) | 46.7 [45.4 47.7 46.0 48.2 46.0] | 2:08:51 |
| **B: 1/4/15/50/150/1e3/1e4/1e5; 25/50/100/200; 1, 30 (chosen)** | **48.4 [47.5 49.3 47.8 49.0 48.6]** | **2:07:46** |
| F: as B; Hand 10, Apprentice 300 | 48.1 [46.8 49.9 47.8 47.1 48.8] | 2:08:51 |
| G: 1/5/15/50/200/2e3/2e4/2e5; 30/60/100/200; 5, 200 | 47.0 [45.7 48.7 46.3 46.9 47.1] | 2:12:16 |
| B2: as B; globals 20/40/60/100 | 49.3 [49.0 49.4 48.7 50.4 49.2] | 2:08:46 |

The first Overhaul does not change smoothly with price: B2 is cheaper than B and slower. Read differences under ~1 min
as noise. B was the most consistent ladder inside the window.

### Targets

| Target | Measured | |
|---|---|---|
| Heart Gear auto-buyer affordable from the first Rewind | 1 Cog. The first haul is 2 (greedy) or 1 (sloppy); both buy it at Rewind #1 | ok |
| Gears 1–4 automated within 3–4 Rewinds | Heart rw1, Second and Third rw2, Centre rw3 (greedy). Sloppy: rw1 / rw3 / rw6 / rw6 | ok greedy; sloppy by rw6 |
| All eight plus the four globals before the first Overhaul, not trivially | Globals by rw4 (~38 min); gears 1–7 by ~47 min; the Sun Wheel in 1 of 3 seeds | see misses |
| Greedy first Overhaul 45–60 (aim ~47–50) | 47:29 – 49:17 | ok |
| Sloppy first Overhaul under ~2:15 | 2:07:46 | ok |
| Later milestones within ~10% | mostly +2 to +8%; greedy Lungs +8 to +10%, sloppy Head +10%. The +11% Spine on seed 1 is Four Wheels | borderline at the edges |
| Nothing stalls | no stall on 6 greedy seeds to Lucid; sloppy prints no `STALL` in 60 h | ok |
| Re-fitting after an Overhaul is quick | greedy: 5–16 min for Overhauls #2–#4, 1.5–3 min to #11, then ~20 s. Sloppy: 2–3 min in every 12–16 min Overhaul until the Spine. 8–11% of the window short of Cogs | quick for greedy after the first ~20 min of layer 2; a real, if small, cost for sloppy |

### Fallback: ladder A (1/3/10/30/100/300/1e3/3e3; 20/30/40/60)

Full runs with the same bot. Greedy seeds 1 / 2 / 3:

| Milestone | greedy 1 | greedy 2 | greedy 3 |
|---|---|---|---|
| First Overhaul | 45:26 | 47:44 | 45:57 |
| Lungs | 1:12:24 | 1:14:52 | 1:13:25 |
| Left Arm | 1:29 | 1:32 | 1:30 |
| Right Arm | 2:21 | 2:19 | 2:18 |
| Legs | 4:09 | 4:03 | 4:08 |
| Spine | 6:30 | 6:12 | 6:26 |
| Head | 9:32 | 9:53 | 9:27 |
| First Awaken | 12:41 | 13:00 | 12:26 |
| Lucid | 34:01 | 34:25 | 33:24 |

Seed 3 tripped the stall detector once and then recovered.

Sloppy: first Overhaul 2:08:51, Right Arm 10:26, Legs 17:49, Spine 28:07, Head 46:25, first Awaken 56:52.

Every hard bound holds with margin: later milestones are within ~6% (greedy Lungs +4 to +6%; sloppy Head +4.5%).
Ladder A misses only the 47–50 aim, at 46.7 min mean over 5 seeds. Switch to A if the later layers matter more than the
first Overhaul's aim.

### Misses and caveats

- **The Sun Wheel's auto-buyer before Overhaul #1 depends on the game, not on the price.** It needs the Sun Wheel owned in
  the current run. The greedy bot first buys that gear 1–60 s before the Overhaul button lights, and it Overhauls on the
  first chance. Only seed 2 fitted it before the Overhaul, at 49:15. That was already tight before this change: PACING
  above notes the 8th gear first bought ~20 s before the Overhaul. No price fixes it, so the bot is not taught to buy it
  in the last second. The first time it could be bought (`AUTOCAN`) was 47:29, 49:04 and 47:34.
- **The outer gears' prices are not decisions in the first Overhaul.** Cogs grow ×10 or more per Rewind from Rewind #4,
  so 1e3 / 1e4 / 1e5 are 0.0001–0.2% of what is in hand when those gears arrive. Only the Heart-to-Centre ladder and the
  globals compete with the Workshop. If the outer ones should feel like a choice, they need a different currency or
  gate, not a bigger number.
- **The first second-layer Overhauls are slow to re-fit.** Overhauls #2–#4 replay the 2 → 20 → 230 Cog ladder. That is
  the bulk of the Lungs' +2.5 min.
- **A soft stall-detector trip, seen with the placeholder prices.** Greedy seed 3 (ladder A) tripped the 60 min
  no-progress rule once in its second Awakening at 16:56, while saving for the Head after the Dream of One Hand. With
  `NO_STALL_STOP=1` it recovered and reached Lucid at 33:24. It did not happen with the final prices or on seeds 4–6.
- **Sealing under noWorkshop is an open question.** The logic lane leaves `autobuy` unlocked under noWorkshop (Dream of
  Fog), where the old Hand was sealed. The pacing is not sensitive to it: Fog takes 8–10 min either way.

### Bot changes (`tools/bot.js`)

- **Greedy fits auto-buyers in the game's order**: Heart outward, then `GLOBAL_ORDER`, each as soon as it is affordable.
  When the next Mainspring level is cheaper than the next auto-buyer, the Mainspring goes first (`AUTO_VS_SPRING`, default
  1). A gear's auto-buyer needs that gear owned this run, so for a gear already reached this Overhaul its price is held
  back while the Cogs in hand cover it. Otherwise leftovers go to the cheapest Workshop item. Cogs come in ~×10 hauls, so
  saving them would only starve the Workshop. The Hand and the Apprentice are cheapest-first with the rest of the Workshop.
- **Sloppy puts auto-buyers in its cheapest-first pool.** They are listed before the Workshop, so a tie at 1 Cog goes to
  the Heart's auto-buyer.
- **Manual buying is per row.** Greedy skips a row only when its auto-buyer is active and bulk (`M.autoBulk`). Sloppy
  skips any row whose auto-buyer is active. The 2 s decision interval needs all 12 active.
- **Fix: x10 is all-or-nothing in the game.** A greedy Ratchet ×20 that could never be afforded was denied every
  second and blocked all main-train buying. That was the stall seen once the old Hand stopped buying gears. Main-train and
  global bulk is now clamped to what Max can afford (`fitN`). Body trains keep the old all-or-nothing x10.
- **New output lines with `--line`**:
  - `AUTO`: first fitting of each auto-buyer, with its Rewind number, and when all 12 were fitted.
  - `AUTOCAN`: first decision at which each could be bought, and when the Vertebrae granted them.
  - `REFIT`: re-fit statistics over every run that started with something to re-fit.
  - `REFIT1`: the same, for the window from Overhaul #1 to the first Spine, as in the table above.
  - `DEBUG_DENY=1` prints every refused action.

## Time warp rework: sustainable warp and bursts (2026-12-02)

The old warp burned a flat `(f-1)` Steam/s from a fixed 600 tank, so a handful of Lungs gears made x10 permanent within
minutes. The new rule (CONTRACT §5 and "Steam and time warp"): factor `f` burns `WARP_DRAIN * WARP_DRAIN_GROWTH^(f-2)`
Steam per real second, the tank holds `STEAM_CAP_SECS` of the Lungs' own breathing (at least `STEAM_CAP`), and
`I.body.warpSustain(s)` is the highest factor the breathing pays for indefinitely. Anything faster is a burst from the tank.

Measured with the same commands as above (`--line --quiet`, greedy seeds 1/2/3 to Lucid, sloppy seed 12345 for 60 h with
`NO_STALL_STOP=1`), with the final constants in `src/02-balance.js`.

### Fitting the drain to the Lungs

The Lungs' breathing is driven by cascade compounding over time (teeth^0.4 and mult^(1/3) down five gears), not by
purchases. Raising the Lungs' cost growth from 1.6 to 4 barely moved it. log10 Steam/s, greedy seed 1:

| | Left Arm | Right Arm | Legs | Spine | Head | first Awaken |
|---|---|---|---|---|---|---|
| no warp at all (`NO_WARP=1`) | 0.3 | 1.4 | 7.3 | 10.1 | 14.4 | 25.4 |
| final constants | 0.2 | 1.3–3.7 | 6.5 | 9.1–9.6 | 15.7–15.9 | 23.4–23.5 |

That is ~24 orders of magnitude from the Lungs to the first Awaken, so a notch is 3 of them: `WARP_DRAIN = 1`,
`WARP_DRAIN_GROWTH = 1000` (x2 at 1/s, x3 at 1e3/s ... x10 at 1e24/s). With `WARP_DRAIN_GROWTH = 10` (the first draft)
the notches were 1 order each: x10 was sustained at 4:26 and Lucid came at 18:40–19:04.

### Milestones

| Milestone | greedy 1 | greedy 2 | greedy 3 | sloppy |
|---|---|---|---|---|
| Pawl / first Rewind / first Overhaul | 0:21 / 8:26 / 47:29 | 0:21 / 7:58 / 49:17 | 0:21 / 8:27 / 47:47 | 0:40 / 14:00 / 2:07:46 |
| Lungs | 1:15:29 | 1:17:33 | 1:16:00 | 2:43:36 |
| Left Arm | 1:33:16 | 1:37:21 | 1:35:13 | 4:28:56 |
| Right Arm | 2:36:31 | 2:35:18 | 2:44:40 | 7:21:21 |
| Legs | 4:18:48 | 4:13:26 | 4:15:13 | 11:16:51 |
| Spine | 6:11:09 | 6:03:24 | 6:48:58 | 16:43:01 |
| Head | 8:55:58 | 8:38:44 | 9:10:06 | 28:19:26 |
| First Awaken | 14:53:18 | 14:36:12 | 14:59:26 | 35:33:46 |
| Lucid | 32:34:50 | 32:10:55 | 32:57:56 | not by 60 h |
| Journeys / Dreams / creatures | 6 / 8 / 5 | 6 / 8 / 5 | 6 / 8 / 5 | 6 / 0 / 1 |
| Stalled | no | no | no | no permanent stall: 6 h flat inside the Dream of One Hand (35:34–41:34, `STALL` lines from the unquieted run), abandoned at the bot's 6 h timeout, then steady again |
| Bot wall time | 52 s | 51 s | 52 s | 34 s |

Everything up to and including the Lungs is identical to the previous section, to the second: nothing before the Lungs
touches warp, Self, Clarity or Barehanded.

- Journeys: Silent Road 1:39–2:21, Long Climb 1:40–2:07, Four Wheels 7:47 / 11:53 / 1:40:48 (seed 3: the bot's early
  start and retry, as before), Dry Bearings 1:20–2:05, Loose Teeth 2:04–2:18, Barehanded 1:45–2:04.
- Dreams (all cleared, every seed): One Hand 1:26–1:34, Silence 1:15–1:19, Small 1:15–1:17, Stillness 0:44–0:49,
  Fog 0:07–0:08, Lead 0:48–0:52, Rust 0:11–0:15, Waking 0:14–0:40.
- Peak log10(Ticks/s) − CAP_E before Lucid: 2.71 / 3.70 / 1.80.

### When each sustainable warp is first reached

| | x2 | x3 | x4 | x5 | x6 | x7 | x8 | x9 | x10 |
|---|---|---|---|---|---|---|---|---|---|
| greedy 1 | 1:19:20 | 2:49:10 | 3:52:50 | 6:06:50 | 7:40:10 | 8:20:40 | 9:21:40 | 10:27:40 | 19:26:10 |
| greedy 2 | 1:21:20 | 2:23:00 | 3:46:00 | 5:57:40 | 7:26:10 | 8:14:50 | 9:02:20 | 10:03:30 | 19:15:00 |
| greedy 3 | 1:19:50 | 2:23:40 | 3:49:00 | 6:04:20 | 7:55:40 | 8:40:50 | 9:31:00 | 10:32:00 | 19:40:40 |
| sloppy | 2:47:30 | 7:05:50 | 12:25:30 | 19:23:20 | 25:55:20 | 28:47:50 | 29:24:20 | 30:40:20 | not by 60 h |

In order: x2 four minutes after the Lungs; x3 around the Right Arm (2:23–2:49); x4 just before the Legs; x5 at the Spine;
x6–x7 in the hour before the Head; x8–x9 in the first 1.5 h of the Head; x10 4.5 h into the second Awakening. Awaken
takes the Lungs, so every Awakening re-climbs from nothing (greedy 1, time from the Awakening's start):
- Awakening 1: x2 at +4 min, x9 at +3:36, x10 at +4:33.
- Awakenings 2–3, the Dreams of Silence and the Small: top out at x9.
- Awakenings 4–6: x10 at +0:35 to +1:08.
- Awakening 7: x9 at +5 min.

Greedy spends 30 of its ~32.5 h with warp on (the ×-weighted extra is ~170 h of game time) and bursts 18–25 times a run.
A 30 s burst one notch up (from a 90% tank) is available ~42% of the time below x10. It is the top 1.3 orders of
magnitude before each notch, where the tank holds more than 1/19 of the next factor's burn. Just after a notch is
reached a burst lasts about `600 / 999` s.

### Final constants and other changes

| Constant | before | now |
|---|---|---|
| `WARP_DRAIN` | 1 (flat `(f-1)` rule) | 1 |
| `WARP_DRAIN_GROWTH` | — (draft: 10) | 1000 |
| `STEAM_CAP` / `STEAM_CAP_SECS` | 600 fixed / — | 600 / 600 (unchanged from the draft) |
| Mind Self (`m12`) cost | 1e20 Thought | 1e25 |
| Mind Clarity (`m10`) | Body trains ×10 | Body trains ×3 |
| Barehanded (`j6`) `goalE` | 121 | 128 |

Why: with warp now x7–x9 after the Head instead of a flat x3, Head → first Awaken took 1:09–1:18 (aw1 9:41–10:17) and
Lucid ~22 h. Self cost alone fixed the times: 1e25 gave aw1 12:28 / Lucid 27:26, 1e27 gave 13:44 / 30:09, and 1e28
gave 14:43–15:09 / 32:41–33:20. Self alone, however, left x10 sustained at 10:48–11:24, ~4 h before the first Awaken.
Clarity is the post-Head jump in the Lungs: ×10 on train speed compounds down five gears. At ×3 it pushes x10 into the
second Awakening, and Self comes back down to 1e25 to keep aw1 at ~14.5–15 h. Sweep with Clarity ×3, seed 1:

| Self cost | aw1 | Lucid | x10 |
|---|---|---|---|
| 1e25 | 14:53 | 32:35 | 19:26 |
| 3e25 | 15:29 | 34:33 | 20:35 |
| 1e26 | 16:25 | 37:03 | 21:02 |
| 1e27 | 18:52 | 41:11 | 17:39 |

Before Clarity changed (at ×10), Self 1e30 stalled the bot in its second Awakening. The other levers in the brief were
not needed: `STEAM_CAP`, `STEAM_CAP_SECS`, the Lungs train, Breath, steamPressure and the second-layer levers are
unchanged.

### Against the previous measurements

| | before | now |
|---|---|---|
| Greedy Left Arm / Right Arm | 1:32–1:37 / 2:17–2:25 | 1:33–1:37 / 2:35–2:45 |
| Greedy Legs / Spine | 3:55–4:16 / 6:26–7:10 | 4:13–4:19 / 6:03–6:49 |
| Greedy Head / first Awaken / Lucid | 9:04–9:59 / 12:07–13:10 / 33:10–34:17 | 8:39–9:10 / 14:36–14:59 / 32:11–32:58 |
| Sloppy Right Arm / Legs / Spine / Head / Awaken | 11:41 / 18:44 / 30:39 / 48:51 / 59:18 | 7:21 / 11:17 / 16:43 / 28:19 / 35:34 |

Sloppy is 37–45% faster from the Right Arm on (the Left Arm is 4% faster). The old bot only ever warped in the greedy policy (a flat x3), so sloppy
had no warp at all; it now sets the sustainable factor every 3 minutes.

### Instrument checks

- **Step size at high warp.** The bot's 1 s steps carry ~10 s of game time at x10. Greedy seed 1 at `STEP_FIXED=0.25`
  against the default steps:

  | | 0.25 s steps | default steps |
  |---|---|---|
  | first Overhaul | 45:35 | 47:29 |
  | Lungs | 1:12:21 | 1:15:29 |
  | Legs | 3:44:51 | 4:18:48 |
  | Spine | 5:24:37 | 6:11:09 |
  | Head | 8:26:13 | 8:55:58 |
  | first Awaken | 14:15:23 | 14:53:18 |
  | x2 / x6 / x9 | 1:16 / 7:03 / 9:52 | 1:19 / 7:40 / 10:28 |

  The finer steps are 4–13% faster all along, including before the Lungs, so this is the step's resolution and not the
  warp. Every milestone stays in its window.
- **Offline time is not covered.** With a sustained warp, offline catch-up runs at that factor, so 12 h away at x6 are
  72 h of game time. No pacing number here includes offline time.

### Bugs fixed in the first implementation

- **Clamp order.** Breathing was clamped to the tank before the burn. From a full tank, each step therefore discarded
  that step's breathing while still burning: a sustained warp lost `rate · dt` per step (300 s at x3 from a full 6000 tank:
  3000 left instead of 6000), and `warpSecs` / the step split disagreed with what happened. The step now records its
  burn first (`s._wb`); breathing may land up to `cap + burn`, and the hook burns, then clamps.
- **Free warp.** A step was warped whole whenever `warp.on`. With an empty tank, a tank too small for one step, or the
  Lungs gone, the hook only switched warp off after the step had already run warped. The split also ignored expiries
  under 1e-6 s. One Steam and x10 bought a whole 36 s offline step at x10. Warp now scales by the paid share of the step
  (`warpCover`, like Overwind).
- **`steamRate` without the Lungs** returned the Lungs train's rate when a gear level was left over, so the tank and
  `warpSecs` could act as if the Lungs were built. It is now 0 without them.
- **`steamCap` every step** recomputed `sim.rate('lungs')` twice per step. It is now cached on the mods object (`M._sc`).
- **BN/Number at huge Steam: no bug.** `BN.sub` floors at zero, so an over-full tank never lowers `tot.steam`. It ignores a
  subtrahend 17+ orders smaller, which is harmless: a burn below 1e-17 of the tank is a sustained factor anyway.

### Misses and caveats

- **Greedy seed 3's Spine is late:** 6:49 against a 6–6.5 h target. That is the bot's Four Wheels retry (1:40), as in every
  earlier measurement. Legs come at 4:13–4:19, slightly after "~4 h".
- **x8 and x9 arrive in the Head's first 1.5 h, before the first Awaken.** The brief allows "x6–x7 around the Head". x10
  waits for the second Awakening.
- **Bursts are a near-the-notch thing at `WARP_DRAIN_GROWTH = 1000`.** A ≥30 s burst one notch up exists ~42% of the
  time. Raising `STEAM_CAP_SECS` would widen that window but lengthen the ten-minute refill.
- **steamPressure grows much larger.** It is Ticks × `(1 + log10(1 + tot.steam))^2`. `tot.steam` now grows with the
  scaled tank, to roughly (1+24)^2 ≈ 600 late in a run. Before, the fixed tank kept it to tens (an estimate, not
  measured). It is included in every number above and was not retuned.
- **Sloppy clears no Dream in 60 h, as before.**
- **The Lungs panel was checked only by mounting it.** In `dist/idol.html` under Chromium, at 1e26 Steam/s it shows the
  tank, the burn, "Sustained" and "sustain ×10", with no errors. The smoke test itself does not reach the Lungs.
- **`warpLocked` refuses at exactly 0 Steam even when the breathing sustains the factor.** The tank refills the next
  frame, so it is cosmetic. Sloppy was measured only at the final Self cost (1e25).

### Bot changes (`tools/bot.js`)

- **Greedy** keeps the warp at `warpSustain` at all times. When the tank is ≥90% full it bursts at the highest factor
  whose net tank time is ≥30 s, until the tank is under 10% or the burst ends, then drops back. The thresholds are
  `WARP_BURST_HI` / `WARP_BURST_LO` / `WARP_BURST_SECS`.
- **Sloppy** sets the sustainable factor every `SL_WARP_EVERY` (180) s and never bursts. Each warp action is gated by
  `I.can`. `NO_WARP=1` disables warp for both policies.
- **New `--line` lines:**
  - `SUS`: first time each sustainable factor is reached, warp-on hours, extra game hours, bursts, and burst availability.
  - `SUSAW`: the same per Awakening, measured from its start.
  - `LUNGSE`: log10 Steam/s at each part and before each Awaken.
  - Sustain is sampled every 10 s of sim time in the run loop, not in `decide`.

## No dead ends: star ranks, Masterworks, Grip / Reach / Miles (2026-12-04)

The logic lane added:
- star ranks (endless Temper after the Heart);
- three uncapped Masterworks;
- Grip → cascade teeth, Reach → Blueprints, Miles² → gear speed;
- Bell Cam octaves;
- the Fox's new keep.

At the spec's initial numbers the greedy bot built the Head at 1:52–1:57. Lucid came at 4:53–5:00, or 3:59 on seed 1 once
the bot also bought Masterworks. This section retunes the numbers; no behaviour changes.

Measured with the final `src/02-balance.js`:
- greedy: `node tools/bot.js --policy greedy --until lucid --max-hours 70 --line --quiet --seed N` for N = 1–6;
- sloppy: `NO_STALL_STOP=1 node tools/bot.js --policy sloppy --until lucid --max-hours 60 --line` (seed 12345).

Scratch output is in `~/idol-pacing-scratch/nde/` (`*.fin3.txt`).

**The greedy bot leaves the game's auto-Temper on once Reach fits it, as it did before.** That pass takes every star rank
the moment a gear caps, up to 20 times a step. It measured faster than the bot's own judgement:

| Greedy policy after Reach | Legs | Head | First Awaken | Lucid |
|---|---|---|---|---|
| auto-Temper on (blind ranks) | 3:20–3:26 | 7:08–7:37 | 9:22–10:04 | 25:46–26:28 |
| auto-Temper off, ranks only when the climb back fits the run | 4:11–4:26 | 8:52–9:10 | 12:29–13:19 | 30:52–31:49 |

The second row is an earlier draft of these numbers. Most players leave auto-Temper on (it is on by default), so the
numbers below are tuned for the first row.

The control in this pass (auto-Temper off, no star ranks) lost 48 min to 2026-12-02 by the Legs. The likely cause is that
it Tempered ordinary tiers once per bot decision instead of in every automation pass. This is not verified: the old
auto-Temper cannot be reproduced now that it also takes star ranks.

### Milestones

| Milestone | greedy 1 | greedy 2 | greedy 3 | greedy 4–6 | sloppy | target (greedy) |
|---|---|---|---|---|---|---|
| Pawl / first Rewind | 0:21 / 8:26 | 0:21 / 7:58 | 0:21 / 8:27 | 0:21 / 8:05–8:22 | 0:40 / 14:00 | unchanged |
| First Overhaul | 47:11 | 49:01 | 47:35 | 45:38–48:53 | 2:08:46 | unchanged (47:29 / 49:17 / 47:47) |
| Lungs | 1:14:52 | 1:16:57 | 1:15:53 | 1:12:29–1:15:49 | 2:49:56 | 1:10–1:20 |
| Left Arm | 1:31:33 | 1:34:35 | 1:33:22 | 1:29:01–1:32:52 | 4:49:36 | 1:30–1:45 |
| Right Arm | 2:23:46 | 2:22:35 | 2:24:18 | 2:21:08–2:26:17 | 9:55:26 | 2.3–3 h |
| Legs | 4:09:06 | 4:02:00 | 4:06:37 | 4:01:08–4:13:58 | 15:09:11 | 4–4.5 h |
| Spine | 6:00:28 | 5:57:28 | 6:02:50 | 5:55:24–6:05:09 | 22:51:36 | 6–7 h |
| Head | 9:09:14 | 9:23:32 | 9:14:22 | 8:54:38–9:20:27 | 30:17:21 | 8.5–10 h |
| First Awaken | 12:33:44 | 12:47:16 | 12:21:36 | 12:05:01–12:20:06 | 35:49:16 | 12–16 h |
| Lucid | 33:33:40 | 34:10:24 | 33:34:35 | 33:04:55–33:25:25 | not by 60 h | 30–45 h |
| Journeys / Dreams / creatures | 6 / 8 / 5 | 6 / 8 / 5 | 6 / 8 / 5 | 6 / 8 / 5 | 6 / 0 / 1 | all |
| Stalled | no | no | no | no | no permanent stall (see Misses) | |
| Bot wall time | 96 s | 97 s | 96 s | 95–97 s | 53 s | |

Seeds 4–6 have no 2026-12-02 measurement. Their first Overhaul, 45:38–48:53, comes before the Heart and is unaffected by
this pass apart from the Bell octave.

- **Journeys (greedy, seeds 1–3):**
  - Silent Road 0:23–0:29, Long Climb 0:26–0:35, Four Wheels 10:17–15:15;
  - Dry Bearings 3:35–5:43, Loose Teeth 10:29–12:40, Barehanded 3:34–4:17.
- **Dreams (greedy, seeds 1–3; all cleared):**
  - One Hand 1:10–1:12, Silence 2:03–2:17, Small 0:35–0:39, Stillness 0:58–1:09;
  - Fog 0:08, Lead 0:04, Rust 2:08–2:27, Waking 0:37–0:38.
- **Creatures (greedy, seed 1 log):** Moth at the first Awaken, Beetle at the 3rd, Fox at the 5th. By the Sparks arithmetic
  the Owl comes at the 7th and the Hare at the 8th. The Whale (400) is never affordable: 255 Sparks in all, 218 spent on the
  other five.
- **Sloppy against 2026-12-02:**

  | Milestone | then | now | change |
  |---|---|---|---|
  | First Rewind | 14:00 | 14:00 | 0% |
  | First Overhaul | 2:07:46 | 2:08:46 | +0.8% |
  | Lungs | 2:43 | 2:50 | +4% |
  | Left Arm | 4:29 | 4:50 | +8% |
  | Right Arm | 7:21 | 9:55 | +35% |
  | Legs | 11:17 | 15:09 | +34% |
  | Spine | 16:43 | 22:52 | +37% |
  | Head | 28:19 | 30:17 | +7% |
  | First Awaken | 35:34 | 35:49 | +0.7% |

- **Sustained warp (greedy, seeds 1–3):**

  | | x2 | x3 | x4 | x5 | x6 | x7 | x8 | x9 | x10 |
  |---|---|---|---|---|---|---|---|---|---|
  | 2026-12-02 | 1:19–1:21 | 2:23–2:49 | 3:46–3:52 | 5:58–6:07 | 7:26–7:56 | 8:15–8:41 | 9:02–9:31 | 10:04–10:32 | 19:15–19:40 (2nd Awakening) |
  | now | 1:19–1:21 | 2:01–2:04 | 2:46–2:49 | 3:17–3:22 | 4:22–4:32 | 5:17–5:20 | 6:10–6:15 | 8:09–8:16 | 10:12–10:27 (1st Awakening) |

### Design goal 1: no dead ends

The bot probes four moments:
- 10 minutes after the Legs, and 10 minutes after the Head (a part is built right after an Overhaul, when the Cogs and the
  new resource are still 0);
- just before the first Awaken;
- at Lucid (inside the Dream of Waking, 38 min into that Awakening).

At each it doubles one resource on a clone and reads the instant change.

For Cogs it doubles the larger of the pile in hand and one Rewind's gain. It also reports what the doubling buys in
Masterworks: log 2 / log 1e6 = 0.05 of a level, converted into each Masterwork's own effect.

"Measurable" here means a change of at least 0.5% in the quantity named, the smallest step the buy controls print
(`I.fmtPct` shows one decimal).

Ranges over seeds 1–3:

| Doubling | Legs + 10 min | Head + 10 min | First Awaken | Lucid (Dream of Waking) |
|---|---|---|---|---|
| **Grip** | cascade teeth +2.10–2.12% | +1.17% | +0.98–0.99% | +5.58% |
| **Reach** | Blueprints per Overhaul +2.32–2.36% | +1.18–1.19% | +0.98–1.00% | +5.58% |
| **Miles** | Ticks/s (= gear speed) +5.65–5.82% | +1.42–1.43% | +1.17–1.19% | +8.49–8.50% |
| **Cogs**, Ticks/s through Cog Memory | +1.32–1.35% | +0.45–0.50% | +0.37% | 0 (0 Cogs: the snapshot fell right after a reset) |
| **Cogs**, as Masterwork levels | +0.05 level each: Drafting +1.13% Blueprints, Lathe +0.70% train speed, Mainspring of Stars +2.06% Ticks | same | same | same |
| **Workshop**: entries open and not maxed | 4 | 3 | 3 | 3 |
| **Workshop**: cheapest price vs Cogs in hand | 1e44.7–1e46.1 vs 1e43.9–1e44.8 | 1e130–1e132 vs 1e119–1e132 | 1e160–1e162 vs 1e159.8–1e160.9 | 1e86 vs 0 |

Grip's instant Ticks/s change is 0%: teeth are cascade growth and show over the next minutes. Its auto-buyer interval has
sat at the 0.05 s floor since the Left Arm, as before.

The Lucid column is inside the Dream of Waking (no Menagerie, no Journey rewards), where every resource is ~1e4.4.

Cells under the 0.5% bar:
- Cog Memory's Ticks/s: 0.45–0.50% at Head + 10 min, 0.37% at the first Awaken, and 0 at Lucid (0 Cogs in hand);
- Grip's instant Ticks/s: 0% everywhere, by design.

Every Grip, Reach and Miles cell is at least 0.98%. The Masterwork value of doubled Cogs is 0.70–2.06% everywhere.

**Before the change.** A control run on the same bot, with the new effects off and no star ranks, read 0% in every Grip
and Reach cell. Its main-gear records gap was 7:24 and its Workshop records gap 12:54.

**Main gears.** After the first Overhaul, the longest stretch with no main-gear purchase or Temper at all is 1:09–1:14
(seeds 1–6). Counting only *progress*, the longest gap is 0:42–0:56. Progress means a gear reaching a height
(`1000·(metal + stars) + level`) it never had in this Awakening.

**Workshop.** The longest gap between any Workshop purchases is 1:11–1:21. The longest gap between Workshop *record* levels
is 1:13–1:21. Both fall around 15–16 h, in the second Awakening, while the Cog peak re-climbs.

### Design goal 2: no long lulls

The lull list holds:
- a part built;
- a Mind node;
- a Journey or Dream done;
- a creature;
- a new sustained warp level in the current Awakening;
- a Masterwork level;
- a star rank.

| Counting | Longest stretch after the first Overhaul (seeds 1–6) | Where |
|---|---|---|
| any of them | 23–26 min | 19–20 h |
| records only (star ranks and Masterwork levels count only when they beat the best ever) | 1:55–2:04 | 14:55–15:43, the second Awakening, while the Head (6e10 Blueprints) is re-earned |

The records-only runners-up are 1:24–1:47 around 30–31 h, in the Dream of Rust. The audit's lull (4 h 38 m after the Head,
waiting for Self at 1e25 Thought) is gone. The Mind ladder now spans 1e11–1e48 Thought.

On seed 1 the first ten nodes come between the Head (9:09) and 12:31. They are 0–41 min apart, except 80 min from Obsession
to Clarity. The first Awaken follows 3 min after Clarity, without Genius or Self.

### Design goal 3: star ranks

| Star ranks (seeds 1–3) | Legs + 10 min | Head + 10 min | First Awaken | Lucid |
|---|---|---|---|---|
| on the 8 gears now | 32 (9/8/8/7 on the four inner gears) | 178–202 (19–28 per gear) | 254–256 (29–35 per gear) | 0 (Dream of Waking run) |
| highest rank ever | 14 | 28 | 34–35 | 35 |

Sloppy: Legs + 10 min 2 / 14; Head + 10 min 0 / 26; first Awaken 256 / 35.

- **Record ranks:** rank 1 at 1:02–1:03 (Heart Gear, 15 min after the Heart). Rank 10 at 2:11–2:15, 20 at 5:25–5:36,
  30 at 9:58–10:34, 35 at 12:18–12:29 (one seed at 19:42).
- **Totals:** greedy takes 521k–529k ranks to Lucid, mostly through auto-Temper: 1k–58k an hour, or 0.3–16 a second
  averaged over the hour. Sloppy takes 520k, up to 60k in an hour.
- **Cadence:** every Overhaul resets the ranks, and so does every Rewind until Vertebra 30 keeps the metal. Each run then
  re-climbs 25–35 per gear. Inside an hour, two ranks of the
  same gear are a median 0–1 s apart. A *new* highest rank comes every 10–60 min.
- **Recovery:** after a rank, Ticks/s is back in a median 0 s (p90 1 s, max 72–162 s). Climbing back to the gear's old level
  costs `STAR_COST_MUL` = 1e8 of Ticks (9.6 orders of magnitude with the 10 extra levels).
- **Why `STAR_COST_MUL` is no larger: the blind takers.** Sloppy takes every rank, and so does auto-Temper. The Heart Gear
  is the cheapest gear to rank, and its speed *is* Ticks/s. A rank drops it to level 5 at a price `STAR_COST_MUL` times
  higher, and above ~1e8 to 1e10 a young run cannot climb out:

  | `STAR_COST_MUL` | sloppy, new effects off | with the final numbers |
  |---|---|---|
  | 1e9 | — | first `STALL` hour at 17 h, before the first Awaken |
  | 1e10 | Spine / Head / first Awaken at 18:39 / 23:22 / 26:26, then 29 `STALL` hours | first `STALL` hour at 5:38 |
  | 1e12 | stalled at 9 h | — |
  | 1e15 | stalled at 6 h | — |
  | 1e20 / 1e25 / 1e30 | stalled at 4.5–7 h | — |

  At 1e8, sloppy's `STALL` hours all come after the first Awaken.
- **`STAR_GAIN` 1.1.** Each rank also adds 10 to the cap, and that alone is a large boost. On the final numbers,
  `STAR_GAIN` 2 gives a first Awaken at 5:44 and Lucid 13:01; `STAR_GAIN` 10 gives 2:49 and 7:05.

### Design goal 4: Masterworks

| Masterwork levels (seeds 1–3) | Legs + 10 min | Head + 10 min | First Awaken | Lucid | records by Lucid |
|---|---|---|---|---|---|
| Drafting / Lathe / Mainspring of Stars | 0 / 0 / 0 | 12 / 11–12 / 11 | 17 / 16–17 / 16 | 5 / 4 / 3 | 20 / 20 / 19 |

- **First levels:** Drafting 3:22–3:27, Lathe 3:41–3:47, Mainspring of Stars 4:31–4:36.
- **Record levels** come every 10–60 min each from ~3.5 h to the first Awaken (~12.5 h), then one at ~19:20 and two or three
  at 29:47–33:31.
- **Why they thin out:** records track the most Cogs a single run reaches (hourly peak, log10):

  | Hour | 3 | 5 | 8 | 12 | every later Awakening |
  |---|---|---|---|---|---|
  | log10 Cogs peak | 66–68 | 100 | 126 | 160–161 | 163–179 |

  Overhaul resets the levels with the Workshop. The Fox keeps them through an Awaken, but the new Awakening's first
  Overhaul (3 s later) wiped them again (see Misses; fixed in the release round below: the Fox now keeps them on Overhaul too).

### Final constants (everything changed in `src/02-balance.js`)

| Constant | spec / before | now |
|---|---|---|
| `STAR_GAIN` / `STAR_COST_MUL` | 10 / 200 | 1.1 / 1e8 |
| `BELL_OCTAVE` | 25 | 75 |
| `GRIP_TEETH_POW` / `REACH_BP_POW` / `MILES_SPEED_POW` | 1.5 / 1 / 2 | 1 / 1 / 1.5 |
| `MASTERWORKS`: Drafting Table | 1e30, ×1e3 a level, Blueprints ×1.25 | 1e60, ×1e6, ×1.25 |
| `MASTERWORKS`: Master Lathe | 1e33, ×1e3 a level, body trains ×1.2 | 1e64, ×1e6, ×1.15 (desc updated) |
| `MASTERWORKS`: Mainspring of Stars | 1e36, ×100 a level, Ticks ×1.5 | 1e68, ×1e6, ×1.5 |
| `BP_DIV` | 30 | 30 (unchanged) |
| `PARTS` cost: Right Arm / Legs / Spine / Head | 350 / 3e3 / 2e4 / 2e6 | 600 / 2e5 / 1e8 / 6e10 |
| `MIND` costs m1–m12 | 10, 100, 1e3, 1e4, 1e5, 1e6, 1e7, 1e8, 1e10, 1e12, 1e15, 1e25 | 1e11, 1e18, 1e22, 1e25, 1e27, 1e29, 1e31, 1e33, 1e36, 1e39, 1e41, 1e48 |
| `VERTEBRAE` thresholds 240–500 | 240, 280, 320, 360, 400, 450, 500 | 480, 560, 640, 720, 800, 900, 1000 (doubled, order kept) |
| Vertebra "Ticks ×1e8" | ×1e8 at 450 | ×1e3 at 900 (desc updated) |
| Dream of One Hand reward | game speed ×2 | ×1.5 (reward text updated) |
| Dream of Waking `goalE` | 200 | 150 |
| `CREATURES` cost: Beetle / Owl / Fox | 2 / 40 / 64 | 4 / 60 / 25 (Moth 1, Hare 128 and Whale 400 unchanged; the Fox is 30 since v0.4.4) |

Why each lever moved (seed 1 unless noted):

**Single effects, one at a time.** With star ranks and the new effects off (auto-Temper off), Head came at 12:05 and Lucid
at 38:05. Turning each effect on alone at spec strength gave:

| Effect on alone (spec strength) | Lucid |
|---|---|
| none (the control) | 38:05 |
| Masterworks (spec costs) | 8:34 |
| Reach | 17:14 |
| Grip | 20:23 |
| Miles² | 27:38 |
| Bell octave 50 | 30:41 |
| star ranks (10 / 200) | 6:47 |

**The cut exponents, re-tested on the final numbers:**

| Spec value restored | First Awaken | Lucid |
|---|---|---|
| `GRIP_TEETH_POW` 1.5 | 9:37 | 25:23 |
| `MILES_SPEED_POW` 2 | 9:28 | 25:12 |
| both | 7:55 | 19:27 |

**`BELL_OCTAVE`.** At 25 the first Overhaul came 3–4 min early. At 75 it moves 6–18 s, against 12 s at 100.

**`BP_DIV`.** Values of 38–46 slowed sloppy's arms. Against the same run at 30, the Left Arm was +7% and the Right Arm +25%
at 38; at 46 they were +40% and +129%. Part costs carry the slowdown instead.

**Gating the first Awaken.**
- The late Vertebrae (240–500 Overhauls) arrive in the hour after the Head and push a run to the cap whatever the Mind.
- With their thresholds doubled and Ticks ×1e3 at 900, the Mind gates the first Awaken.
- Stretching the old Mind ladder ×1.5, then ×1.2 again in log space, spaces the nodes. The first Awaken comes 2:45–3:26
  after the Head (seeds 1–6).
- A ×1.35 stretch on top stalled the second Awakening: it could not re-earn the Mind before the Owl.

**Head cost.** 1e11–3e11 left a 6 h hole between the Spine and the Head, and stalled the second Awakening.

**After the first Awaken.** The new keeps and powers took Lucid to 22 h. These numbers restore it:
- the One Hand reward ×1.5;
- dearer late Mind nodes;
- a dearer Beetle.

Raising Dream goals by 15% made Silence and Waking 5–26 h grinds, so the goals were left alone except Waking. The Fox moved
to 25 Sparks, bought at the 5th Awaken; at 150 it came only at the 8th. Its keep still barely lasts (see Misses).

**Dream of Waking.** It was impassable at 200: it plateaus at ~1e153–1e160, because the Head costs 6e10 and the Mind is
inactive until the Head is rebuilt. At 150 it takes 0:37–0:38.

### Targets missed or only partly met

- **The first Overhaul is not to the second unchanged.** `BELL_OCTAVE` 75 moves it by 6–18 s: 47:11 against 47:29 on
  seed 1. No octave below ~130 leaves it untouched, because Bell Cams pass level 100 before it.
- **Edges of the windows.**
  - Spine is at 5:55–6:05 (two seeds 5 min under 6 h).
  - The Left Arm on seed 6 is at 1:29:01 (1 min under 1:30).
  - The first Awaken is at 12:05–12:47, at the low end of 12–16 h.
- **Records-only lulls.**
  - 1:55–2:04 in the second Awakening (~15 h), while the Head's 6e10 Blueprints are re-earned.
  - 1:24–1:47 in the Dream of Rust.
  - Counting every star rank and Masterwork level, nothing is longer than 26 min.
- **Star-rank cadence.**
  - Ranks come in bursts after every reset (0–1 s apart per gear). Auto-Temper averages up to 16 a second over its busiest
    hour.
  - Recovery takes a median 0 s, not minutes; a new highest rank comes every 10–60 min.
  - The limit is the blind takers (sloppy, auto-Temper): above 1e8 they stall young runs.
- **Masterwork records cluster** between 3.5 h and the first Awaken, with one to four more by Lucid.
- **Sloppy:**
  - The Right Arm, Legs and Spine are 34–37% slower than before. The milestones the brief lists are within 15%: first
    Rewind and first Overhaul unchanged, Head +7%, first Awaken +0.7%.
  - It still clears no Dream in 60 h.
  - It logs 11 `STALL` hours, against 6 before: 5 flat in the Dream of One Hand before the bot's 6 h timeout, as before,
    and the rest scattered through its slow second Awakening. It never stops.
- **Warp x10** is now sustained at 10:12–10:27 in the first Awakening, not in the second; x3–x8 come 0.5–2 h earlier. The
  Lungs grow faster with star ranks and the Master Lathe.
  - The warp constants belong to another lane and were not retuned.
  - The `STEAM_*` comment in `02-balance.js` ("x10 in the second Awakening") is out of date.
- **The Fox's keep (spec item 7) barely works.** With the Fox bought (5th Awaken), the Workshop and Masterworks do survive
  the Awaken (19 / 18 / 17 at the 6th). The new Awakening's first Overhaul, 3 s later, wipes them. Overhaul keeps the Workshop
  only through Vertebra 60, and Awaken resets the Overhaul count unless the Owl is owned.
  - So the Fox matters only together with the Owl (7th Awaken here, 6th in the old prices).
  - Numbers cannot fix this. It belongs to the logic lane: for example, `keepWorkshopAw` could also keep the Workshop
    through Overhauls.
  - (The Owl did not rescue it either: Vertebrae need `built >= 6`, and Awaken sets `built = 0`.) **Fixed in the release
    round below**, which moves Lucid.

### Bot changes (`tools/bot.js`)

- **Greedy star ranks.**
  - Before Reach, `starWorth` takes a rank only when the climb back to the gear's old level, at the post-rank Ticks/s, fits
    in `STAR_HORIZON` (0.5) of this Overhaul so far, or `STAR_MIN_SECS` (30 s), whichever is longer. There is no idle
    fallback for ranks.
  - Taking every rank before Reach (`STAR_BLIND=1`) was slower: Lungs 1:19–1:21, first Awaken 9:26–10:21.
  - After Reach, auto-Temper stays on. `GREEDY_NO_AUTO_TEMPER=1` switches it off and keeps Tempering by hand.
- **Sloppy** takes every rank it can and leaves auto-Temper on.
- **Masterworks** are bought cheapest-first with the rest of the Workshop (`WS_ALL`) by both policies.
- **Body trains** are still bought cheapest-first across every train, so Left Arm, Right Arm and Legs gears are bought with
  the rest.
- **Instruments** (`--line`):
  - `LULL` (all milestones, and records only);
  - `GAPS` (any main-gear / Workshop purchase, and records only);
  - `STARS`, `STARREC`, `MASTER`, `MWREC`, `COGPEAK`;
  - `SNAP` / `PROBE` (the no-dead-ends probes; `SNAP_AFTER`, default 600 s);
  - sample lines also show Cogs, Grip, Reach, Thought, stars, Masterworks and Mainspring.
- **Env switches:** `NO_STAR=1` (control without ranks; it also switches auto-Temper off).

### Test expectations updated (numbers only)

- **core:**
  - the reward check reads the One Hand and Hare game speeds from BAL;
  - "rank 400" compares against `400·log10(STAR_GAIN)` (it assumed `STAR_GAIN` 10);
  - the exponent check states 1 / 1 / 1.5.
- **layers:**
  - the Masterwork section reads costs, growth and the Lathe factor from BAL, with a 1e100 Cog pot;
  - the "costs and growth" check states the tuned values.
- **body:**
  - the Head's "exactly the cost was paid" tolerance scales with the cost (6e10 + 7 loses precision);
  - the Mind tests and the body integration run get more Thought and Blueprints for the dearer nodes and parts.

## 2026-12-04 release round: the Fox's keep lasts

**Change:** an Overhaul now also keeps the Workshop, Masterworks and fitted auto-buyers when the Fox is owned
(`keepWorkshopAw`). Before, the new Awakening's first Overhaul wiped what the Fox had just kept, with or without the Owl,
because Vertebrae switch off at `built = 0`. With the Fox, the Workshop now also follows the player into and out of Dreams.
The other fixes in this round (preview arithmetic, a Temper lock outside a challenge's `gearLimit`, UI text and layout)
do not touch the bot's choices; an ablation run with only the Fox change reverted gives back seed 1's old Lucid exactly.

Same commands as above (`greedy --until lucid --max-hours 70 --line --quiet`):

| Milestone | seed 1 before → after | seed 2 before → after |
|---|---|---|
| Pawl … First Awaken | identical (12:33:44) | identical (12:47:16) |
| Lucid | 33:33:40 → 31:15:56 (−6.8%) | 34:10:24 → 31:39:36 (−7.4%) |
| Journeys / Dreams / creatures | 6 / 8 / 5 | 6 / 8 / 5 |

Lucid stays inside its 30–45 h window, but it moved more than 5%. Not retuned. The Fox's price (25 Sparks, bought at the
5th Awaken) is the obvious lever if the old time is wanted back. (v0.4.4 raised it to 30, for a different reason: see "v0.4.4".)


## v0.3: automation that holds, the Governor, Dream tiers and chaining (2026-12-06)

The logic lane shipped five changes that move pacing:
- **A.** A main gear's unlock now sticks for the run.
- **B.** Auto-Overhaul has a new default, `'goal'`, and holds at the cap.
- **D.** The Governor arrives at `REACH_AT[2]` (1e3 Reach) and holds warp at the sustained notch. Auto-Overhaul moved to 1e4.
- **E.** The Dream menu is in tier order, with `needDone` locks.
- The Next line points at Dreams after a clear.

This section measures those changes, teaches the bot the new rules, and retunes numbers only.

**Commands.** Each run below uses `node tools/bot.js --line --quiet` plus:
- greedy: `--policy greedy --until lucid --max-hours 70 --seed N`. `CHAIN=1|2|3` chains Dreams.
- auto: `--policy auto`. sloppy: `--policy sloppy`. Both with `NO_STALL_STOP=1 --max-hours 80 --seed 12345`.
- spec acceptance runs: `GREEDY_AUTO=1 NO_HOLD=1 NO_STALL_STOP=1 --until awaken`, and `WARP_MODE=fixed2 --until awaken`.

The scratch runner is `~/idol-pacing-scratch/fixes/run.sh`. Outputs are in `fixes/runs/`: `r0-*` is the logic at the old numbers, `x-*` the
retune probes, `f1-*` the final numbers.

### Bot changes (`tools/bot.js`)

- **New policy `auto`.** This is the player the fixes are for. It has sloppy's hands: it acts every 5 s, buys the cheapest thing,
  uses x10 / Max on slivers, never Overwinds, ignores Golden Cogs, and saves for the next part with a quarter of each Overhaul's
  Blueprints going to trains.
  - Every automation is switched on the moment the game grants it, at the **shipped default** settings. That chore is then never
    done by hand again:
    - Temper, by auto-Temper.
    - Main gears and Movements, by each installed auto-buyer. It buys the auto-buyers with Cogs, cheapest-first with the Workshop.
    - Rewind, by auto-Rewind (gain ×2).
    - Overhaul, by auto-Overhaul (`'goal'`).
    - Trains, by the Moth. Parts, by the Beetle. Warp, by the Governor.
  - Where a rule takes automation away (Barehanded, the Dream of One Hand), it plays those chores by hand again.
  - It never switches auto-Overhaul off to push a run to the cap.
  - Warp is set to ×2 once and switched back on at ×2 if it is ever off (`WARP_MODE=fixed2`), until the Governor takes it.
  - Journeys: the first open one, right after an Overhaul.
  - Dreams: whenever `L.nextGoal` says `'dreams'`, it starts the first open Dream in menu order. So it chains after every clear
    while a Dream is open.
  - It keeps one pot per resource: each round buys the cheapest affordable thing in every pot.
    - Sloppy's single global pick let the Cogs pot starve the Ticks pot.
    - After an Awaken, a first draft of `auto` sat on an unbought Second Wheel for 40 h while every pick went to the Workshop.
    - Sloppy keeps its old pick, so its numbers stay comparable.
- **Greedy** keeps its own reset, Temper and warp judgement. It leaves the Governor on (the default); its own control never sets warp
  below the sustained notch, so the two never disagree.
  - Dreams follow the menu order (`B.DREAMS`) instead of the old `d3,d2,d5,d7,…`.
  - Default is still one Dream per Awakening. `CHAIN=N` starts up to N more Dreams right after a clear in the same Awakening.
- **GREEDY_AUTO and sloppy** switch auto-Overhaul on with no patch, so it runs at the shipped `'goal'` rule. Before, the bot sent gain ×2
  and time 300 s. `GR_OH` / `SL_AUTO_OH` (`mode:value`) override it.
- **Ported from the review prototypes:**
  - `NO_HOLD=1` (from `propose-auto-reset-rule-cliff/bot_prop.js`): never switch auto-Overhaul off near the cap.
  - `WARP_MODE=fixed2|x10|atbuild` (from `verify-payoffs-not-felt/botx.js`).
  - `CHAIN` (from `verify-awaken-reward-schedule/bot_abl.js`).
- **Instruments:**
  - `AUTOOH`: auto-Overhaul cadence after the first Right Arm. Each gap is given raw, and in "eligible" seconds, which count only
    10 s polls where the rule could fire. A poll counts when the rule's state is wait / due / locked / early. It does not count in a
    Journey, while holding at the cap, or under `noAuto`. A second clock restarts on any Overhaul, hand or automatic. The longest
    gap's rule states are listed beside it.
  - `DREAMS`: Dreams started per Awakening.
  - `GOALLOG=file`: the goal strip and the pace line every 30 s, read from the real `L.nextGoal` / `L.bpPace`. Read it with
    `fixes/goal-check.js`.
- `--save-at` without `--save-file` now writes to the current directory instead of `/tmp`.

### What the logic changes did at the v0.2 numbers (greedy, seeds 1 / 2 / 3)

| Milestone | v0.2 (2026-12-04) | v0.3 logic, v0.2 numbers |
|---|---|---|
| First Rewind | 8:26 / 7:58 / 8:27 | 8:17 / 7:50 / 8:23 |
| First Overhaul | 47:11 / 49:01 / 47:35 | 48:15 / 49:41 / 47:25 |
| Right Arm | 2:23:46 / 2:22:35 / 2:24:18 | 2:19:12 / 2:29:26 / 2:27:09 |
| Legs | 4:09:06 / 4:02:00 / 4:06:37 | 3:55:18 / 4:00:25 / 4:00:13 |
| Spine | 6:00:28 / 5:57:28 / 6:02:50 | 5:48:51 / 5:51:46 / 5:56:16 |
| Head | 9:09:14 / 9:23:32 / 9:14:22 | 9:01:07 / 9:03:48 / 8:58:24 |
| First Awaken | 12:33:44 / 12:47:16 / 12:21:36 | 12:16:35 / 11:54:24 / 12:05:14 |
| Lucid, old bot order, one Dream per Awakening | 31:15:56 / 31:39:36 / – | 30:36:42 / 30:26:07 / 30:28:31 |
| Lucid, menu order, one Dream per Awakening | – | 28:15:27 / 28:10:54 / 28:26:50 |
| Lucid, `CHAIN=1` / `CHAIN=3` | – | 25:11 / 25:04 / 24:54 and 25:35 / 25:07 / 26:45 |
| Lucid, chaining every open Dream | – | never: stalls in Rust with the Moth only, all three seeds |

- **Sticky unlock (A).** Owned gears stay buyable after a Temper drops the gear before them. Play moves from the first minutes on: the
  first Overhaul moved −10 s to +64 s. No number before it changed, so this is attributed to A; it was not isolated.
- **Menu order (E).** Stillness before Small takes 2.3 h off Lucid.
- **Chaining.** Chaining takes another 3 h off.
- **Spine and first Awaken.** The Spine fell under 6 h on all three seeds. The first Awaken fell under 12 h on seed 2.

### Retune (everything changed in `src/02-balance.js`)

| Constant | v0.2 / logic lane | now |
|---|---|---|
| `PARTS` Spine cost | 1e8 | 1.5e8 |
| `MIND` m10 Clarity cost | 1e39 | 2e40 |
| Dream of One Hand (d3) `goalE` | 170 | 205 |
| Dream of Silence (d2) `goalE` | 75 | 77 |
| Dream of Stillness (d7) `goalE` | 100 | 104 |
| Dream of Lead (d6) `goalE` | 215 | 230 |
| Dream of Rust (d1) `goalE` | 210 | 215 |

Small, Fog and Waking are unchanged. Creature prices are unchanged, as the spec requires.

**Why these, from the probes (seed 1, `x-e*` files):**
- **Spine 1.5e8** puts the Spine at 6:08–6:14. 2e8 gave 6:25–6:36 and pushed the Head to 9:34.
- **Clarity 2e40.** Clarity gates the first Awaken on seed 2. 4e39 already moved it to 12:49. 2e40 adds about 40 min to non-chained
  Lucid on seed 1. 1e41 stalled the second Awakening of a `CHAIN=1` run: it could not re-earn the Mind.
- **Dream goals do not add up.**
  - A cleared Dream's run carries on into the climb, so a longer Dream mostly replaces climbing.
  - A goal only costs time where the rule cripples the climb, and there the cost turns into a plateau:

    | Change | Effect |
    |---|---|
    | Silence 78 | 3:08 |
    | Silence 80 | 4:50–5:06 |
    | Stillness 106 | 2:32, or 5:57 with the Moth only |
    | Stillness 110 | a 15 h grind |
    | Rust 220 | 5 h for a Moth + Beetle chainer on one seed, never on a near-identical one |
- **Lead and Rust** are the levers that hurt a chainer more than a player who Awakens between Dreams:
  - Lead takes 1 min without chaining and 25–33 min chained.
  - Rust takes 41–53 min without chaining and 3:15–3:50 chained.
- **One Hand 205 against 180,** final numbers, seeds 1–3:
  - `CHAIN=2` is 28:32 / 28:25 / 27:39, against 26:20 / 27:48 / 27:38.
  - One per Awakening is 30:42 / 31:23 / 31:50, against 31:12 / 31:38 / 32:05.
  - One Hand itself takes 2:01–2:23 instead of 1:29–1:36.

### Milestones (final numbers)

| Milestone | greedy 1 | greedy 2 | greedy 3 | auto (12345) | sloppy (12345) | target (greedy) |
|---|---|---|---|---|---|---|
| Pawl / first Rewind | 0:21 / 8:17 | 0:21 / 7:50 | 0:21 / 8:23 | 0:40 / 13:45 | 0:40 / 13:45 | unchanged |
| First Overhaul | 48:15 | 49:41 | 47:25 | 2:07:26 | 2:12:21 | unchanged (see above) |
| Lungs | 1:16:21 | 1:19:18 | 1:17:08 | 2:41:31 | 2:51:21 | 1:10–1:20 |
| Left Arm | 1:34:05 | 1:38:50 | 1:34:35 | 3:35:51 | 4:18:56 | 1:30–1:45 |
| Right Arm | 2:19:12 | 2:29:26 | 2:27:09 | 5:26:56 | 8:30:31 | 2.3–3 h |
| Legs | 3:55:18 | 4:00:25 | 4:00:13 | 9:40:26 | 13:23:31 | 4–4.5 h |
| Spine | 6:07:50 | 6:08:23 | 6:13:42 | 15:41:31 | 20:13:21 | 6–7 h |
| Head | 9:07:54 | 9:04:37 | 9:10:44 | 22:14:21 | 25:45:31 | 8.5–10 h |
| First Awaken | 12:16:12 | 12:48:57 | 12:42:28 | 34:28:51 | 31:58:36 | 12–16 h |
| Lucid (one Dream per Awakening) | 30:41:46 | 31:22:41 | 31:50:18 | never (80 h) | never (80 h) | 30–45 h |
| Journeys / Dreams / creatures | 6 / 8 / 5 | 6 / 8 / 5 | 6 / 8 / 5 | 6 / 0 / 1 | 6 / 0 / 1 | all |

`DREAM_TIMEOUT_MIN=1000000` gives identical greedy runs (no Dream reaches the 6 h timeout). Sloppy against 2026-12-04:
- Right Arm 9:55 → 8:30, Legs 15:09 → 13:24, Spine 22:52 → 20:13.
- Head 30:17 → 25:46. First Awaken 35:49 → 31:59.

**Sustained warp, greedy seed 1:**

| | ×2 | ×3 | ×4 | ×5 | ×6 | ×7 | ×8 | ×9 | ×10 |
|---|---|---|---|---|---|---|---|---|---|
| greedy | 1:20 | 2:03 | 2:39 | 3:12 | 4:04 | 5:03 | 6:12 | 8:04 | 10:06 |
| auto | 2:45 | 4:37 | 6:28 | 8:36 | 11:16 | 12:30 | 15:49 | 20:23 | 27:08 |

The auto player is held by the Governor from 1e3 Reach on.

### Lucid by Dream policy (greedy, final numbers)

| Policy | seed 1 | seed 2 | seed 3 |
|---|---|---|---|
| One Dream per Awakening, menu order | 30:41:46 | 31:22:41 | 31:50:18 |
| One per Awakening, old order `d3,d2,d5,d7,d4,d6,d1,d8` | 32:29:32 | – | – |
| `CHAIN=1` (2 Dreams per Awakening) | 29:51:11 | 29:40:39 | 29:39:32 |
| `CHAIN=2` (3 per Awakening) | 28:32:02 | 28:24:37 | 27:39:07 |
| `CHAIN=3` (4 per Awakening, the review's chain-3) | 32:42:27 | 32:37:31 | 31:54:11 |

The fastest attentive route, `CHAIN=2`, is 1.5–2.3 h under the 30 h window. At v0.2 numbers it was about 5 h under. Closing the rest
with Dream goals means multi-hour plateaus: probe e7 (Stillness 106) gave `CHAIN=2` 31:18, with Stillness taking 5:57 with the Moth
only, and one Dream per Awakening 33:25. Chaining stays worth doing: 2:10–4:11 faster than one per Awakening, and nothing hides it.

### Spec acceptance checks (this lane's runs)

**B. Auto-Overhaul.** Rule settings use the shipped `'goal'` default.

| Check | Result | Verdict |
|---|---|---|
| `GREEDY_AUTO=1 NO_HOLD=1 NO_STALL_STOP=1`: Head ≤11 h | 8:50:37 / 9:13:42 / 9:16:31 / 9:16:17 (seeds 1 / 2 / 3 / 12345) | pass |
| Same runs: first Awaken ≤15 h | 13:19:33 / 13:36:38 / 13:16:19 / 13:29:33 | pass |
| Sloppy: Head ≤31 h | 25:45:31 (`NO_HOLD=1`: same) | pass |
| Sloppy: first Awaken ≤36 h | 31:58:36 (`NO_HOLD=1`: 32:18:06) | pass |
| Longest gap between auto-Overhauls after the Right Arm, under 15 min: GREEDY_AUTO | 2:30–3:00 eligible; longest raw 12:18–12:55, across a Journey | pass |
| Same check: sloppy (it also Overhauls by hand, so the clock restarts on any Overhaul) | 0:37:20 eligible (raw 0:48:20, ending 21:56). Counting auto-Overhauls only, 1:33:30 | fail |
| Same check: auto | 0:30:10 eligible (raw 1:07:32, of which 37 min in a Journey) | fail |
| Greedy stays inside the PACING windows | see the milestone table and misses | pass, with misses |

- **v0.2 for comparison.**
  - GREEDY_AUTO at the old gain ×2 default had the Head at 10:00 / 9:59 / 10:46 and no first Awaken in 50 h on seeds 1 and 2
    (35:01 on 12345).
  - Sloppy then had the Head at 30:17 and the first Awaken at 35:49.
- **The two sloppy / auto fails are long runs, not stalls.** Inside the longest gaps the rule reads `wait` throughout: the run is over
  1e40 Ticks, and its Blueprints/min is still above 80% of its best. A casual buyer's run peaks later.

**D. Warp (`WARP_MODE=fixed2` with the real Governor), seeds 1–3, against greedy:**

| Check | Result | Verdict |
|---|---|---|
| Head within 5% | 9:24:06 / 9:31:55 / 9:15:36, against 9:07:54 / 9:04:37 / 9:10:44: +3.0% / +5.0% / +0.9% | pass on seeds 1 and 3; seed 2 is +5.01%, 2 s over |
| First Awaken within 5% | 12:28:34 / 12:33:09 / 12:17:08, against 12:16:12 / 12:48:57 / 12:42:28: +1.7% / −2.1% / −3.3% | pass |

In v0.2 the same player had the Head at 15:10 / 14:59 and the first Awaken at 27:21 (seed 1).

**E. Dreams:**

| Check | Result | Verdict |
|---|---|---|
| Menu order, `NO_STALL_STOP=1 DREAM_TIMEOUT_MIN=1000000`: Lucid ≤33 h on seeds 1–3 | 30:41:46 / 31:22:41 / 31:50:18 | pass |
| Old default order: seed 1 within 5% of 31:05 | 32:29:32 (+4.5%) | pass |
| Chain-3 Lucid reported to the owner, untuned (proxy 26:49) | 25:35 / 25:07 / 26:45 at the old numbers; 32:42 / 32:38 / 31:54 after the retune (the retune hits chain-3 hardest) | reported |
| All 255 subsets leave a Dream startable | test-endgame, logic lane | not run by this lane |

**C. Goal strip.** These checks read the real `L.nextGoal` / `L.bpPace` (`GOALLOG`, sampled every 30 s). The review's
`legible.js` / `bar3.js` are not used: they read a prototype CSV.

| Check | Result | Verdict |
|---|---|---|
| Greedy part bar, Right Arm to Head gaps: rises ≥2 points in ≥6/10 tenths, drops in ≤2 | Legs gap 5 up / 3 down, 6/2, 8/1. Spine gap 5/0, 6/0, 6/0. Head gap 7/1, 8/2, 9/1 (seeds 1 / 2 / 3) | 7 of 9 gaps pass; seed 1's Legs and Spine gaps fail |
| Same bar: why seed 1 fails | Held Blueprints sit under price/1000 for the first 3–5 tenths, because greedy spends them on trains | – |
| Sloppy part bar: rises in ≥7/10 tenths, never drops | Legs 10 / 0, Spine 8 / 0, Head 9 / 0 | pass |
| The record falls in ≥8/10 tenths of the Legs and Spine gaps (greedy) | 8 / 10, 9 / 10, 9 / 10 (Legs); 10 / 10 each (Spine) | pass |
| The countdown never rises | 0 rises in the part record and the Awaken "orders to go" | pass |
| Pace line within ×2 in ≥50% of Legs / Spine / Head samples: greedy | 53–72% | pass |
| Same check: sloppy | 23% / 43% / 64% | fail on Legs and Spine (it over-estimates ×2.7–3.2) |
| Same check: auto | 43% / 29% / 66% | fail on Legs and Spine |
| Strip present from the Pawl on | 100% of samples outside Journeys, every run | pass |
| Screenshots at 390×844 | UI lane | not run by this lane |

**Not run by this lane:**
- the unit tests for every Overhaul trigger, guard and migration case, the Governor (test-body) and the sticky unlock;
- the Playwright amber line, ghost, toasts and chip states.

These belong to the logic and UI lanes. The six suites pass here.

### The automated player (`auto`): what the fixes do and do not reach

- **Right Arm to Head.** Holding automation pays off from the Right Arm on: the Right Arm comes at 5:27, against 8:30 for sloppy,
  and the Head at 22:14, against 25:46. Auto-Overhaul fires 1,962 times in 80 h and never stops firing.
- **Head to first Awaken: 12:14.** Sloppy takes 6:13 and greedy 3:08–3:44.
  - The Mind gates it. Sloppy, which also Overhauls by hand at 0.5× held, takes about four times as many Overhauls an hour.
  - Ablation: the same player with `--set AUTO_OH_DOUBLE=0.5` takes 7:32 (Head 21:33, first Awaken 29:05). The doubling threshold
    accounts for about 4:40 of the 12:14; casual buying accounts for the rest. The same rule with greedy buying (GREEDY_AUTO) takes
    4:00–4:29.
  - The rule's constants are spec-fixed and were not touched.
- **Dreams: none, so Lucid is never reached.**
  - The menu opens with One Hand, which turns all automation off, and casual hands cannot clear it. With no timeout, it was still
    uncleared 47 h after starting it, and sloppy's still uncleared after 58 h.
  - Silence, taken first, cleared in 8:37.
  - With the bot's 6 h timeouts, the auto player abandons One Hand and Silence. It Awakens again at 68:18 for 1 Spark.
  - **One Hand at 170 was already out of reach for these players.** With One Hand at 170, Silence at 75 and no timeout, neither auto nor
    sloppy cleared One Hand in the 36–38 h left of a 70 h run. The Next line now points them at it first.

### Misses and caveats

- **Chaining.** The best attentive chain (`CHAIN=2`) reaches Lucid at 27:39–28:32, under the 30–45 h window. See above for why Dream
  goals cannot close it without plateaus. The owner's options:
  - accept it;
  - allow the levers the spec forbids (creature prices);
  - change the design, for example an Awaken-count condition on tier III, which P9's risks suggest.
- **Long chained Dreams.** Stillness with the Moth only (chaining 3 or 4 Dreams per Awakening) takes 4:33–5:23. Rust when chained takes
  3:15–3:50. Each sits on a slow bar for hours, near P9's "no Dream at 90%+ for over 3 h" line.
- **Legs on seed 1** is at 3:55:18, 5 min under 4 h. The bug fix caused it, and the Spine retune does not reach it. A Legs cost of 2.5e5
  gives Legs at 4:06–4:15, but the first Awaken at 12:00:45 on seed 2, and every Lucid run would need redoing. Not taken.
- **First Overhaul** moved −10 s to +64 s against v0.2. No number changed before it, so this is attributed to the sticky unlock;
  it was not isolated.
- **Warp acceptance:** Head on seed 2 is +5.01%.
- **Casual players and Dreams:** see the section above.
- **The goal strip for a train-buying greedy player** stays empty for the first third of the Legs and Spine gaps.
- **One seed** for auto and sloppy; three for greedy. Every number is from a bot.

### Test expectations updated (numbers only)

- **test-endgame:** the Dream tiers section now states the tuned goals (`205,77,104,90,67,230,215,150`).

### Release fix round (2026-12-06): what moved

The fix round changed one rule that can touch pacing: a Tempered gear keeps its successor open only if it was Tempered **in this run**
(`gear.tr`), so a Temper kept by the keepTemper Vertebra no longer opens the next gear at level 1. It also changed what the goal strip
points at after a Dream clear (the auto player follows it). Rerun at the same flags (`fixes/run.sh r1 g a chain2 s`, src `c5eab53c`):

| Run | Before (f1) | After (r1) |
|---|---|---|
| Greedy, every milestone to the first Awaken, seeds 1 / 2 / 3 | as above | identical to the second |
| Greedy Lucid, seeds 1 / 2 / 3 | 30:41:46 / 31:22:41 / 31:50:18 | 30:45:50 / 31:22:41 / 31:41:15 |
| `CHAIN=2` Lucid, seeds 1 / 2 / 3 | 28:32:02 / 28:24:37 / 27:39:07 | 28:31:57 / 28:21:58 / 27:41:10 |
| Auto, seed 12345 | Head 22:14:21, Awaken 34:28:51, no Lucid | identical |
| Sloppy, seed 12345 | Head 25:45:31, Awaken 31:58:36, no Lucid | identical |

Largest move: greedy seed 3 Lucid −9 min (−0.5%). (`c5eab53c` hashes the engine before the VERSION bump; no engine file changed after.)

Goal strip (C), `goal-check.js` on the r1 logs against f1: the part bar and the record figures are identical, the strip is present in
every sample after the Pawl, and the Awaken countdown never rises. The pace line no longer gives an ETA past a day (`PACE_ETA_MAX`), and
the check counts only samples with an ETA, so the within-×2 share rises where the far ETAs were: sloppy Legs 23% → 29% (453 of 586
samples keep an ETA), Spine 43% → 61% (313 of 443); auto Legs 43% → 50%, Spine 29% → 52%; greedy Legs/Spine/Head 53–81%. After a
Dream clear the strip now goes back to the climb once a part is built, so the logs show `awaken` goals where they showed `dreams`.

## v0.4.4: the late Dreams get a rhythm (2026-12-13)

**The problem.** A beta tester: "Once I had a couple of dreams and animals unlocked, basically all of the rest fell in one day,
without even a ton of attention." The bot agreed. Greedy seed 1 at v0.4.3 numbers: Stillness took 2:13, then the Small 12 min,
Fog 7 min, Lead 26 s, Rust 17 min and Waking 1 min. Five Awakenings and five Dreams in 1 h 40 m, with Awakenings 4.6–7.8 min apart.
Each clear doubles later Sparks, creatures arrived back to back, and the Lead and Rust rewards fed the next Dream.

**Direction:** some late Dreams faster, some slower, never a slog. Only late-Dream numbers and creature prices moved; nothing before
Awaken #2 changed.

### Changes (everything in `src/02-balance.js`)

| Constant | v0.4.3 | now | Why |
|---|---|---|---|
| `CREATURES` Fox cost | 25 | 30 | The greedy player buys the Fox at Awaken #6 instead of #5, which takes Lead from 30 s (a skipped screen) to about 11 min with its goal unchanged. A chainer still gets it at Awaken #3. |
| Dream of Stillness (d7) `goalE` | 104 | 100.5 | Was 2:08–2:33, over the 2 h ceiling. Now 54–72 min, the first climb. Reverses the v0.3 raise. |
| Dream of the Small (d5) `goalE` | 90 | 110 | Was 11–13 min. Now 75–80 min, the second climb. The Small plateaus near 115. |
| Dream of Fog (d4) `goalE` | 67 | 77 | Was 6–8 min. Now a 9–15 min burst. Fog hits a wall at 80–84. |
| Dream of Lead (d6) `goalE` | 230 | 230 (unchanged) | 10.8–12.1 min from the Fox move alone. |
| Dream of Rust (d1) `goalE` | 215 | 217 | A medium Dream, 22–31 min; about 6 min more margin on the 4 h floor. |
| Dream of Waking (d8) `goalE` | 150 | 166 | Was 0.7–1.0 min. Now a burst into Lucid, 6.7–14.1 min in full runs. |

No reward, reward text, menu order, `needDone`, `DREAM_SPARK_MULT`, Spine or early-tier change. The late game now runs: Stillness
climb, Small climb, then Fog, Lead, Rust and Waking as quick payoffs into Lucid.

Stillness's goal is 1e100.5 because 100 thinned both margins (Awaken #3 → Lucid 4:10–4:19 on seeds 1–3, and upstream drift took Waking
to 2.7 min on seed 1). The Menagerie card writes a fractional goal as the number it is (3.16e100 Ticks), not as "1e100.5".

### Greedy, full runs (`NO_STALL_STOP=1`, minutes)

Seeds 4–6 are out of sample: the numbers were chosen on seeds 1–3.

| seed | Stillness | Small | Fog | Lead | Rust | Waking | min late Awaken gap | Aw#3 → Lucid | Lucid |
|---|---|---|---|---|---|---|---|---|---|
| 1 | 61.2 | 75.9 | 10.1 | 11.7 | 23.8 | 7.8 | 21.6 | 4:19:59 | 31:43:24 |
| 2 | 54.0 | 80.2 | 9.8 | 11.4 | 30.9 | 6.7 | 19.5 | 4:22:08 | 31:27:23 |
| 3 | 57.2 | 78.3 | 12.0 | 10.9 | 22.1 | 12.8 | 20.5 | 4:24:54 | 31:22:15 |
| 4 | 71.6 | 79.5 | 9.4 | 12.1 | 22.4 | 13.1 | 22.8 | 4:42:24 | 32:23:47 |
| 5 | 68.3 | 75.1 | 9.3 | 11.7 | 22.9 | 14.1 | 20.7 | 4:29:28 | 31:31:52 |
| 6 | 66.6 | 80.1 | 9.7 | 11.4 | 24.7 | 8.4 | 21.7 | 4:33:52 | 32:18:57 |
| v0.4.3, seed 1 | 133.1 | 12.4 | 6.7 | 0.4 | 16.8 | 1.0 | 6.6 | 3:53:18 | 31:16:43 |

No greedy run abandoned a Dream or raised a STALL inside a late Dream. The STALLs at 17:57 (seed 2) and 17:47 (seed 4) are before
Awaken #2, in the early tier, and were there before. Replays from the Awaken #2 checkpoints give the same shape (Waking 2.8–4.9 min).

Against the targets: Awaken #3 → Lucid 4:20–4:42 (target 4–8 h); Lucid 31.4–32.4 h (30–45 h); three bursts of 3–15 min (Fog, Lead,
Waking, shortest 6.7); two climbs of 40–100 min (Stillness, Small); nothing over 80.2 min; late Awakenings at least 19.5 min apart
(was 4.6–7.8). Logs are line-identical through Awaken #2 on seeds 1–3.

### Chained play (`CHAIN=2`, full runs, minutes)

| run | Stillness | Small | Fog | Lead | Rust | Waking | Lucid |
|---|---|---|---|---|---|---|---|
| seed 1 | 197.6 | 77.1 | 14.0 | 16.4 | 174.9 | 5.9 | 25:37 |
| seed 2 | 192.5 | 76.7 | 10.5 | 16.7 | 185.8 | 23.8 | 25:59 |
| v0.4.3, seed 1 / 2 | 314 / 307 | 11 / 11 | 7 / 7 | 14 / 16 | 150 / 178 | 12 / 2.8 | 26:00 / 26:17 |

**Known gap.** A chainer runs Stillness and Rust with almost no creatures, so both still take over 2 h (Stillness about 115 min
shorter than before, Rust 8–25 min longer). No STALL and no abandoned Dream. Chained Lucid, 25:37–25:59, was already under the 30 h
window before this change. Fixing it needs a lever other than goals (a `needDone` tier, or a Rust rule or reward); that is the main
follow-up.

### Sloppy and auto

Byte-identical to v0.4.3 at seed 12345, 80 h (apart from wall-clock ms). Neither reaches a late Dream or Lucid, before or after: the
pre-existing early-tier problem, not touched here.

### Tried and rejected

- **Fog before the Small** in the menu, retuned (seven variants on checkpoint replays). It alternates better, but after Fog's Cogs
  ×1e6 the Small sits on a step: flat at 63–73 min for goals 110–117, then 84–94 at 119 and 115–125 at 121. At 117, Awaken #3 → Lucid
  was 4:08–4:21, below this set's floor. Worth revisiting if a smaller Fog reward flattens the step.
- **Stillness 100** (see above). **Waking 171:** a 37–47 min climb for greedy, and in `CHAIN=2` seed 2 it crawled at log10 169.4,
  raised 4 STALLs and was abandoned after 6.75 h.
- Owl 38 (Fox 30 + Owl 38 is more than a chainer's 64 Sparks); Lead 261/263 and Rust 259 (knee settings: chained Lead over 2 h,
  Rust 5–6 h).

### Fragile knobs

- **Waking 166** sits on a steep slope: 165 gives about 3 min, 167 about 17, 169 about 38, and chained play hits a wall near 169.
  If anything upstream changes, re-measure Waking first.
- Fog has a wall at 80–84; the Small plateaus near 115.

### Commands

From the worktree, each with `NO_STALL_STOP=1`:
- greedy full run: `node tools/bot.js --policy greedy --until lucid --max-hours 70 --line --seed N` (about 95 s); `CHAIN=2` for chained.
- sloppy / auto: `--policy sloppy|auto --max-hours 80 --seed 12345`.
- late-game replay from an Awaken #2 checkpoint: add `--load aw2-sN.json --seed N` (checkpoints and the scratch runner live outside the
  repo, in `~/idol-scratch/late-dreams/`).
- the v0.4.3 numbers for comparison: `--set CREATURES.3.cost=25 --set DREAMS.2.goalE=104 --set DREAMS.3.goalE=90 --set DREAMS.4.goalE=67
  --set DREAMS.6.goalE=215 --set DREAMS.7.goalE=150`.

### Test expectations updated (numbers only)

- **test-endgame:** the Dream tiers section states the new goals (`205,77,100.5,110,77,230,217,166`) and the Fox's 30 Sparks.

## v0.4.7: the Moth keeps a float while a part is unbuilt (2026-12-27)

v0.4.5 made the bulk Moth buy cheapest-first and empty the purse on every pass. The even split it replaced had held back about one
level's price per fed gear, which worked as savings toward the next part. `buyCheapest` now keeps that float until the body is
complete. Time to Lucid, seeds 1 / 2 / 3, `NO_STALL_STOP=1 node tools/bot.js --policy greedy --until lucid --max-hours 70 --line --seed N`:

| | by hand | shipped auto rules (`GREEDY_AUTO=1 NO_HOLD=1`) |
|---|---|---|
| v0.4.4 | 31:43 / 31:27 / 31:22 | 37:12 / 34:14 / 34:33 |
| v0.4.5, v0.4.6 | 40:20 / 40:22 / 39:24 | 50:21 / 51:10 / 49:39 |
| v0.4.7 | 30:41 / 29:50 / 29:50 | 38:42 / 36:06 / 36:01 |

- **Misses:** two seeds land about 10 min under the 30 h floor, and the Dream of the Small takes 51-53 min against its designed 75-80.
- **Trade-off:** until the last part is built, the Moth holds up to about one level's price per fed gear, part of what v0.4.5 removed.
- **Tried:** `MOTH_RESERVE` on by default never reached Lucid within 70 h. A float of 3 levels gave 35:12 by hand, 8 levels 32:10 (seed 1).
- **Not measured:** `CHAIN=2`, sloppy, auto, seeds 4-6.

## v0.5: the Clocktower, Hours I to IV (2026-12-27)

`tools/bot.js` now plays past Lucid (`decideTower`; the options are in its header). Runs start from three Lucid checkpoints (seeds 1, 2, 3)
and all times are minutes from Lucid. The checkpoints come from greedy runs of v0.4.6 and are almost the same state (5 creatures, 32 Sparks,
11 of 12 Mind nodes), so the seeds test luck, not different players. Three facts the first measurements missed:

- **Step size.** With the bot's usual 1 s steps an Awakening takes 2 to 4 minutes; with the game's own 0.05 s steps a climb passes the limit
  in seconds. After Lucid the bot therefore uses the live steps (`I.sim.advance`). The "80 s Awaken" in CLOCKTOWER.md section 2 is that artifact.
- **The last Mind node, Self (1e48 Thought).** It needs about 4 minutes in one Awakening and is worth about 50 orders a climb from then on,
  so x2.6 Strokes a swing. A player who swings every minute never reaches it. The attentive bot holds one Awakening for it; `--no-mind` does
  not. The Clocktower tab now says so in words when Self is the only node left.
- **Both** move the pace by about a third, more than any seed or length.

### First numbers (`BAL.TOWER.HOURS[].at`)

3.5e4 / 6.5e4 / 1.4e6 / 8e7 became **1e5 / 3.5e5 / 7e6 / 4e8**. Wheels, gains, arc and depth are the core lane's.
The last three were raised again for the boost of each struck Hour; see "Every struck Hour raises Ticks to a power" below. The tables up to
there were measured without that boost and on these first marks.

| Attentive, `--comp` default | seed | Hour I | II | III | IV | longest wait for a purchase, first hour / all |
|---|---|---|---|---|---|---|
| target (section 8) | | 20-30 | ~60 | ~120 | 210-240 | 10 / - |
| Short | 1 / 2 / 3 | 21.5 / 21.7 / 20.3 | 54.6 / 54.8 / 53.3 | 110.6 / 110.8 / 109.4 | 207.7 / 206.9 / 207.5 | 4.1 / 10.0 |
| Medium | 1 / 2 / 3 | 21.5 / 21.7 / 20.3 | 56.1 / 56.2 / 54.8 | 114.6 / 114.8 / 113.3 | 216.7 / 216.8 / 215.4 | 4.5 / 12.0 |
| Long | 1 / 2 / 3 | 21.5 / 21.7 / 20.3 | 56.6 / 56.7 / 55.3 | 119.1 / 116.8 / 115.3 | 229.1 / 226.8 / 225.4 | 5.0 / 12.5 |
| Awaken every 5 s by hand, then Short | 1 / 2 / 3 | 18.0 / 18.2 / 16.8 | 50.1 / 50.3 / 48.8 | 105.1 / 105.3 / 103.9 | 201.2 / 201.4 / 200.0 | 4.1 / 10.0 |
| Never finds Self (`--no-mind`), Short | 1 / 2 / 3 | 30.0 / 30.0 / 30.0 | 81.1 / 80.1 / 81.1 | 165.2 / 163.2 / 165.2 | 306.4 / 304.3 / 307.3 | 4.1 / 14.0 |

The first wheel is bought on the first Awaken and the hand passes 10% within about a minute.

**Lengths.** From Hour I to IV the three are within 12% in time. Short pays the most Sparks (57k a minute, against 43k at Medium and 29k at
Long, all creatures, seed 1) and is quickest overall; Long goes deepest (1e427 against 1e407) and reaches Self unaided, so without Self it
beat Short on the last leg (110 against 141 minutes). Medium sits between and is never clearly best.

**Complications**, one mounted for good against none, Short, minutes for the leg:

| | none | Tourbillon | Fusee | Repeater | Moonphase |
|---|---|---|---|---|---|
| Hour II to III, seeds 1 / 2 / 3 | 60 / 60 / 60 | 56 / 56 / 56 | 54 / 54 / 54 | not affordable yet | not affordable yet |
| Hour III to IV, seeds 1 / 2 / 3 | 108 / 107 / 108 | 100 / 100 / 100 | 96 / 96 / 96 | 97 / 96 / 97 | 97 / 96 / 99 |
| Hour III to IV on Long, seed 1 | 120 | 110 | 107.5 | 110 | 107.5 |

None is a trap and none leads by more than 5%. They are close, so mounting one matters more than which one. A player who
swaps every 10 minutes (`--comp swap`) struck Hour IV at 208.7, the same as one who does not: swapping costs nothing, as decided.

**The lazy player** (`--lazy SECS`: looks in only that often, automation on, the Pendulum on once it can be):

| looks in every | seed | Hour I | II | III | IV |
|---|---|---|---|---|---|
| 5 min, Short | 1 / 2 / 3 | 110 / 146 / 115 | 151 / 201 / 156 | 211 / 291 / 216 | 311 / 437 / 316 |
| 10 min, Medium | 1 | 271 | 331 | 431 | 591 |
| 15 min, Short, never finds Self | 1 | 406 | 466 | 571 | not within 12 h |

It always progresses. All of the delay is before Hour I, where every Awaken needs a hand; after it, the legs are those of an attentive player.

**Peals.** Weights were retuned so that Stillness plus one more change scores about alike after ten minutes. As first set, Lead (which
barely slows a Lucid player) was the best change and Fog among the worst. Lead 1.5 -> 1, Fog 1.5 -> 3, Rust 1.5 -> 2, Silence 2 -> 2.5. One Hand and Alone reward playing
by hand: 1124 and 1048 with a player buying, 255 and 291 without. The score is nearly settled after one minute, so a Peal is short. The
Pendulum swings again after ringing out (4 swings in the next 5 minutes, every set tried).

### Every struck Hour raises Ticks to a power (`BAL.TOWER.HOUR_POW` = 0.04)

Strokes gave nothing back to the Idol's own speed. A plain multiplier would not be felt: a Lucid climb passes the limit in about 1.4 s, and
gears twice as fast add only about 3 orders to a 1e372 swing (6% more Strokes). A power is felt: ^1.04 takes the same 60 s swing to about
1e396, x1.6 Strokes. So each Hour struck multiplies `tickPow` by 1 + 0.04 x Hours, for good.

On the first marks that ended Hour IV at 142.7 minutes instead of 207.7 (3%: 155.7, 5%: 130.6), so the marks became
**1e5 / 1e6 / 5e7 / 1e10** and the times came back:

| `--comp` default | seed | Hour I | II | III | IV |
|---|---|---|---|---|---|
| Short | 1 / 2 / 3 | 21.5 / 21.7 / 20.3 | 55.6 / 55.7 / 54.3 | 110.6 / 110.8 / 109.4 | 204.7 / 204.9 / 204.4 |
| Medium | 1 | 21.5 | 56.1 | 113.1 | 210.7 |
| Long | 1 | 21.5 | 59.1 | 119.1 | 219.1 |
| Never finds Self, Short | 1 | 30.0 | 83.1 | 167.2 | 309.3 |
| Looks in every 5 min | 1 | 145.5 | 200.7 | 291.0 | 436.5 |

The longest wait for a purchase was 9 to 10.5 minutes for attentive play, 15 without Self and 20 for the 5-minute player. A Peal's score
counts log10 of Ticks, so it rises with the boost too: at most 16% at Hour IV, about 8% on the bonus above x1. The Complications table was
not measured again.

### Wheels 2 to 5 start at x2 (`BAL.TOWER.WHEEL_START`)

Same marks as above, measured with the boost of the Hours. About 8% quicker all the way; the marks were left alone, so the gain is felt.

| | seed | Hour I | II | III | IV | longest wait for a purchase |
|---|---|---|---|---|---|---|
| Short | 1 / 2 | 19.5 / 19.6 | 49.5 / 50.7 | 100.6 / 100.7 | 188.6 / 188.8 | 9.0 |
| Long | 1 | 19.5 | 52.0 | 107.0 | 204.5 | 10.0 |
| Never finds Self, Short | 1 | 26.9 | 75.0 | 153.1 | 288.2 | 13.0 |

### The Moth and the Overhauls: the current numbers

Mean height (log10 Ticks) of eight climbs from one Lucid save with every creature and all of the Mind but Self, 60 s in:

| | 60 s | 145 s | Overhauls a climb |
|---|---|---|---|
| The Moth buys all the time, old rule | 395 | 413 | 172 |
| the same, but not the Lungs once they sustain x10 | 398 | 418 | 156 |
| it buys nothing | 411 | 415 | 10 |
| it buys for 5 s, then stops | 436 | 442 | 15 |
| **new rule: Overhaul at twice what the climb earned, Lungs capped** | **437** | **442** | **8** |

The trains are worth about 25 orders, nearly all bought in the first seconds. The harm was the empty purse: "pays twice what you hold" was met
all the time, so the run started over about once a second. The new rule holds only once Lucid with every part built. The Lungs cap holds
everywhere, but was measured only here; under a slower Overhaul it changes nothing measurable.

That took Hour IV from 189 minutes to 135, so the marks became **1e5 / 3e6 / 3e8 / 2e11**:

| | seed | Hour I | II | III | IV | longest wait for a purchase |
|---|---|---|---|---|---|---|
| Short | 1 / 2 | 19.7 / 20.1 | 46.7 / 47.2 | 93.8 / 94.2 | 189.9 / 190.3 | 10.0 |
| Medium | 1 | 19.7 | 48.2 | 99.3 | 201.3 | 10.5 |
| Long | 1 | 19.7 | 52.2 | 107.2 | 217.3 | 10.0 |
| Never finds Self, Short | 1 | 26.9 | 71.0 | 146.0 | 294.1 | 15.0 |
| Looks in every 5 min | 1 | 115.4 | 165.6 | 245.8 | 396.3 | 20.1 |

### The Beetle buys Chambers

Start to Lucid (h:mm), `--policy greedy --until lucid`. The bot already bought Chambers by itself, so this shows that the pace is safe, not
what the change is worth to a player who forgets them.

| | seed | before | after |
|---|---|---|---|
| By hand | 1 / 2 / 3 | 29:12 / 29:50 / 29:23 | 29:06 / 29:59 / 29:22 |
| Default automation | 1 | 38:38 | 38:13 |

From Lucid, Short, seeds 1 and 2: every Hour at the same minute as in the table above.

### Chimes upgrade the Complications (`COMP_UP_*`)

Short, minutes from Lucid to Hour IV, spending every spare Chime on the mounted Complication (`--no-up` for the control). Hours I to III do
not move: there is no spare Chime before then.

| bought | seed | no upgrades | upgrades | levels by the end |
|---|---|---|---|---|
| all four (default) | 1 | 189.9 | 189.9 | Moonphase 1, after the Strike |
| Fusee only | 1 / 2 | 183.9 / 185.2 | 179.8 / 181.2 | 3 |
| Repeater only | 1 | 193.9 | 190.9 | 2 |
| Tourbillon only | 1 / 2 | 187.9 / 188.2 | 185.9 / 186.2 | 4 |

At most 2% quicker, so the marks stay. The Tourbillon's levels first brought back only
Golden Cogs: 42 more were caught and Hour IV did not move, so each level now makes Overwind stronger too. Levels bought
after Hour IV will make Hours V and up quicker: count them when those marks are set.

### The Vertebrae, one at a time (`BAL.VERTEBRAE[].at`)

Before: 16 of the 24 lit with the Spine, and the last seven asked for 2.5 orders more for every Awaken made. That rule was set when an
Awakening took hours. The Clocktower Awakens every minute, so after 125 Awakens the 18th asked for 1e322. Now every mark is fixed, one lights
with the Spine (1e8; the Spine costs 1.5e8 and about 4e8 are earned by then), and the next is always at least 15% further.

Minutes after the first Spine at which each lights (real build, `--policy greedy --until lucid`):

| | seed | Vertebra 2, 3, 4 ... 23 |
|---|---|---|
| By hand | 1 | 9 13 16 19 22 24 26 31 33 36 39 45 54 70 93 131 165 213 242 260 266 332 |
| By hand | 2 | 13 15 18 21 25 27 29 32 34 36 40 46 56 70 91 135 165 211 243 260 265 330 |
| By hand | 3 | 10 13 16 19 23 25 27 31 32 34 38 43 52 67 86 128 158 206 235 251 256 320 |
| Default automation | 1 | 12 16 18 21 26 29 32 37 41 45 50 59 70 87 111 154 181 211 229 247 259 334 |

The 24th (1.5e14) follows about 10 minutes after the 23rd. It was first set at 3e29, a goal for the Clocktower, and that left three hours with
nothing new before the first Awaken (by hand 11:39 to 14:42), because its x1.5 used to come just in time for the last push. Later Awakenings
light them all again within minutes.

| h:mm | seed | Head | first Awaken | Lucid |
|---|---|---|---|---|
| By hand, before | 1 / 2 | 9:10 / 9:05 | 12:35 / 12:29 | 29:06 / 29:59 |
| By hand, now | 1 / 2 | 9:51 / 9:54 | 12:58 / 13:15 | 24:25 / 24:02 |
| Default automation, before | 1 | 8:59 | 15:34 | 38:13 |
| Default automation, now | 1 | 9:38 | 14:22 | 28:39 |

Longest time with nothing new between the Spine and the first Awaken, now: 69 and 88 minutes by hand, 105 with the default automation.
Before, by hand (seed 1): 76.

**The order matters as much as the marks.** The old order, spread out, took 52 to 55 h to the Head: "Rewind keeps Tempered metal" lit before
any gear levels were kept, and the run stalled for over 30 h. With 16 lit at once nobody could meet that. Kept levels now come first
(`test-layers` checks it).

Deeper climbs made the Hours quicker (14.9 / 36.9 / 75.9 / 156.0 on the old marks), so those became **4e5 / 8e6 / 8e8 / 7e11**:

| | seed | Hour I | II | III | IV | longest wait for a purchase |
|---|---|---|---|---|---|---|
| Short | 1 / 2 | 20.0 / 20.0 | 47.1 / 48.1 | 93.1 / 94.1 | 190.2 / 191.2 | 11.0 |
| Medium | 1 | 20.0 | 48.6 | 98.1 | 200.1 | 9.0 |
| Long | 1 | 20.0 | 50.1 | 102.6 | 212.6 | 12.5 |
| Never finds Self, Short | 1 | 32.1 | 65.1 | 111.1 | 208.2 | 10.0 |
| Looks in every 5 min | 1 | 135.5 | 185.6 | 260.9 | 411.4 | 20.1 |

That table is with the 24th at 3e29. At 1.5e14 Short is 2 to 4% quicker (19.5 / 45.6 / 89.6 / 182.7 and 19.5 / 46.6 / 91.6 / 184.7), so the
marks stay.

### In CI: `tools/test-balance.js`

Three games to Lucid (by hand, seeds 1 and 2; default automation, seed 1), two of them on to Hour IV, then all 372 Peals of two to five changes.
Every number must stay within 10% of `tools/balance.json`; a second Vertebra within a minute of another, a stall, or one Peal holding
over four of the nine records always fails. After a change that is meant: `--update`, and say here why.

It found one fault at once: the three quiet hours before the first Awaken described above.

### Nine records: every change is worth ringing (`BAL.TOWER.CHANGES`, `PEAL_*`)

The table of Peals above is for the first design: weights added up, one best score. All 502 possible Peals, ten minutes each, showed it was
over at once. Stillness + Lead gave x1.94, the best of all 502 x2.05; Fog lowered the score every time it was added; past five changes the
best score halved. No set of weights mends that, because one record has one best Peal.

Now the score is the number of changes times log10 of Ticks, each change keeps its own best, and each adds 1% x sqrt(best) to the bonus.
Two changes cost a Lucid climb nothing, so they got rules that do: Lead raises gear costs to the power 10 (was 2; about -14% height by itself),
Stillness also turns gears a million times slower (-14%).

Best of the 502 for each change (save: Hour IV just struck, seed 1, ten minutes; real build):

| change | best Peal it is in | score | adds |
|---|---|---|---|
| Smooth, Stillness, Lead | Smooth + Stillness + Lead | 1058 | 32% each |
| Small | Smooth + Stillness + Small + Lead | 1004 | 31% |
| Rust | Smooth + Stillness + Lead + Rust | 911 | 30% |
| Silence | Silence + Smooth + Stillness + Lead | 801 | 28% |
| Fog | Smooth + Fog | 384 | 19% |
| One Hand | One Hand + Silence + Smooth + Small + Lead | 382 | 19% |
| Alone | One Hand + Silence + Lead + Alone | 278 | 16% |

Seven different Peals, x3.4 in all. The first easy one gives about x2, where it used to give nearly everything. A score is still 75 to 97%
settled after a minute. A save with one old best has its bonus shared out over the nine (x2.05 becomes nine bests of about 136, all easy
to beat). **Count a bonus of x2 to x3.5 when the marks and Chime prices of Hours V and up are set.**

### Misses and caveats

- **A player who never finds Self** took 25 to 35% longer from Hour II on before the fixed Vertebra marks; now Hour I is 12 minutes late and
  Hour IV 18 (table above).
- **Hour IV on Short is 3 minutes under 210**, and rapid tapping brings Hour I at 17 to 18 minutes.
- **Looking in every 10 or 15 minutes makes Hour I slow** (hours, table above).
- After the first hour the longest wait without a purchase is 10 to 12.5 minutes (Hour IV); swings still land every minute.
- **Offline**: 3 swings in 1 h and 4 in 8 h (Medium, seed 1), against about 40 an hour live. Settled since: see "A night away".
- With auto-Overhaul on and no Pendulum, Awaken is ready only part of the time (9 to 57% in the first three minutes of an Awakening from the
  Lucid checkpoint, 84% and up after that), so its button flickers. That is not new; the Pendulum removes the problem.
- Lucid came at 39 to 40 h when this section was first written; it is 26 to 30 h now (table above).

### Swing patterns and the Quarter Bells

Real engine, 40 minutes, all creatures, whole Mind, Hour III struck, first wheel held at level 8. Strokes a minute:

| Awaken every | 60 s | 90 s | 180 s | three taps, then 180 s |
|---|---|---|---|---|
| Bells on the quarter's own width (first build) | 1645 | 1937 | 2724 | **7040** |
| Bells on the average width of the four swings (now) | 1645 | 1937 | 2724 | 2851 |
| now, Moonphase mounted | | | 5140 | 5390 |

Even swings pay what they did, so the tables above stand: the Hour times of Short (three seeds), Medium and Long (seed 1) were run again
and are unchanged. With fixed wheels, 180 s swings pay the most Strokes and the fewest Sparks (989K against 2.17M at 60 s).

### Before Lucid nothing changed

The greedy bot, seeds 1 and 12345, to the first Awaken, on b17f0f0 and on this tree: the output is identical apart from wall-clock time, and so is the save apart
from the new `tower` and `chimes` fields. Seed 1 run on to Lucid (40:20:23 on both) is the same too, but for the new TOWER line.

### Commands

`node tools/bot.js --load lucid1.json --seed 1 --until hour4 --max-hours 6 --line --quiet --len short|medium|long [--comp none|fusee|...] [--aw 5]
[--no-mind] [--lazy 300]`, about a minute each. The TOWER line has the results.

## v0.5: the Clocktower, Hours V to VIII (2026-12-29)

`tools/bot.js` plays past Hour IV with `decideLate`: five Peals of two minutes, both slots, upgrades and training (always the cheapest one), the
Workshop, the Procession in one order for growth and another for the last stretch, then the deeper Dreams. Every habit has a switch (header of the
file). Times are minutes from Lucid; runs start from the two Hour IV saves of `test-balance.js` (struck at 182.7 and 184.7). Up to Hour IV
nothing moved: every number `balance.json` held before reproduces exactly.

**The Workshop.** Up to Hour IV the bot buys no Workshop level by hand, and nothing in the game does it for the player. That was found late: with
the levels bought, climbs are 70 to 100 zeros higher by Hour VIII. Everything below assumes a player who buys them from Hour IV on; one who does not is a row in the
table. Hours I to IV were left as they are.

### First numbers

| | first set | now | why |
|---|---|---|---|
| Hour V, VI, VII, VIII (Strokes) | 3e15 / 5e18 / 1e23 / 3e27 | 5e13 / 5e15 / 1e21 / 2e24 | Hour V alone would have taken over 6 h |
| Chimes V to VIII | 400 / 900 / 2000 / 4500 | the same | x3.0 with the five Peals: about 1.2K, 2.8K, 6.1K, 13.9K |
| Training, first level | 200 | 300 | at 200 all six were at level 3 of 5 by Hour VIII |
| Ninth Gear, cost | [792, 13, 5] | [880, 11, 1] | three levels at once, then level 5 out of reach of nearly every climb |
| Ninth Gear, turns a second a level | 1 | 1/120 | it gave 54 zeros in its first quarter of an hour, then stood still |
| Deeper goals d3 d2 d7 d5 d4 d6 d1 d8 | 330 385 610 434 610 845 530 330 | 545 447 723 513 657 995 624 508 | most fell in seconds |

`MARCH` itself (x3, x3, x3, 50%) and the Ninth Gear's power 1 stay as specified.

### The Hours

| attentive | seed | V | VI | VII | VIII | longest wait for a purchase |
|---|---|---|---|---|---|---|
| target | | ~300 | ~420 | ~570 | ~750 | 20 |
| Short | 1 / 2 | 296.9 / 298.9 | 421.0 / 422.0 | 575.1 / 576.1 | 759.3 / 760.3 | 16.0 / 16.0 |
| Medium | 1 / 2 | 299.4 / 302.9 | 425.4 / 427.4 | 575.5 / 577.5 | 734.6 / 751.6 | 18.0 / 16.5 |
| Long | 1 / 2 | 302.8 / 304.8 | 432.9 / 434.9 | 592.9 / 564.9 | 753.0 / 725.0 | 20.0 / 17.5 |

**Long** is last until Hour VI and quicker than Short through the Ninth: 160 minutes against 184, on climbs about 15 zeros deeper, with the
gear's seventh level an hour and a half sooner. Medium is as good there. No length leads by more than 5% at Hour VIII.

**Chimes** come only at a Strike and are spent there. By Hour VIII the Complications in use are full and the creatures at level 2 or 3 of 5. All that is on sale costs
60K; a player has earned about 24K, so something is always left to buy.

| other players, seed 1, Short | V | VI | VII | VIII | longest wait |
|---|---|---|---|---|---|
| Buys no Workshop level | 321.9 | 482.0 | 702.2 | 964.4 | 23 |
| Looks in every 5 min | 337.7 | 472.7 | 647.7 | 833.1 | 50 |
| Looks in every 15 min | 437.7 | 587.7 | 767.8 | 963.0 | 150 |
| Rings no Peal | 286.8 | 417.9 | 650.1 | 978.4 | 27 |
| Never upgrades or trains | 298.9 | 451.0 | 767.3 | 1335.8 | 47 |
| Careless: none of these, and the default order | 314.8 | 507.0 | 948.3 | not by 1622 | 71 |

The five Peals cost 10 minutes at Hour IV and have paid for themselves by Hour VII.

### The Procession

All 720 orders were tried on a model of the swing alone (a throwaway script, not in the repo: one swing a minute at a fixed height, on the real
`08-tower.js`; it followed the bot within 0.3 zeros). Then the good ones were played in the game:

| order | VII | VIII | from VI to VIII |
|---|---|---|---|
| Default (Moth, Beetle, Owl, Fox, Hare, Whale), seed 1 / 2 | 619.2 / 620.2 | 895.4 / 896.4 | 474 / 474 |
| Fox, Moth, Owl, Beetle, Hare, Whale all the time | 589.1 | 802.3 | 381 |
| the same, then Hare, Moth, Owl, Whale, Beetle, Fox once the minute hand is past 0.56 | 575.1 | 759.3 | 338 |
| that second order all the time | 725.2 | 1209.6 | 789 |

- **A good order is 22% quicker than the default to Hour VII and 33% to Hour VIII**, 29% over both. The aim was 10 to 30%, so Hour VIII is a little over:
  the Moth and the Owl multiply each other, and training makes both stronger. A higher price for training does not change that.
- **The best order changes within an Hour**: changing it at the end is worth 8% of Hour VII and 14% of Hour VIII.
- **The trap is not the default but the order for Strokes from the start**: 1.7 times the time of the default. The wheels grow through one another, so early
  growth beats Strokes. A player who forgets to change the order back after a Strike pays for it.
- **Every creature earns its place.** Without its effect (in the model, all at level 2; 108 minutes with all six): Fox 120, Hare 120, Whale 165, Owl 228,
  Moth 312, Beetle 348.

**One wide swing for the Beetle.** A crossing takes one full width, but the Beetle and the Whale used to work across the whole of a wide swing, and width compounds
through five wheels. Switching the Pendulum to Long whenever the Beetle was next (`--wide beetle`) beat every even pace. Now what they add goes by the
usual width of the player's swings (`march.wide`). Seed 1:

| | before: VII | VIII | now: VII | VIII |
|---|---|---|---|---|
| Short / Medium / Long throughout | 575.1 / 575.5 / 592.9 | 759.3 / 734.6 / 753.0 | the same | the same |
| Short, Long for the Beetle | 515.1 | 624.1 | 575.1 | 729.2 |
| Short, Long for the Beetle and the Owl | | | 570.6 | 720.2 |
| Short, Long for the Whale | 591.6 | 762.2 | 595.6 | 796.2 |

Letting a creature work on one width only was tried first: it closed the trick too (811.8), but Medium then struck VIII at 851.7 and Long at 1008.1.

### The six pairs of Complications

| mounted from Hour V on | V | VI | VII | VIII | from Hour IV |
|---|---|---|---|---|---|
| Fusee + Tourbillon | 296.9 | 421.0 | 575.1 | 759.3 | 577 |
| Fusee + Moonphase | 296.9 | 421.0 | 575.1 | 783.3 | 601 |
| Fusee + Repeater | 296.9 | 429.0 | 595.1 | 791.3 | 609 |
| Tourbillon + Moonphase | 300.9 | 441.0 | 613.1 | 815.3 | 633 |
| Tourbillon + Repeater | 300.9 | 448.0 | 632.2 | 852.3 | 670 |
| Repeater + Moonphase | 304.9 | 449.0 | 633.2 | 865.4 | 683 |

The best pair is 4% ahead of the next, 10% ahead of the average of the other five and 16% ahead of the last. The three with the Fusee lead: its width
counts in all five wheels. (The first one named sits in the only slot until Hour V.)

**The swapper** who changes both slots two seconds before every swing (Tourbillon + Repeater for the climb, Fusee + Moonphase for the swing) strikes at 290.9 /
403.0 / 567.1 / 775.3: ahead until Hour VII, 16 minutes behind the best fixed pair at the end, probably because the upgrades are spread over four. One who tries another
pair every 10 minutes: 300.9 / 437.0 / 633.2 / 877.4.

### The Ninth Gear

It opens at level 1 and is at 3 within minutes, 5 after a quarter of an hour, 6 after half an hour and 7 after two hours and a half. Height of the climbs with
it and without (`NINTH_POW` 0), seed 1, Short: 957 against 918 after half an hour, 977 against 927 at Hour VIII. **That is about 40 zeros in the first half
hour, twice the 20 planned**, and 50 by Hour VIII, as planned. Turns count by their zeros, so a slower gear would only lower both. Without it Hour VIII comes at 795.3.

A player who buys no Workshop level climbs 70 to 100 zeros lower and is still at level 1 when Hour VIII strikes: the second costs 1e892.

### A save parked at Hour IV

24 hours with the wheels still growing (`--set TOWER.HOURS_BUILT=4 --park`): 2.5e21 Strokes, 5e7 times the mark of Hour V. It strikes V at once for 4,825 Chimes (x4,
where the overshoot uncapped would be x84), then needs 119 minutes for VI, against 124 for a player who came the usual way. Nothing is skipped.

### A night away (`AWAY_FULL_SECS`, `AWAY_SWINGS`)

The catch-up plays 8 hours in 1200 steps of 24 s, and the swings it made went by the step: 5 for the climbs of Hours I to IV, about 400 (live: 480) for a
player with the Workshop bought, whose climb reaches the limit in one step. So a night was nothing for one and all but the full rate for the other. Now it is 123
swings on Short for both: five minutes at the live rate, then a quarter. Seed 1, 8 h away, minutes left to the Strike after coming back and spending the Sparks:

| climbing to | left 30 min after the last Strike | left later |
|---|---|---|
| Hour V | 0 | 0 (90 min) |
| Hour VI | 0 | 0 (90 min) |
| Hour VII | 7 | 0 (90 min) |
| Hour VIII | 19 | 0 (120 min) |

**So a night away is worth about one Hour, and never more than one**, because only the player strikes. Live, those four take 2 to 3 hours each. No other pacing number here counts time away.

### Deeper Dreams

Tourbillon + Repeater; One Hand and Waking by hand, the others on the automation plus the Workshop. Minutes for each from the Strike of Hour VIII:

| | goal | in the Menagerie's order, seed 1 / 2 | acting every 5 s by hand, seed 1 / 2 | alone and first, seed 1 |
|---|---|---|---|---|
| One Hand | 1e545 | 3.7 / 5.0 | 8.8 / 13.7 | 3.7 |
| Silence | 1e447 | 6.1 / 8.0 | 1.6 / 1.2 | 7.3 |
| Stillness | 1e723 | 2.6 / 5.8 | 1.1 / 1.6 | 10.2 |
| the Small | 1e513 | 2.9 / 6.4 | 2.3 / 1.8 | 10.7 |
| Fog | 1e657 | 11.8 / 13.2 | 3.4 / 11.9 | 18.1 |
| Lead | 1e995 | 23.2 / 15.3 | 14.5 / 15.3 | 26.6 |
| Rust | 1e624 | 12.4 / 22.1 | 20.3 / 16.1 | 32.6 |
| Waking | 1e508 | 21.3 / 3.8 | 27.5 / 20.4 | not in 3 h (1e472) |
| all eight | | 84 / 80 | 80 / 82 | |

- A climb gets within a few zeros of its limit in a minute and then creeps, so one zero can be ten minutes. The times are good to a factor of two or three;
  `test-balance.js` holds them between one minute and one hour, not to 10%.
- **Waking is out of reach until others are cleared**, Rust above all (4% more zeros). Every other Dream can be the first. No order gets stuck: a bot that leaves a
  Dream after 30 minutes and comes back clears all eight in 83 minutes with One Hand next to last, 97 in a mixed order, 118 backwards. Dreams taken after Rust or Lead
  can fall in half a minute.
- **Two players do get stuck.** With Fusee + Moonphase left mounted, five of the eight were not cleared in 8 h (Fusee + Tourbillon: all in 60 minutes). One who never buys a Workshop level clears One Hand and none
  of the others in 8 h. The prompt of a deeper Dream now says that Complications can be swapped inside and that Workshop levels count.

### Misses and caveats

- The Ninth Gear gives twice the planned zeros in its first half hour.
- The default order is 33% behind to Hour VIII (aim: at most 30), and waits up to 25 minutes for a purchase.
- Waking needs other deeper Dreams first.
- Without the Workshop the Ninth Gear stays at level 1 all through its own Hour.
- Players who skip the Workshop, upgrades or Peals wait 23 to 71 minutes for a purchase at worst.
- One Hand and Waking were played by a bot that acts every second or every five. No person has played them.

### In CI

`test-balance.js` now takes two games on to Hour VIII and through the deeper Dreams: about 270 s on 5 cores here, the same numbers on Node 20 and 22. The 20
minutes in CI stay. New rules: no wait over 20 minutes for a purchase past Hour IV, no deeper Dream under a minute or over an hour.

### Commands

`node tools/bot.js --load hour4.json --seed 1 --past 182.7 --until hour8 --max-hours 16 --line --quiet --len short [--comp fusee,repeater] [--march default]
[--wide beetle] [--no-up] [--no-train] [--no-peal] [--no-workshop] [--swing-swap] [--curve 5]`, about two minutes each; the deeper Dreams: `--load hour8.json --until deep [--deep d3,d2]`.
