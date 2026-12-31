# Changelog

## v0.5.0 (unreleased)

### Added

- **The Clocktower.** Being Lucid now opens a new layer on its own tab; a save that is already Lucid finds it open. Each
  Awaken is one swing of the tower's pendulum, and Sparks buy five wheels that turn swings into Strokes. Enough Strokes
  lets you strike the Hour, which gives up your held Sparks and wheels for Chimes and a new rule. Creatures are always kept.
- **The clock takes the stage.** On the Clocktower tab the dial, its wheels and the Idol replace the gears above. The big number
  becomes Strokes a minute, a gauge winds up to the next swing, and a faint hand shows where that swing would land. Tap a
  wheel to buy it. Until the Pendulum runs, Awaken is on this tab too, with a countdown to the
  swing's next step (×1, ×2, ×3).
- **The opening is a scene.** The dial rises when you become Lucid, and it ends on the new tab.
- **Every Hour struck speeds the Idol up for good:** each one gives your Ticks 4% more zeros, so later climbs go higher and
  swings grow with them.
- **A new wheel is felt at once:** every wheel behind the first starts at ×2, so installing one doubles how fast the wheel
  it drives grows.
- **Each wheel says what it does:** its row shows what a swing gets from it now, and what it would get after the purchase.
- **Hour I, the Pendulum:** the tower can Awaken by itself, at one of three lengths.
- **Hour II, the first Complication slot:** four mechanisms bought with Chimes. Swap them whenever you like; wear-in is
  never lost.
- **Chimes upgrade the Complications you own,** up to five levels each and for good. The button says what the next level changes.
- **Complications run on the dial:** each one is a small moving dial in the open centre, and its rim brightens as it wears in. Tap one
  to go to its slot.
- **The wheels beside the dial turn like the Mechanism,** driven by the Idol: faster the higher it climbs and the nearer the swing. They no
  longer carry their levels, which are in the list below and show for a moment after a purchase.
- **Hour III, Quarter Bells:** every fourth swing counts ×5, reckoned on the average width of the four.
- **Hour IV, Change Ringing:** pick two or more rules and ring a Peal. The score is the number of changes times the zeros in your Ticks.
  Each change keeps its own best score, and all nine bests raise the Chimes of later Strikes, so harsh changes are worth ringing too.
- **Hour V, a second Complication slot:** two work at once. Each one you own has a button for each slot, and swapping is still free.
- **Hour VI, the Procession:** your creatures cross the dial, one a swing, in an order you set and can change at any time. The Beetle makes the
  wheels grow faster, the Fox pays more Sparks, the Hare widens the swing, the Whale adds Strokes, the Moth strengthens the next one, and
  the Owl repeats the one before it. Each crosses once a round, and a crossing takes one full width of swing, so quick Awakens share
  one. What the Beetle and the Whale add goes by how wide your swings usually are. Chimes train a creature, five levels each and for good. The next to cross waits at the rim of the dial.
- **Hour VII, the Ninth Gear:** one more gear, too large for the Idol, hangs in the tower. Every turn it makes speeds up all eight gears, and nothing
  takes its turns or its levels back: no Awaken, Strike, Dream or Peal. Levels cost Ticks, and it buys them by itself unless you switch that
  off. It turns while the game is closed. Where a rule stops some of the eight gears, it stands still.
  Its edge shows behind the dial.
- **Hour VIII, deeper Dreams:** every Dream opens again with the same rule and a farther goal. Clearing one gives one more reward, for good:
  wider swings, Quarter Bells at ×8, faster tower wheels, a faster Ninth Gear, stronger Complications, more Sparks, more
  zeros on your Ticks, or twice the Chimes. The first rewards and Lucid stay. You cannot Awaken inside a Dream once Lucid, as that would wipe the climb.
- **Strokes past the mark add to a Strike's Chimes up to ×4,** and no further. The tab says when an Hour pays its most.
- **The tower swings while the game is closed,** as usual for the first five minutes and then a quarter as often, each swing like your last one
  before you left. Until now it depended on how strong the climb was: a few swings a night, or nearly all of them. The card on
  your return says how many there were and the Strokes they made. Wheels and Strikes wait for you.
