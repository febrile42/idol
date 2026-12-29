# The Clocktower: design and build contract

Binding for every lane. `CONTRACT.md` still governs everything it covers; this file adds layer 4.

## 1. Owner decisions (not open for debate)

1. **Unlocked creatures are always kept.** No reset in this layer, or any later one, takes a creature.
2. **Complications swap freely**: any time, no cost, no cooldown, no reset, no lost progress. Every strategy takes time to
   pay off, so changing one is a satisfying tweak and never a punishment. No tower choice may destroy earned progress.
3. **Midnight is a gateway, and as big a change to the game as the Clocktower was.** The view zooms out and the tower turns
   out to drive something larger: a **city**, then the **planet**, then a **solar system** (the Orrery), then a **galaxy**.

## 2. The idea

Lucid opens the door. The whole Idol is seated in the tower as one part of a bigger clock: one Awaken, once the climax, is one
**swing** of its pendulum. Each Hour on the dial unlocks a new RULE, not another multiplier.

Measured before this layer (one bot seed): after Lucid an Awaken takes ~80 s and strikes ~2.5e4 Sparks with nothing to buy
after the Whale; a held Awakening plateaus near 1e475 Ticks and pays about the same Sparks per minute as rushing.

## 3. Scope

- **Release A (this build): the tower, the dial, Hours I-IV.** All twelve Hours exist in the manifest with name and symbol;
  `BAL.TOWER.HOURS_BUILT = 4`. After the fourth Strike the dial says plainly that Hour V onward is still being built. Never
  show an unbuilt Hour as a target to grind toward (v0.4.4 removed exactly that mistake from the sealed door).
- **Release B: Hours V-XII and the zoom-out to the city.** Section 9. Do not build it now, but do not block it.

## 4. Loop and formulas

New resource `chimes`. All numbers live in `BAL.TOWER`; those below are starting points for the pacing pass.

- **Open**: `s.lucid` true. Nothing else is required. Existing Lucid saves open it on load, silently.
- **Wheels**: 5 tower wheels bought with Sparks (`cost = baseCost * growth^lvl`, no cap). Wheel k+1 unlocks at wheel k level 3.
  They add Strokes only when the player Awakens; on the stage they turn all the time.
- **Swing** (each real Awaken, never a Dream/Journey/Peal entry or exit), outermost wheel first:
  `mult[k] += gain[k] * lvl[k] * mult[k+1]` (outermost uses 1), then
  `strokes += lvl[0] * mult[0] * depth * quarter * M.strokes`.
  `depth = 10^((log10(ticksAwaken) - 308) / DEPTH_DIV)`, never below 1. The Sparks an Awaken pays are unchanged.
- **Minute hand** = progress of `strokes` to this Hour's target, `(strokes / at)^HAND_POW`: the first swing visibly moves it, and so do the late ones.
- **Strike the Hour** at `strokes >= HOURS[hour].at`. Manual button. Resets: Sparks HELD, wheels, strokes. Keeps everything
  else: creatures, all-time Sparks (the Whale), Dreams, Journeys, body, Complications. It does not Awaken. Pays
  `chimes = floor(base[hour] * overshoot^0.25 * pealBonus)`, then `hour += 1`.

### Hour I. The Pendulum
Auto-Awaken: a switch plus a length. Short = at the limit; Medium and Long = a set number of orders past it (tune them so all
three are within ~25% on strokes/min for a mid-Hour player, each best in some situation). If the climb stalls (less than 1
order gained in 120 s) it swings anyway, so no length can hang. Never fires inside a Dream, Journey or Peal. Off until the
player turns it on; the switch is offered the moment Hour I is struck. It must be truly hands-off with all creatures owned.

### Hour II. First Complication slot
Bought once with Chimes, then owned for good. Mount, unmount and swap freely.
- **Wear-in**: each Complication has `wear` 0..1 that rises while it is mounted (full after ~20 min of play) and is NEVER
  lost, also when unmounted. Strength runs from 60% at wear 0 to 100% at wear 1. The drawback, if any, is constant.
- **Tourbillon**: Overwind is always on; Golden Cogs do not appear.
- **Fusee**: each Awaken starts with Ticks carried from the last one (a power of them, capped well under the limit).
- **Repeater**: Overhauls pay double Blueprints; Rewinds pay half the Cogs.
- **Moonphase**: strokes wax and wane over 8 swings, average clearly above 1, trough never below 1.
- **Upgrades** (`compUp`): five levels each, bought with Chimes and kept for good. The first costs what the Complication did, each next one
  twice the last. A level adds 25% to what it does; the Fusee's adds to its wider swings only, since what it carries is capped, and the
  Tourbillon's makes Overwind 25% stronger and brings Golden Cogs back at 40% of the usual rate a level. All twenty cost 4,340 Chimes: they are what later Hours pay for.

