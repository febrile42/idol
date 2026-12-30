# Backlog

Known and not fixed. All from the review of the Clocktower (v0.5.0), measured on that build unless a line says otherwise.

## Clocktower: rules

- **One Complication slot can act as two** (`I.actions.compMount`, `plan`). The Tourbillon works during the climb, the Moonphase and the Fusee's width
  only at the Awaken, so swapping just before each swing and back collects both. Strokes a minute, 60 s swings, all worn in: Moonphase fixed 2965,
  Tourbillon fixed 2031, Tourbillon with Moonphase at the swing 3659, with the better of Moonphase or Fusee 3830 (x1.29 the best fixed one).
  Measured before the Bells and the moon went by width.
  *Fix:* weigh the swing-time effects by the share of the Awakening the Complication was mounted, or accept it and note it in PACING.md. No cost and
  no cooldown: swaps stay free (owner decision 2).
- **Offline swings stop scaling after a few minutes** (`src/10-save.js`: `api.offline`, `B.OFFLINE_STEPS`). Short, all creatures: 6 swings in 0.1 h, and
  5 for anything from 0.25 h to 8 h, against about 60 an hour live. A tab hidden for 15 minutes already loses most of its swings.
  *Owner decision.* If brought forward from the Night Watch: credit swings in closed form from the last automatic run (`pend.run`, `lastE`), at a
  reduced rate if wanted, rather than adding steps.

- **A wide swing timed for the growth creatures still gains a little** (`eased`, `src/08-tower.js`). From Hour VI to VIII, minutes: Short 338, Short with Long while
  the Beetle is next 308, for the Beetle and the Owl 299, Medium throughout 309. From Lucid the best of it is 2% ahead of Medium. *Fix:* none needed unless it grows.
- **The Ninth Gear stands at level 1 all through Hour VII for a player who buys no Workshop level**: their climbs reach 1e833 to 1e850, level 2 costs
  1e892. The tab now says how high the last climb got and that Workshop levels raise it. *Fix, if wanted:* a lower `NINTH_COST[0]`, and then new
  numbers for Hour VIII and the deeper goals.

## Clocktower: screen

- **With no Sparks the text asks for what cannot be done** (`T.goal`, `updateTop`), at Lucid and after each of the first three Strikes: "Buy the
  Escape Wheel below", "32 / 2.00K Sparks". The tab now says to Awaken for Sparks; the strip does not yet.
  *Fix:* while the wheel is out of reach, "Awaken for Sparks: +4.47K" in the strip and "Awaken for Sparks, then buy the Escape Wheel" on the tab, and
  send the strip to the Menagerie when Awaken is ready.
- **The tab is long for a small panel** (`src/36b-tower.js`, `.css`). At Hour III and 360x740 the panel is 210 px high and its content 2167: first wheel at
  643, Pendulum 1017, Complications 1329 (measured before the dial moved to the stage). *Fix:* the mounted Complication as a chip near the top that jumps down.
- **Back during the Strike scene** changes the tab underneath to the Mechanism while the scene plays, and the tab had no
  dot with 182 Chimes to spend (`src/99-main.js`). The new section is now shown at the next visit to the tab. *Fix:* Back skips the scene first.
- **The Guide list shows a locked group before Lucid** ("Further on / Opens as you play / 6 topics"), so the door is not the only change there
  (`src/38-guide-content.js`, `src/39-guide.js`). *Fix:* hide the tower topics until Lucid, or have the owner accept the group.

## The ending: Enlightenment (the owner's idea, 2026-12-27; a future to-do, after the galaxy)

- **The moment.** At the end of the galaxy scale comes a moment of enlightenment. The view pulls out to the whole universe and keeps going,
  until the universe is seen to be the first Heart cog of a new automaton. It is a scene, not another scale: nothing in it is played.
- **Congratulations, and a choice.** The player is back at the very beginning, one Heart cog, so the scene congratulates them and offers:
  1. **Begin again**: a fresh game from that Heart cog. A full reset, so it asks first.
  2. **Return**: back from enlightenment to the last stage they were playing, with nothing reset.
- **Still to decide:** whether a returned player can reach the moment again, and whether beginning again carries any mark of having finished.