- **The Pendulum says what holds it up:** a missing Fox, an auto-buyer switched off, or a climb that is still under the limit long after its time.
- **Guide:** "What are Strokes, and do they make anything faster?" opens from the ? on the Clocktower tab. Topics for each of the
  above open as their Hours strike, and the topics that said nothing lies past Lucid are corrected.
- **Skip build scenes.** Once the Clocktower is open, a switch under the figure on the Automaton tab, and in Settings, puts
  body parts in at once, with no scene. It stays as you set it through every reset.

### Changed

- **Vertebrae light one at a time, at marks that never move.** Sixteen used to light with the Spine, and the last seven asked for 2.5 more
  orders of magnitude for every Awaken made, which the Clocktower's Awaken a minute sent out of reach (1e322 after 125). Now one lights with
  the Spine, the next about ten minutes later, and so on, with the last about an hour before the first Awaken. Their order has changed so
  that each helps when it comes. By hand, the first Awaken comes about half an hour later than before, and Lucid about five hours sooner.
  No save loses a Vertebra it has lit.
- **The Hours ask for more Strokes** (4e5, 8e6, 8e8 and 7e11), because the new Vertebrae make each swing larger. They take as long as before.
- **The Beetle also buys Heart Chambers,** always the cheapest next level, with Pulse. Its switch is in the Workshop, on to begin with.
- **Once Lucid with every part built, auto-Overhaul measures against the whole climb,** not the Blueprints in hand. The Moth keeps
  the purse empty, so it used to Overhaul about once a second and hold the climb back by some 40 zeros.
- **The Moth stops feeding the Lungs once they sustain ×10 warp,** where more Steam buys almost nothing.
- **Once Lucid, a climb that runs itself is quiet.** Overhauls, Tempers and rebuilt parts made by the automation no longer
  play a scene or a sound, and new Lungs speeds no longer send a message. What you do by hand looks and sounds as before.

### Not built yet

- **Hours I to VIII are built.** Hours IX to XII are engraved on the dial and are still being built; after the eighth
  Strike the dial says so.

## v0.4.10 — 2026-12-29

### Added

- **A description for search results and shared links.** Search engines and link previews now say what the game is. Nothing in
  the game itself changes.

## v0.4.9 — 2026-12-28

### Added

- **Anonymous play statistics on the live site.** It counts visits, time on screen and a short list of milestones (first Rewind,
  body parts, Journeys, Dreams, Lucid) in the owner's own Umami, with no cookies. Settings says so. The saved single file and
  staging send nothing. `EVENTS.md` has the full list.

## v0.4.8 — 2026-12-27

### Fixed

- **An imported save shows at once.** The save was stored, but the old game stayed on screen, frozen, until the page was
  reloaded by hand.

## v0.4.7 — 2026-12-27

### Fixed

- **The Moth leaves something for the next body part again.** Since v0.4.5 it spent every Blueprint on gears, so the next part,
  the Head above all, was a long time coming: Lucid slipped from about 31.5 hours to 39 to 40 for an attentive player. While a
  part is still unbuilt, the Moth now buys a level only when it holds that price once for each gear it feeds. Once the body is
  complete it spends as freely as before.

## v0.4.6 — 2026-12-23

### Changed

- **The game is called Clockwork Idol.** The header reads "Clockwork" in small capitals above "Idol", taking no more room
  than the old one-word mark. The browser tab, the installed app's name, Settings ("Install Clockwork Idol", the credits) and
  the save-code messages say Clockwork Idol too. Saves are untouched: the web address, the save slot and save codes
  (`IDOL1:`) stay as they were, so nothing needs exporting.

## v0.4.5 — 2026-12-21

### Fixed

- **The Moth no longer sits on a pile of Blueprints.** With bulk buying it used to split its budget evenly across every gear it
  feeds, and a gear could spend only its share. On a train whose gears cost about the same, such as the Head, every share fell
  short of one level, so it held several times a level's price before buying anything (one save held 1.48e13 Blueprints with
  every Head level priced 4.3e12 or more, and bought nothing). It now buys the cheapest next level among the gears it feeds,
  again and again, until nothing more fits: it spends nearly everything each pass and keeps the gears level with each other.