### Hour III. Quarter Bells
Every 4th swing counts x5. The next quarter is always visible as four pips. Swings count from the last Strike.

### Hour IV. Change Ringing
Choose any 2 or more **changes** (rules taken from the Dreams' and Journeys' rule flags) and ring a **Peal**. Starting and leaving do
the same no-gain Awaken-tier wipe a Dream does. **There is no fail state and no goal**: "Ring out" at any time scores
`changes * log10(ticksAwaken)`. **Each change keeps the best score of any Peal it was in**, and `pealBonus`, which multiplies the Chimes
of every later Strike, adds up all nine. A lower score changes nothing. Show the live score, the bests it beats and the bonus it would
set. (First built with one best score and a weight a change. One easy Peal then gave nearly the whole bonus; see PACING.md.)

## 5. State (`s.tower`), saved and sanitised
```
tower: { hour: 0, strokes: BN, swings: 0, swingsTotal: 0, wide: 0, moon: 0,
         wheels: [{ lvl: 0, mult: BN(1) } x5],
         pend: { on: false, len: 'short', bestE: 0, bestT: 0 },
         comps: { <id>: { own: bool, wear: 0..1 } }, slots: [null, null, null],
         lastE: 0, peal: { active: null | [changeId], best: 0 } }
```
`res.chimes`, `tot.chimes`. A save without `tower` loads with these defaults. Save version and the `IDOL1:` prefix stay.

## 6. API (`src/08-tower.js`, DOM-free, `I.tower`)
```
open(s)  wheelCost(s,i,n)  wheelLocked(s,i)  swingPreview(s) -> BN strokes a swing now would add
hourDef(s)  hourAt(s) -> BN|null  progress(s) -> 0..1  canStrike(s)  chimeGain(s)
wheelMult(s,i,add?) -> BN the multiplier wheel i works at, x2 at the start included
wheelYield(s,i,add?) -> BN what wheel i does in a x1 swing (w1: Strokes; others: growth of its own mult), with `add` more levels
hourPow(n) -> the power Ticks are raised to after n Hours
quarter(s) -> { open, pos 0..3, next: bool }
slotsOpen(s) -> 0..3   comp(id)   mounted(s,id)   strength(s,id) 0.6..1   moon(s) -> { mult, phase 0..1 }
pendulum(s) -> { open, on, len, targetE, etaText|null }
pealBonus(s,score?) -> Number   pealScore(s) -> Number   changes() -> BAL.TOWER.CHANGES
```
Actions, with costs/cans/infos like every other action: `towerWheel {i,n}`, `strike`, `compBuy {id}`,
`compMount {id, slot}` (`id: null` empties a slot; mounting a mounted one moves it), `pendSet {on?, len?}`,
`pealStart {changes:[..]}`, `pealEnd`.
Events: `swing {strokes, quarter, n}` · `strike {hour, chimes}` · `comp {id, slot}` · `peal {type:'start'|'end', score, best}`.
Tower modifiers fold into `I.mods`; new keys go into `BAL.MODS`. `nextGoal(s)` returns a tower goal once Lucid.

## 7. Screen
A sixth tab, **Clocktower**, absent (not locked) until Lucid so nobody else loses tab width; six tabs must fit 360 px. While it is
open the clock takes the stage in place of the gears (see 8a, 9): the dial (12 engraved Hours, lit ones glowing, minute hand, quarter
pips), the wheels and the Idol. The tab below holds, top to bottom: Awaken (while the Pendulum is off), Strike, wheels, Pendulum,
Complications, Change Ringing. A section appears when its Hour is struck. Before that, its Hour on the dial shows only its symbol
and name. Lucid players tapping the Menagerie's Clocktower door go to the tab. Before Lucid, the door shows eight
lamps, one lit per Dream cleared. Swapping a Complication is two taps at most, with no confirm dialog.
Dial painter: `src/22-dial.js`, `I.dial.paint(ctx, w, h, view, t)`, where `view = { hour, built, progress, quarterPos, quarterOpen,
moon, slots, swingT }` and the timers in its header (`swingT` = seconds since the last swing). No DOM, no state reads. Honour reducedMotion.

## 8. Pacing targets (attentive player, from Lucid)
First wheel under 2 min; hand visibly moving by 10 min; Hour I at 20-30 min; Hour II at ~1 h; Hour III at ~2 h; Hour IV at
~3.5-4 h. No stretch over 10 min in the first hour without a purchase or a visible step. Nothing before Lucid may change.

Measured: PACING.md "v0.5: the Clocktower".

## 8a. As built, where it differs from section 4 (Release A; awaiting the owner's word)

