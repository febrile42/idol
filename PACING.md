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

Method: one simple competent player (`policy.js`, kept outside the repo in
`/home/shadows/idol-release-scratch/`) driven through `I.act` about once per simulated second. It holds the crank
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