## v0.4.4 — 2026-12-13

### Changed

- **The late Dreams no longer fall in one evening.** Once the Beetle arrived, the last five Dreams used to clear in under two
  hours, some in seconds. They now have a rhythm: two real climbs first, then a run of quick payoffs into Lucid.
  - **Longer:** the Dream of the Small now asks for 1e110 Ticks (was 1e90), a climb of about an hour and a quarter. The Dream of
    Fog asks for 1e77 (1e67), about 10 minutes instead of 7. The Dream of Rust asks for 1e217 (1e215). The Dream of Waking asks for
    1e166 (1e150): a short last push of a few minutes instead of under one, so the final Dream is a moment, not a skipped screen.
  - **Quicker:** the Dream of Stillness asks for 3.16e100 Ticks (was 1e104), about an hour instead of over two.
  - **The Fox now costs 30 Sparks** (was 25). Bought one Awaken later, it no longer makes the Dream of Lead pass in half a minute;
    Lead now takes about 11.
- Lucid comes at about the same time overall (about 31 to 32 hours for an attentive player), but the stretch from the third Awaken
  to Lucid is spread over about four and a half hours instead of being crammed into the end, and Awakenings are at least about 20
  minutes apart.
- A Dream goal that is not a whole power of ten is written as a number (3.16e100 Ticks) on its card.
- **The two sealed doors in the Menagerie say what they are.** The Clocktower used to say "Requires 1e1000 Ticks", which read
  as a goal, but nothing is built behind it yet. Both it and the Orrery now say "Locked, for now…" and that what lies beyond
  is a future expansion. The Guide says the same.

### Known issues

- If you start the next Dream straight after each clear, Stillness and Rust can each still take over two hours, because you enter
  them with few creatures. That needs a different fix than the goals.

## v0.4.3 — 2026-12-12

### Changed

- **Rewinds no longer freeze the screen.** Late in the game, when a Rewind drops the gears back to Brass and the
  auto-buyers Temper them up again, the game used to stop for about a second at every Rewind, and stutter through the
  climb. It now keeps moving. Nothing about the Rewind itself, what it pays or how fast the gears come back has changed,
  and the picture is the same.
- **The Mechanism list is lighter while it sits open.** Its moving highlights (the sheen on progress bars, the glint on
  Star-Iron tags, the pulse on the hint over the gears) used to make the browser redraw whole cards many times a
  second. They now move without that redrawing, which should mean less heat and battery use on a phone.
- The hint pill over the gears has a plain dark fill in place of a blurred one. It reads the same, and the gears
  behind it no longer have to be blurred again on every frame.
- When the browser will not copy a save code, the code now stays selected in the Export sheet, ready to copy by
  hand.

### Under the hood

- A gear's new metal is drawn in the background over several frames while the gear keeps showing its last metal, at
  most a moment longer. A metal the gear only passes through during a cascade is not drawn at all. Six Rewinds used
  to draw about 190 gear pictures; they now draw one or two.
- Gear pictures are reused instead of thrown away and re-made: about 2 megapixels of canvas are created in six
  Rewinds where it was about 90.
- When the game changes its drawing resolution to suit the device, it prepares the new pictures first and switches
  when they are ready, instead of rebuilding the whole stage inside one frame.
- The Mechanism list stops the animations of rows scrolled out of view, reads layout far less often after a Rewind,
  and keeps its animated pieces on small layers of their own.
- Effects fill less of the screen per frame for the same picture.
- **Performance lab.** The dev panel (tap the title seven times) has a Performance lab: it records 15 seconds of
  play with the panel closed and reports frame times, and can switch single layers of the picture off to see what
  each costs. It does nothing until it is used. `tools/perf2-bench.js` is the matching benchmark for a desktop.
- Measured in headless Chromium at phone size, not yet on a phone's own graphics chip.

## v0.4.2 — 2026-12-11

### Changed

- **Short absences no longer open the "While you were away" card.** Coming back after less than five minutes (switching
  apps and back) now shows one passing line, for example "Away 45s: +1.2e30 Ticks", with any Rewinds and Overhauls the
  automation made. The full card still appears after five minutes or more. What is earned while away is unchanged.

## v0.4.1 — 2026-12-11