1. **Arc.** A swing's gains and Strokes are both multiplied by the time since the last Awaken: x1 at `ARC_SECS`, at most `ARC_MAX`. A Lucid
   player can Awaken every 3 s, not every 80, so without it the layer's pace would be tapping speed. Sparks are untouched.
2. **Pendulum lengths** also have a least time (`LENGTHS[].secs`): a hands-off climb passes the limit in seconds, so orders alone
   would not tell the lengths apart.
3. **Hour I** grants auto-Rewind and auto-Overhaul without waiting for Reach, and switching the Pendulum on switches both on.
4. **Fusee** also widens swings; **Repeater** also pays more Sparks. As specified, neither changed anything measurable.
5. **Awaken is locked inside a Peal**: it would wipe the score unread.
6. **Quiet when it runs itself** (`T.quiet`). Once Lucid, with the Pendulum or auto-Overhaul on, the automation's own Overhauls (about a
   hundred a minute), Tempers and rebuilt parts play no scene, flash or chord: they buried every tab. The swing stays. The Lungs' notches
   make no toast once Lucid.
7. **The Bells ignore the swing pattern.** Every 4th swing still rings, but the x4 it adds goes by the average width of the four swings
   (`tower.wide`), not its own. Counted on its own width, three taps and one 180 s swing beat every even cadence by 2.6. The Moonphase
   turns by the width of a swing, at most one step (`tower.moon`), for the same reason.
8. **The opening** has a scene of its own at Lucid, which ends on the Clocktower tab (`I.fx.towerOpens`). Toasts wait for it.
9. **The clock is on the stage** (`src/23-towerstage.js`, `I.view.train = 'tower'`), because the gears are not worth watching once they run
   themselves. Five wheels hug the dial; a tap on one buys it. The Idol below drives the installed ones as one train that never stops: faster the higher the
   climb is and the nearer the swing, with a leap at each swing. Wheels not installed stand still. A tap on the Idol goes to the Mechanism. It carries the automaton's figure. A gauge winds up toward the swing, and a faint hand shows where the swing would land.
   The header reads Strokes a minute (`T.pace`) and the next swing; it stays on Ticks in a Dream, Journey or Peal. The gears keep
   running unseen, so their effects draw nothing over the clock.
   A wheel shows its level only for a moment after a purchase; the list below always has it.
10. **The Complications run in the dial's open centre**, one seat to a slot (three o'clock, then nine, then twelve); a backing gear stands where
   a slot is not open yet. The Tourbillon turns, the Fusee winds with the coming swing, the Repeater strikes at a swing and at an Overhaul,
   the Moonphase shows its phase. The rim of each brightens as it wears in. A tap goes to its slot in the list.
10. **Every Hour struck raises Ticks to a power, for good** (`T.hourPow`, `HOUR_POW` 0.04 an Hour, so ^1.16 at Hour IV). The owner asked
   what Strokes do for the Tick speed, and the answer was nothing. A plain multiplier is not felt at Lucid; more zeros are, and they widen
   the swing too. The marks of Hours II to IV rose to keep the times of section 8 (now 4e5, 8e6, 8e8 and 7e11 for Hours I to IV, after item 12 and
   the fixed Vertebra marks; see PACING.md).
11. **Wheels 2 to 5 start at x2 once installed** (`WHEEL_START`, `T.wheelMult`). At x1 a new wheel did nothing at first: a Strike Wheel for
   120K Sparks added 0.3% to the next swing, 10% over ten. The extra 1 is counted, not saved, so owned wheels have it too.
12. **Auto-Overhaul measures against the climb** (`L.ohBase`) once Lucid with every part built, and **the Moth leaves Lungs that sustain x10
   alone** (`L.mothFull`, before Lucid too). The Moth empties the purse, so "pays twice what you hold" was always met.

Open for Release B: a Peal pays nothing until Hour V can be struck; Strokes keep piling up after the fourth Strike, so Hour V needs a
reset or a cap when it ships; offline swings are rare (3 or 4 in 8 h) until the Night Watch.

## 9. Release B and the scales beyond (direction only)
V second slot; VI Procession (creatures parade, order matters); VII a ninth main gear; VIII a second goal per Dream; IX Night
Watch (closed-form offline swings); X third slot; XI the roof opens; XII Midnight. At Midnight the camera pulls out and the tower
becomes one part again. Each scale must change what the player DOES, not only its name:
- **City**: routing. The tower's strokes drive districts, and the player lays the shafts between them.
- **Planet**: seasons and tides. Long cycles to plan around, still never punishing absence.
- **Solar system (the Orrery)**: alignment. Orbits with different periods, set so they line up.
- **Galaxy**: the last scale. Whole systems as gears.
- **Enlightenment**: the ending, after the galaxy. Not a scale to play; see `BACKLOG.md`, "The ending".
Rule for all: the scale below becomes automatic and visible inside the new one, and nothing unlocked is lost.
