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

- **Release A: the tower, the dial, Hours I-IV.** Built.
- **Release B (this build): Hours V-VIII**, section 10. All twelve Hours exist in the manifest with name and symbol;
  `BAL.TOWER.HOURS_BUILT = 8`. After the eighth Strike the dial says plainly that Hour IX onward is still being built. Never
  show an unbuilt Hour as a target to grind toward (v0.4.4 removed exactly that mistake from the sealed door).
- **Release C: Hours IX-XII and the zoom-out to the city.** Section 9.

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

**Time away** (`T.awaySwings`; the owner's decision, 2026-12-31). With the game closed the Pendulum swings as usual for `AWAY_FULL_SECS` (5 min), then at `AWAY_SWINGS`
(a quarter) of its live rate, each swing as high and as long as the last live one. Nothing is bought or struck. The Night Watch, Hour IX, is to make it the full rate.

## 9. Release C and the scales beyond (direction only)
IX Night
Watch (swings at the full rate while the game is closed; a quarter until then); X third slot; XI the roof opens; XII Midnight. At Midnight the camera pulls out and the tower
becomes one part again. Each scale must change what the player DOES, not only its name:
- **City**: routing. The tower's strokes drive districts, and the player lays the shafts between them.
- **Planet**: seasons and tides. Long cycles to plan around, still never punishing absence.
- **Solar system (the Orrery)**: alignment. Orbits with different periods, set so they line up.
- **Galaxy**: the last scale. Whole systems as gears.
- **Enlightenment**: the ending, after the galaxy. Not a scale to play; see `BACKLOG.md`, "The ending".
Rule for all: the scale below becomes automatic and visible inside the new one, and nothing unlocked is lost.

## 10. Release B: Hours V to VIII (binding)

**As built, where it differs (awaiting the owner's word).** The numbers marked (p) below are where the pacing pass began; those in force are in
`02-balance.js`, and `PACING.md` "v0.5" says why.
1. **The Beetle and the Whale go by the usual width of a swing** (`march.wide`: the average over about a round of swings). As first written, a player who
   switched the Pendulum to Long whenever the Beetle was next struck VIII in 203 minutes from VI, against 338 on Short: the same trick 8a item 7 closed for the
   Bells and the moon. At any even pace nothing changes, so Short, Medium and Long keep their times. (Counting only one width of a wide swing also closed it,
   but made Long a third slower to VIII.)
2. **The rows of the Procession say what the rest of this round will do**, not a full round: a Moth that has crossed no longer counts for whoever is moved
   behind it. Only those who have crossed show a full round's figure.
3. **Whoever is part of the way over finishes first** (`march.on`), whatever the order says.
4. **Awaken is locked inside any Dream once Lucid**, as in a Peal: it would wipe the climb.

Each Hour gives the player something new to decide, and pays on the Hour they are climbing now, not on one still to come. Numbers marked
(p) are starting points for the pacing pass; everything else is fixed.

### Target times (attentive, Short, from Lucid)
Hour V ~5 h, VI ~7 h, VII ~9.5 h, VIII ~12.5 h. The marks of I-IV and their times stay as they are, exactly. No wait for a purchase over
20 min. Nothing before Lucid may change by a single tick: `tools/balance.json` must reproduce to the digit for every number it has today.

### What a Strike pays
Base Chimes V-VIII: 400 / 900 / 2000 / 4500 (p). **`OVERSHOOT_MAX` = 4**: the overshoot factor of `chimeGain` never passes x4. Wheels
kept growing while Hour V was being built, so a save parked at Hour IV may strike it at once; it may, and nothing is taken away, but it is
not paid thousands of times over. The same rule holds for whoever parks at Hour VIII. `T.chimeFull(s)` is true at the cap, and the tab then says the
Hour pays its most.

### Hour V. Second Complication
A second slot. No new code but the unlock; `SLOT_HOURS`, the seat at nine o'clock and free swaps exist. Strike text: two work at once.

### Hour VI. The Procession
The creatures the player owns cross the dial, one a swing, in an order the player sets. Each does its part for the swing that crosses it:

| creature | effect on its swing | key |
|---|---|---|
| Moth | nothing itself; the next creature does twice as much | lead |
| Owl | repeats what the creature before it did (after a Moth: doubles again) | echo |
| Beetle | the wheels grow x3 | `turn` |
| Hare | the swing is 50% wider | `arc` |
| Fox | the Awaken pays x3 Sparks | `sparks` |
| Whale | x3 Strokes | `strokes` |

- Early in an Hour the Beetle and the Fox are worth most, at the end the Whale: the order is worth changing, and changing it is free.
- `TOWER.MARCH = [{ id, role: 'lead'|'echo'|'eff', key, add, text(amt) }]`: an effect multiplies its key by `1 + amt`,
  `amt = add x strength x push`. `strength = 1 + MARCH_UP (0.25) x level`. `push` starts at 1; a Moth makes it `push x (1 + strength)`; an acting creature uses it up. The Owl's
  `amt` = the last creature's `amt` x its own strength x push (and uses push up); after a Moth it acts as that Moth again; with nobody before it, nothing.
- **A creature crosses once a round.** `gone` lists those who have; next = the first in `order` that is owned and not gone; when all have crossed the
  round starts over. So reordering at any moment is honest: it can never bring the same creature twice.
- **A crossing takes one full width of swing** (`part += min(width before the Hare, 1)`, crossed at `part >= 1`, then `part = 0`), like the moon. Quick taps share one creature.
- The creature next to cross is already in `I.mods` while the player waits, so every preview (Strokes, Sparks, wheel rows) includes it.
- Default order: the Menagerie's own (Moth, Beetle, Owl, Fox, Hare, Whale). Creatures not owned are listed dimmed and skipped.
- **Training** (`marchUp {id}`): five levels a creature, 200 x 2^level Chimes (p), kept for good. The sink for Chimes from Hour VI on.
- State `tower.march = { order: [6 ids], gone: [], part: 0, last: null | { id, role, amt }, push: 1, lvl: { <id>: 0 } }`. A Strike keeps order and levels and
  starts a new round (`gone`, `part`, `last`, `push` reset).
- API `T.march(s)` -> `{ open, next: id|null, part, list: [{ id, name, owned, gone, next, lvl, amt, text, nextText, cost: BN|null, max }] }`, where the
  `amt`/`text` of each are what it will do in the rest of this round as the order stands (one that has crossed: in a full round); `nextText` one level up. Actions `marchMove {id, to}` (0-based place among six),
  `marchUp {id}`, both with costs/cans/infos. Event `march {id, next}` at a crossing (id: who crossed).

### Hour VII. The Ninth Gear
Too large for the Idol, so it hangs in the tower. **It is not in `BAL.GEARS`** and not in `s.trains`: the eight gears, their rows, layout, auto-buyers and
every "all 8 gears" text stay as they are, and nothing before Hour VII can notice it.
- **It never resets**: not at an Awaken, a Strike, a Dream or a Peal, and it has no level cap. Every other gear starts over each minute; this one remembers.
- Level 1 comes with the Hour. More levels cost Ticks held: `log10 cost(lvl -> lvl+1) = NINTH_COST[0] + [1] x lvl + [2] x lvl^2` (p: chosen so that Hour VII
  opens with 2 or 3 levels in reach and later ones need deeper climbs; the growing step rules out a runaway).
- It turns `lvl x NINTH_SPEED x M.ninth` times a second (p), away too, and remembers every turn. All eight gears run `(1 + turns)^NINTH_POW` times as fast (p). It should be worth
  about 20 more zeros on a climb within its first half hour and 40 to 60 by Hour VIII.
- It buys itself levels as soon as the Ticks are there (`tower.ninth.on`, true; no automation when `M.noAuto`), and by hand with a button. So the Pendulum's Long, which goes deepest, now
  has a use of its own.
- `gearLimit` below 8 (Small, the Dream of the Small) stops it: it neither turns nor drives, and its row says so.
- State `tower.ninth = { lvl: 0, turns: BN, on: true }`. API `T.ninth(s)` -> `{ open, lvl, turns, rate (turns/s), x: BN, cost: BN, can, on, stopped }`. Actions `ninth {}` (one level),
  `ninthSet {on}`. Event `buy { k: 'ninth', n: 1, auto? }`. A new mod `ninth` (nmul, 1).

### Hour VIII. Deeper Dreams
Every Dream opens again with the same rule and a farther goal. Clearing it once gives a reward for the tower, for good.

| Dream | reward | eff |
|---|---|---|
| One Hand | Swings are 15% wider | `arc` 1.15 |
| Silence | Quarter Bells count x8 instead of x5 | `quarter` +3 |
| Stillness | Tower wheels grow twice as fast | `turn` 2 |
| Small | The Ninth Gear turns 3 times as fast | `ninth` 3 |
| Fog | Complications work 25% stronger | in `T.strength` |
| Lead | Sparks x5 | `sparks` 5 |
| Rust | Ticks get 4% more zeros, like an Hour | `tickPow` 1.04 |
| Waking | Strikes pay twice the Chimes | in `T.chimeGain` |

- `BAL.DREAMS[].deep = { goalE, reward, eff }`. State `dreams.deep = {}` (cleared, like `done`), `dreams.deeper = false` (the Dream underway is the deeper one). `done` is never cleared, so Lucid, Sparks x2 a Dream
  and all first rewards stay. No second Sparks x2. All tiers are open.
- `startState` offers a cleared Dream again when `T.deepOpen(s)` (Hour VIII struck) and `deep[id]` is not set. `I.challenge.active(s)` gains `deep: bool, goalE, reward`; every reader of the goal of a
  RUNNING challenge uses those, never `def.goalE`. Event `challenge { ..., deep: true }`. Entry, exit and clear wipe exactly as a Dream does now. `dreams.aw`/`dreams.at` are left alone by a deeper clear.
- Goals (p) are measured with the bot for a player who has just struck Hour VIII: the first within 3 to 5 minutes, the hardest within about 40, each reachable with some pair of Complications. The Ninth Gear keeps growing, so none can be a wall for good.
- With Hour IX unbuilt, the strip says "Hour IX is still being built" and points at the deeper Dreams while any is left.

### The standing goal (`T.goal`)
In a Dream once Lucid: that Dream, its Ticks against its goal. After the last built Hour: the deeper Dreams, "3 of 8", `at: 'dreams'` -> Menagerie; then the built line.

### Screen
- **Where to look.** Each Strike leads to its new thing: V the Complications section, VI the Procession, VII the Ninth Gear, all on the Clocktower tab; VIII the Menagerie's Dreams, which get a dot and a line on the Clocktower tab that goes there.
- **Every row says what it does in numbers**, now and after the purchase on offer, like the wheel rows. Never a bare "x1". Plain words; no em dashes.
- **The Procession**: six rows in marching order, the next one marked, each with its figure, what it does ("Strokes x5"), a pair of buttons to move it earlier or later, and Train with its price and what changes. The figure of the next
  creature also stands at the rim of the dial on the stage, and crosses at a swing. Reduced motion: it changes place without crossing.
- **The Ninth Gear** on the stage: one large slow wheel behind the dial, or between the Idol and the clock, turning at a pace that rises with its level; absent before Hour VII. On the tab: level, turns made, "all gears run x12 as fast", the price as Ticks, and the switch.
- **Deeper Dreams**: the same eight cards, each with its second goal and reward once Hour VIII has struck, "Cleared" first goal kept visible, and a second mark on the moon when done.
- Texts that said Hour V is being built, or that a Peal's bonus waits for Hour V, now say what is true.

### Pacing player
The bot past Hour IV: mounts the best pair, buys upgrades, then training; rings a few Peals; orders the Procession for growth early and for Strokes late; and after Hour VIII clears deeper Dreams. PACING.md also records: a player
who leaves the default order alone, one who never upgrades, the lazy player, all six pairs of Complications, and the swapper who changes both slots just before each swing.

### Files
core: 02 (all but the numbers later), 03, 04, 05, 07, 08, 10, test-tower/-save/-endgame. panel: 36b-tower, 31-shell, 35-menagerie. stage: 22-dial, 23-towerstage, 21-fx, 11-audio, tower-shots, dial-harness.
guide: 38-guide-content, test-guide, 97-analytics, EVENTS.md, README, CHANGELOG, BACKLOG. pacing: the (p) numbers in 02, bot, test-balance, balance.json, PACING.md, ci.yml.