### New

- **A Guide, under More → Guide.** It explains how the game works and what the numbers on your screen mean, one short
  topic at a time: what Multiplier, Speed and Teeth do to your gains, how teeth and Multipliers grow and why a gear is
  still locked, what a level and the four Movements buy, what the floating numbers and the "+%" on buttons mean,
  Overwind and the Golden Cog, why a Temper shows a minus, how Ticks become Cogs, the Workshop and its auto-buyers, how
  Blueprints are paid, where the auto-Overhaul rule lives, what the body parts and their resources do, what time warp
  costs, Awaken, the creatures, Dreams, what happens while the game is closed, and how to read the Next strip and big
  numbers.
- **It uses your own numbers.** Each topic ends with a "Right now, for you" card worked out from your game as it
  stands: your Heart Gear's turns per second split into level, teeth, Oil and other bonuses; what each Temper plate
  would read and why; what a Rewind or an Overhaul would pay now and what the next run starts with; what the Moth is free
  to spend. The figures follow the game while the topic is open.
- **It never says what to buy.** It explains how things work and what a choice does, and leaves the choosing to you.
- **"?" buttons** on the Rewind card in the Workshop, the Overhaul card in the Automaton and the Time Warp card in the
  Lungs open the matching topic over the screen you are on; Back returns you there.
- **Later topics open as you reach them.** A topic about a place you have not reached yet is listed only by a plain
  name ("The Workshop", "Body parts") at the foot of the Guide, with a line saying when it opens. A dot marks topics that
  are new to you.

### Changed

- The Masterworks card now gives the real price step of each level (×1.00M), not "a thousandfold".

## v0.4 — 2026-12-09

### New

- **idol can be installed as an app.** On Android, open idol.joshgister.com in Chrome and choose "Install app" or
  "Add to Home screen" from the browser's menu, or use the new Install button under More → Settings → App. It gets its
  own icon (a brass gear on the workbench), opens full screen without the browser's bars, and stays in portrait.
- **It plays with no connection.** Once it has loaded on a device, the game opens and runs offline; a new release is
  picked up the next time it opens with a connection.

- **The Back button and the back swipe go up one layer.** From a body part's screen (the Lungs, say) Back returns to the
  Automaton; from the Automaton, Workshop, Menagerie or More it returns to the Mechanism; with a sheet open it closes the
  sheet. Only from the Mechanism with nothing open does Back leave the game. It works the same in the browser and in the
  installed app.

### Changed

- **The Moth can be directed.** Its train auto-buyer used to spend every Blueprint you held on every body train's gears,
  including trains that give little back, with nothing left for the next part. Now:
  - **A switch per train.** On the Train auto-buyer row in the Workshop, and on each part's own screen, choose which
    trains the Moth buys for. A train switched off is left alone.
  - **"Keep the next part's cost in hand".** With this on, the Moth only spends Blueprints beyond what the next part
    costs, so it can never delay a part. It is off by default: with it on, the trains get nothing while you save, and
    a player who never buys train gears by hand falls far behind.
  - The row says what the Moth is free to spend and what is being kept.
  If you already own the Moth, the game tells you once. Nothing changes until you flip a switch.

The installed app uses the same save as the browser on that device. The game itself is still one self-contained HTML
file; the app manifest, icons and a small service worker sit beside it on the server.

## v0.3.4 — 2026-12-08

### Changed

- **The Overhaul card says what a payout is.** Blueprints are not earned over time: an Overhaul pays one lump sum, set by
  the Ticks of the run. The card now reads "Overhaul now: +50.6M Blueprints, paid at once." The per-minute figure under it
  ("That is 872K per minute of this run · best this run 1.91M/min") is that lump divided by the run's length, so once the
  run's Ticks stop growing fast it only falls. When it has fallen below 80% of the run's best, the card says so: "This run
  is past its best pace (46% of best)." The growth line says how far the Ticks must grow for a 10% bigger payout.
- **Auto-Overhaul's default mode is now called Pace.** The modes read Pace · Gain × · Seconds, and the Workshop row
  explains all three, the chosen one lit. The Pace rule fires when an Overhaul would finish the next part or pay twice the
  Blueprints you hold, or, after 2 minutes, when Blueprints/min drops below 80% of the run's best.
