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
