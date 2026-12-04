# Changelog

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