- **The readout shows what the rule would do even when it is switched off.** One line per trigger, with live numbers and
  the met ones ticked: "Off. It would Overhaul now: the pace is below 80%." The mode explanations and the readout now
  sit directly under the mode buttons, so on a small phone the Pace rule is on the first screen.

No balance or rule change: auto-Overhaul fires exactly when it did. Saves are unaffected.

## v0.3.3 — 2026-12-07

### Fixed

- **An automatic Rewind or Overhaul no longer cuts an Overwind short.** An Overwind's burst of speed is often what pushes
  the gain over an automatic reset's trigger, and any reset ends the Overwind, so it looked as though finishing an
  Overwind reset the mechanism, and sometimes most of the Overwind was thrown away (in one test, 13.8 of its 15 seconds).
  Automatic resets now wait while an Overwind is running and fire the moment it ends, if their condition still holds.
  The auto-Overhaul readout says "Ready to Overhaul. Waiting for the Overwind to finish."
- The best Blueprints-per-minute of a run, which the auto-Overhaul pace rule compares against, is no longer set during an
  Overwind.

A Rewind or Overhaul you make by hand still goes through at any time. Pacing is unchanged for the attentive player
(first Awaken 12:35 on the reference seed, as before).

## v0.3.2 — 2026-12-07

### Changed

- **Vertebrae light on Blueprints earned, not on how often you Overhaul.** A beta tester lit seventeen Vertebrae in a
  couple of minutes by tapping Overhaul over and over: late in the game the button refills almost at once, and a tiny
  Overhaul counted the same as a big one. The Spine now measures the Blueprints earned in the current Awakening. A tiny
  Overhaul pays almost nothing, so spamming no longer helps; a strong run moves the column a long way.
  - The Spine screen shows "Blueprints earned" and each Vertebra's threshold in Blueprints.
  - The first fifteen thresholds sit below the Spine's own cost, so they still light the moment it is built; the next
    two follow shortly after.
  - The last seven Vertebrae ask for more in each later Awakening (2.5 orders of magnitude per Awaken already made).
    Later Awakenings are short and rich in Blueprints, and without this they lit all 24 at once and the last Dreams fell
    in minutes.

### Pacing (simulated attentive player, three seeds)

Unchanged through the first Awaken (12:24–12:35). Lucid at 30:53–31:20, as before. A player who leaves every automation
at its default reaches the Head at 19:09 and the first Awaken at 26:58 (was 22:14 and 34:29), because their Vertebrae
no longer depend on how many Overhauls the automation happens to make.

### Saves

Nobody loses a Vertebra. An existing save starts from the Blueprints it has earned, and never below the threshold of the
last Vertebra its Overhaul count had already lit.

## v0.3.1 — 2026-12-06

### Fixed

- **The list no longer moves under your finger while automation runs.** With auto-Temper and auto-Rewind on, gear rows
  were disappearing and coming back every few seconds, and rows changed height as a gear swapped between its Level-up
  button and its Temper plate. Now:
  - a gear row that has once been shown keeps its place for good, including right after a Rewind, when it shows as
    not yet rebuilt;
  - the Level-up button and the Temper plate share one fixed space, and the metal tag always sits on its own line under
    the gear's name;
  - the Rewind cards on the Mechanism and Workshop tabs, the Movement rows and the Overhaul card keep their height
    between runs;
  - the header keeps one height: the Ticks total and the "Next" line no longer nudge the stage and the list by a few
    pixels as their text changes.
- The Temper plate for a star rank reads "Temper → ★3" (the metal does not change), and its trade line no longer
  repeats the metal's name.

Measured with automation cycling (about 600 Tempers and 14 Rewinds in 15 seconds): no element of the Mechanism, Workshop
or Automaton tab changes height, at 360, 390 and 430 px wide. No gameplay or balance change.

## v0.3 — 2026-12-06

Automation that keeps going, a goal line that tells the truth, warp that holds itself, and Dreams you can read. And the bug where a
gear you had already opened locked again.

### Fixed

- **A gear you had opened could lock again.** Tempering a gear (or taking a star rank) drops it to level 5. If you had not bought the
  next gear yet, it went back to "Unlocks when Third Wheel reaches level 10", although the Third Wheel had been well past 10. Once a
  gear is open in a run, it now stays open. A reset still closes it, and a Temper kept through a Rewind (the Vertebra) counts only
  once the gear reaches level 10 again in the new run.
- **Auto-Overhaul could stop for hours.** Its default rule waited for an Overhaul to double the Blueprints you hold, which never
  happens while you save for a part.

### New

- **Auto-Overhaul "goal" rule**, the new default. It fires when an Overhaul finishes the next part, doubles the Blueprints you hold,
  or, after 2 minutes, when Blueprints/min falls below 80% of the run's best. The Workshop and the Overhaul card say live what it is
  waiting for, and warn in amber when the last Overhaul was far longer ago than usual. Timed Overhauls are at least 5 minutes apart.
- **The Governor**, a fourth Right Arm stage at 999 Reach. It holds time warp at what your Lungs sustain, lets you burst above that
  on Steam, and falls back when the tank runs dry. Switch it in the Lungs.
- **A warp chip** in the top bar (tap it to open the Lungs), a notice each time your Lungs sustain a faster warp, and the next notch
  on the Lungs screen.
- **The goal line** has one line of facts, a lighter bar for what this Overhaul would pay, and marks on the Blueprint scale (each
  third ×10). A part goal shows your best payout since the last part. The Overhaul card shows what the last 10 minutes of Overhauls
  paid and, when it is under a day, about how long the next part takes at that pace.
- **Dream tiers.** Two Dreams open after the first Awaken, four more at 2 cleared, the last two at 6 cleared. The menu is in that
  order.
- **Dream text says what it pays.** Each Dream you clear doubles the Sparks of every later Awaken. The Awaken card shows what an
  Awaken at the limit strikes. Right after a clear, the goal line points at the next Dream until you build a part.

### Changed

- The Right Arm's stages: Auto-Temper at 9 Reach, Auto-Rewind at 99, the Governor at 999, Auto-Overhaul at 9,999 (unchanged).
- **Balance.** The Spine costs 1.5e8 Blueprints (was 1e8). The Mind's Clarity costs 2e40 Thought (was 1e39). Dream goals: One Hand
  1e205 Ticks (was 1e170), Silence 1e77 (1e75), Stillness 1e104 (1e100), Lead 1e230 (1e215), Rust 1e215 (1e210).
- Small text: "You hold 1 Spark", an open Dream reads "Open" instead of "Waiting".

### Pacing

- **Attentive player** (simulated, three seeds): first Rewind about 8 minutes, first Overhaul 47–50 minutes, Lungs 1:16–1:19,
  Right Arm 2:19–2:29, Legs 3:55–4:00, Spine 6:08–6:14, Head 9:05–9:11, first Awaken 12:16–12:49. Lucid 30:46–31:41 with one Dream
  per Awakening, 27:41–28:32 when it starts two more Dreams after each clear.
- **Automated player** (every automation on at its default, one seed): first Rewind 14 minutes, first Overhaul 2:07, Right Arm
  5:27, Legs 9:40, Spine 15:42, Head 22:14, first Awaken 34:29. It does not reach Lucid in 80 hours. In v0.2 it never Awakened in
  35–50 hours.
- **Casual player** (one seed): Head 25:46, first Awaken 31:59.
- A player who leaves warp at ×2 now Awakens within about 3% of the attentive player, thanks to the Governor (v0.2: 27 hours
  against 12½).

### Known issues

- Starting more Dreams right after each clear reaches Lucid at about 28 hours, under the 30–45 hour target.
- The automated player never reaches Lucid: the menu and the goal line send it to the Dream of One Hand first, where all automation
  is off, and it does not clear it.
- For a casual or automated player, auto-Overhauls after the Right Arm can be 30–37 minutes apart while the run's pace is still
  rising. It is not a stall, but it is longer than the 15 minutes aimed for.
- The "at that pace" estimate is a straight line over a growing income, so it runs long; it is hidden past a day.
- A part's bar covers only the last three orders of magnitude of its price, so it is empty for the first part of each gap.
- Above 1e36 the suffix notation runs out, so one sentence can mix notations ("1.00e40 Ticks (now 2.26Sx)").
- The Lungs' "Burns" tile cuts off long numbers. Performance has only been measured in a headless browser, not on a phone.

### Saves

Saves from v0.2 load with nothing lost.

- **Auto-Overhaul:** a "gain ×2" setting (the old default) becomes the new goal rule, switched on or off as it was. If it was on
  and you have Auto-Overhaul, the game tells you once. Other settings are kept; a timed Overhaul under 5 minutes becomes 5 minutes.
- **The Governor** starts switched on. If you had warp off and already have the Governor, it switches warp on at what your Lungs
  sustain and tells you once. Switch it off in the Lungs.
- A gear you have Tempered in the current run keeps the next gear open.

## v0.2 — 2026-12-04

The biggest retune so far. An audit against a full simulated playthrough found that several things the
player earns stopped mattering long before the end of the game. This release gives each of them a lasting
use, and fixes the slowdown after a Rewind.

### New

- **Star ranks.** Once the Heart is built, a Star-Iron gear at its level cap can be Tempered again, without
  limit. The metal stays Star-Iron and gains a rank (★1, ★2, …). Each rank raises the cap by 10 and the
  gear's multiplier gain by 10%, at a much higher level cost. Auto-Temper takes ranks as they come.
- **Masterworks.** Three uncapped Workshop upgrades open when Tempered Mainspring reaches level 20:
  Drafting Table (Blueprints ×1.25 per level), Master Lathe (body trains ×1.15 faster per level) and
  Mainspring of Stars (Ticks ×1.5 per level). Cogs, and Rewinding for them, never run out of use.

### Changed

- **Grip** (Left Arm) now also multiplies cascade teeth, growing with the amount of Grip.
- **Reach** (Right Arm) now also multiplies Blueprints, the same way.
- **Miles** (Legs) give a much stronger gear-speed bonus, shown on the Legs screen.
- **Bell Cams:** every 75th level doubles all of them.
- **Fox:** instead of two effects other things already gave, Awaken and Overhaul now keep the Workshop,
  Masterworks and fitted auto-buyers.
- **Purchase previews name what they change.** Upgrades that do not move Ticks/s directly no longer print
  "+0% Ticks/s": the Chamber of Brass reads "+200% Cogs per Rewind", the Chamber of Memory and Ratchets
  read their multiplier gain.
- **Text corrected:** the Heart's Chambers are "lasting", not "permanent"; Windfall states its real
  duration with Gilded Luck; the Left Arm, Right Arm and Legs describe what they now do.
- **Balance.** Retuned from the first Overhaul onward. Right Arm, Legs, Spine and Head cost more Blueprints;
  Mind nodes cost more Thought; later Vertebrae need more Overhauls; Beetle, Owl and Fox prices changed;
  the Dream of One Hand rewards game speed ×1.5; the Dream of Waking's goal is 1e150 Ticks.

### Fixed

- **Slowdown after a Rewind.** Gear images are now prepared a little each frame in the background, and a
  gear keeps its previous metal for a moment (at most 150 ms) until the new one is ready. Drawing a screen
  of Star-Iron or fast-spinning gears costs less.
- The four-and-a-half-hour stretch after building the Head with nothing new to buy or unlock is gone.

### Pacing (simulated attentive player)

First Rewind about 8 minutes, first Overhaul 46–49 minutes, Head about 9 hours, first Awaken 12–13 hours,
Lucid about 31–34 hours. Sustained ×10 time warp now arrives in the first Awakening.

### Known issues

- Star ranks arrive in quick bursts after each reset when auto-Temper is on.
- A casual player reaches the Right Arm, Legs and Spine about a third later than before.
- Performance has only been measured in a headless browser, not on a phone.

### Saves

Saves from v0.1 load unchanged. Gears start at rank ★0 and the Masterworks at level 0.

## v0.1 — 2026-12-03

The first playable release: the eight-gear mechanism, Temper, Rewind and the Workshop, Overhaul and the
seven body parts with their trains, Journeys, Awaken, the Menagerie and Dreams, per-gear auto-buyers, time
warp priced by the Lungs, the standing "Next" goal, offline progress, save export and import.
