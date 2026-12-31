/* idol — BALANCE + CONTENT MANIFEST. The single source of every tunable number and every named item.
   Lane code must read values from here and never hard-code a balance number.
   Effects ("eff") are [modKey, fn(n, s)] pairs: n = owned level (1 for one-off items), s = state.
   fn returns a Number or BN. How each modKey combines is declared in MODS below. See CONTRACT.md §4. */
(function (I) {
  'use strict';
  var p = Math.pow;
  var B = {};

  B.STEP = 0.05;              // fixed sim step, seconds
  B.CAP_E = 308.2553;         // log10(1.8e308): Ticks hard cap until Lucid
  B.OFFLINE_HOURS = 8;
  B.AWAY_CARD_SECS = 300;     // absences shorter than this get a passing line instead of the full card
  B.OFFLINE_STEPS = 1200;     // max sim steps used for an offline catch-up

  /* ---------- cascade engine (shared by every train) ---------- */
  /* Pacing note: every per-gear factor (gain, speed, level) appears once per gear in the payout product, and speed also
     compounds down the cascade, so a x2 on gain is worth about x2^(8/MULT_POW) and a x2 on speed about x2^5.7 with all
     eight gears. Keep per-level effects small next to cost growth or a run snowballs; see PACING.md. */
  B.LVL_MULT = 1.01;          // each gear level multiplies that gear's multiplier
  B.TEETH_EXP = 0.4;          // speed factor from bonus teeth = (1 + teeth)^TEETH_EXP
  B.TEETH_PER_REV = 0.007;    // teeth added to gear N-1 per revolution of gear N (small: a new gear's cascade spins up over a minute, not a second)
  B.MULT_POW = 3;             // every revolution adds to the gear's own multiplier, with diminishing returns: mult^MULT_POW += MULT_POW * gain * revs
  B.UNLOCK_LVL = 10;          // main: next gear unlocks when outermost owned gear reaches this
  B.TRAIN_UNLOCK_LVL = 3;     // body trains: gear k unlocks when gear k-1 reaches this
  B.BASE_CAP = 25;            // main gear level cap before Temper
  B.TEMPER_CAP_ADD = 10;
  B.TEMPER_DROP = 5;          // level after a Temper
  B.TEMPER_GAIN = 10;         // multiplier-gain factor per temper tier
  B.TEMPER_COST_MUL = 200;    // gear cost multiplier per temper tier
  B.MAX_TEMPER = 4;
  /* Star ranks: a Star-Iron main gear at its cap can be Tempered again, without limit, once the Heart is built.
     Each rank follows the Temper rule: level -> TEMPER_DROP, cap +TEMPER_CAP_ADD, gain x STAR_GAIN, level cost x STAR_COST_MUL. */
  B.STAR_GAIN = 1.1;
  B.STAR_COST_MUL = 1e8;
  B.METALS = ['Brass', 'Steel', 'Cobalt', 'Titanium', 'Star-Iron'];

  /* main spiral: index 0 is the Heart Gear. speed (rev/s) = baseSpeed * lvl * (1+teeth)^TEETH_EXP * mods */
  B.GEARS = [
    { name: 'Heart Gear',    teeth: 12, baseSpeed: 1,      baseCost: 10,    growth: 1.15, baseGain: 0.0006 },
    { name: 'Second Wheel',  teeth: 16, baseSpeed: 0.5,    baseCost: 50,    growth: 1.21, baseGain: 0.00085 },
    { name: 'Third Wheel',   teeth: 20, baseSpeed: 0.25,   baseCost: 8e3,   growth: 1.22, baseGain: 0.0014 },
    { name: 'Centre Wheel',  teeth: 26, baseSpeed: 0.125,  baseCost: 6e7,   growth: 1.22, baseGain: 0.003 },
    { name: 'Great Wheel',   teeth: 32, baseSpeed: 0.0625, baseCost: 2e12,  growth: 1.23, baseGain: 0.01 },
    { name: 'Barrel Wheel',  teeth: 40, baseSpeed: 0.03,   baseCost: 2e20,  growth: 1.24, baseGain: 0.025 },
    { name: 'Crown Wheel',   teeth: 50, baseSpeed: 0.015,  baseCost: 1e28,  growth: 1.25, baseGain: 0.06 },
    { name: 'Sun Wheel',     teeth: 64, baseSpeed: 0.008,  baseCost: 1e36,  growth: 1.25, baseGain: 0.15 }
  ];

  B.PAWL_COST = 21;
  B.CRANK = { speed: 1.0, spinUp: 0.6, spinDown: 1.2 };   // hand-crank: Heart rev/s at full momentum; seconds to spin up/down
  B.OVERWIND = { hold: 2, mult: 3, dur: 10, cd: 60 };

  /* global upgrades (bought with Ticks, unlimited levels). cost = base * growth^level */
  B.BELL_OCTAVE = 75;         // every BELL_OCTAVE-th Bell Cam rings an octave higher: all of them x2 (payout term x 2^floor(level / BELL_OCTAVE))
  function ord(n) { var t = n % 100, u = n % 10; return n + ((t >= 11 && t <= 13) ? 'th' : u === 1 ? 'st' : u === 2 ? 'nd' : u === 3 ? 'rd' : 'th'); }
  B.GLOBALS = {
    bell:    { name: 'Bell Cam',   desc: 'Bonus Ticks on every Heart turn. Every ' + ord(B.BELL_OCTAVE) + ' Bell Cam rings an octave higher: all of them ×2', base: 40, growth: 2, per: 1 },     // base payout = 1 + level*per*M.bell*2^floor(level/BELL_OCTAVE)
    ratchet: { name: 'Ratchet',    desc: 'More multiplier gained per revolution',        base: 400,   growth: 100,  per: 1.25 },  // gain x per^level
    oil:     { name: 'Oil',        desc: 'Every gear spins faster',                      base: 400,   growth: 50,   per: 1.10 },  // speed x (per+M.oilBase)^level
    esc:     { name: 'Escapement', desc: 'A bigger payout from each revolution',         base: 2.8e4, growth: 1000, per: 2 }      // payout x per^level
  };
  B.GLOBAL_ORDER = ['bell', 'ratchet', 'oil', 'esc'];

  /* ---------- layer 1: Rewind -> Cogs -> Workshop ---------- */
  B.REWIND_AT = 1e10;         // ticks earned this Rewind. cogs = floor( sqrt(earned / REWIND_AT) * M.cogs )
  /* cost(level n -> n+1) = cost * growth^n. max = level cap (1 = one-off). */
  function pw(base, n) { return n <= 1000 ? p(base, n) : I.BN.pow10(n * Math.log10(base)); }   // base^n without Number overflow at huge n
  B.WORKSHOP = [
    { id: 'mainspring', name: 'Tempered Mainspring', desc: 'Ticks ×1.5 per level',                        cost: 1,     growth: 25,  max: 40,  eff: [['tick', function (n) { return p(1.5, n); }]] },
    { id: 'hand',       name: "Clockmaker's Hand",   desc: 'Auto-buyers work twice as fast',              cost: 1,     growth: 1,   max: 1,   eff: [['autoInt', function () { return 0.5; }]] },
    { id: 'wound',      name: 'Wound Tight',         desc: 'Start each Rewind with Ticks in the barrel',  cost: 6,     growth: 20,  max: 6,   eff: [['startTicks', function (n) { return p(10, 1 + 2 * n); }]] },
    { id: 'fineoil',    name: 'Fine Oil',            desc: 'All gears ×1.1 faster per level',             cost: 3,     growth: 20,  max: 25,  eff: [['speed', function (n) { return p(1.1, n); }]] },
    { id: 'jewels',     name: 'Jewel Bearings',      desc: 'Multiplier gain ×1.3 per level',              cost: 8,     growth: 15,  max: 25,  eff: [['gain', function (n) { return p(1.3, n); }]] },
    { id: 'finecut',    name: 'Fine-Cut Teeth',      desc: 'Cascade teeth ×1.3 per level',                cost: 15,    growth: 6,   max: 20,  eff: [['teeth', function (n) { return p(1.3, n); }]] },
    { id: 'apprentice', name: 'The Apprentice',      desc: 'Auto-buyers work twice as fast again',        cost: 30,    growth: 1,   max: 1,   eff: [['autoInt', function () { return 0.5; }]] },
    { id: 'twinbarrel', name: 'Twin Barrel',         desc: 'Overwind ×2 stronger and 5s longer',          cost: 60,    growth: 1,   max: 1,   eff: [['owPow', function () { return 2; }], ['owDur', function () { return 5; }]] },
    { id: 'cogmemory',  name: 'Cog Memory',          desc: 'Unspent Cogs multiply Ticks',                 cost: 5e3,   growth: 1,   max: 1,   eff: [['tick', function (n, s) { var l = 1 + s.res.cogs.l1p(); return l * l; }]] },
    { id: 'gilded',     name: 'Gilded Luck',         desc: 'Golden Cogs roll twice as often, buffs last twice as long', cost: 1e3,   growth: 1,   max: 1,   eff: [['goldFreq', function () { return 2; }], ['goldDur', function () { return 2; }]] },
    { id: 'annealing',  name: 'Annealing',           desc: 'Every gear level cap +5',                     cost: 3e4,   growth: 1,   max: 1,   eff: [['capAdd', function () { return 5; }]] },
    { id: 'compound',   name: 'Compound Interest',   desc: 'Cogs ×1.3 per level',                         cost: 50,    growth: 8,   max: 25,  eff: [['cogs', function (n) { return p(1.3, n); }]] }
  ];
  /* The Workshop's second act: repeatable, uncapped (max Infinity), same Cog currency and the same `workshop` action.
     Visible and buyable only once Tempered Mainspring is at level MASTERWORKS_AT. They fold into I.mods like WORKSHOP
     (skipped under noWorkshop) and reset / keep with the Workshop. Ids are unique across both lists. */
  B.MASTERWORKS_AT = 20;
  B.MASTERWORKS = [
    { id: 'drafting',   name: 'Drafting Table',     desc: 'Blueprints ×1.25 per level',   cost: 1e60, growth: 1e6, max: Infinity, eff: [['blueprints', function (n) { return pw(1.25, n); }]] },
    { id: 'lathe',      name: 'Master Lathe',       desc: 'Body trains ×1.15 faster per level', cost: 1e64, growth: 1e6, max: Infinity, eff: [['trainSpeed', function (n) { return pw(1.15, n); }]] },
    { id: 'starspring', name: 'Mainspring of Stars', desc: 'Ticks ×1.5 per level',        cost: 1e68, growth: 1e6, max: Infinity, eff: [['tick', function (n) { return pw(1.5, n); }]] }
  ];
  /* Per-item auto-buyers, bought with Cogs and switched on/off one by one (CONTRACT section 6). The Vertebrae's
     M.autoGears / M.autoGlobals mean "every one of these is installed for free". */
  /* prices: PACING.md "Per-item auto-buyers bought with Cogs" (only the Heart..Centre ladder and the globals bite) */
  B.AUTO_GEAR_COST = [1, 4, 15, 50, 150, 1e3, 1e4, 1e5];             // Cogs, index = main gear
  B.AUTO_GLOBAL_COST = { bell: 25, ratchet: 50, oil: 100, esc: 200 }; // Cogs, by global id
/* The Moth's train auto-buyer is directed, not budgeted: the player switches each train on or off (auto.trains.feed) and
     may have it keep the next part's cost in hand (auto.trains.reserve). MOTH_RESERVE is the default for that rule. */
  B.MOTH_RESERVE = false;     // off by default: with it on, a player who never buys train gears by hand starves the trains (the pacing bot did not reach Lucid in 70 h)
  B.AUTO_INTERVAL = 0.25;     // seconds between auto-buyer passes before Grip (x M.autoInt), floor = one sim step
  /* auto-Overhaul rule (CONTRACT section 6, "Auto-Overhaul"): the default 'goal' mode fires when the gain finishes the next part,
     pays AUTO_OH_DOUBLE x the Blueprints held, or, once the run is AUTO_OH_PACE_MIN s old, Blueprints/min has fallen below
     AUTO_OH_PACE_FRAC of this run's best. Time mode never goes under AUTO_OH_TIME_MIN s. The readout calls a wait "long" past
     AUTO_OH_LONG x the median of the last AUTO_OH_RUNS auto-Overhaul run lengths (needs AUTO_OH_USUAL_MIN of them). */
  B.AUTO_OH_DOUBLE = 2;
  B.AUTO_OH_PACE_MIN = 120;
  B.AUTO_OH_PACE_FRAC = 0.8;
  B.AUTO_OH_TIME_MIN = 300;
  B.AUTO_OH_LONG = 4;
  B.AUTO_OH_RUNS = 10;
  B.AUTO_OH_USUAL_MIN = 3;
  /* the standing goal strip and the Overhaul pace line (L.nextGoal, L.bpPace) */
  B.GOAL_BAR_ORDERS = 3;      // a Blueprint part bar spans the last 3 orders of magnitude below the price (each third is x10)
  B.GOAL_SUB_MAX = 56;        // the strip's sub line drops any clause that would pass this many characters
  B.PACE_WINDOW_SECS = 600;   // Blueprint pace is read over the last 10 minutes of play (if at least 2 Overhauls) ...
  B.PACE_LAST_N = 5;          // ... or else over the last 5 Overhauls
  B.OH_LOG_MAX = 20;          // Overhaul payouts remembered (stats.ohLog)
  B.PACE_ETA_MAX = 86400;    // the pace line gives no ETA past a day (a straight line over a growing income: it would read as a promise)

  /* ---------- layer 2: Overhaul -> Blueprints -> body parts ---------- */
  B.OVERHAUL_AT_E = 40;       // log10 ticks earned this Overhaul. blueprints = floor( 10^((log10(T)-40)/BP_DIV) * M.blueprints )
  B.BP_DIV = 30;
  /* fixed build order. cost in Blueprints. train = gears of that part's cascade train (bought with Blueprints). */
  B.PARTS = [
    { id: 'heart', name: 'Heart',     cost: 1,   res: 'pulse',   resName: 'Pulse',   blurb: 'Four Chambers, each a lasting multiplier.' },
    { id: 'lungs', name: 'Lungs',     cost: 3,   res: 'steam',   resName: 'Steam',   blurb: 'Bellows that breathe Steam for time warp, even while you are away.' },
    { id: 'larm',  name: 'Left Arm',  cost: 40,  res: 'grip',    resName: 'Grip',    blurb: 'A steadier Grip works the auto-buyers faster and bites more cascade teeth.' },
    { id: 'rarm',  name: 'Right Arm', cost: 600, res: 'reach',   resName: 'Reach',   blurb: 'Reach far enough and it Tempers, Rewinds and Overhauls for you, and draws more Blueprints.' },
    { id: 'legs',  name: 'Legs',      cost: 2e5, res: 'miles',   resName: 'Miles',   blurb: 'Walk the Miles to six Journeys; every Mile adds momentum to the gears.' },
    { id: 'spine', name: 'Spine',     cost: 1.5e8, res: null,      resName: null,      blurb: 'Twenty-four Vertebrae that remember through every reset.' },
    { id: 'head',  name: 'Head',      cost: 6e10, res: 'thought', resName: 'Thought', blurb: 'Tiny, frantic gears that think. Feed the Mind.' }
  ];
  function train(names, speed0, speedStep, cost0, costStep, growth) {
    return names.map(function (nm, k) {
      return { name: nm, teeth: 10 + k * 5, baseSpeed: speed0 * p(speedStep, k), baseCost: cost0 * p(costStep, k), growth: growth, baseGain: 0.02 * p(2.5, k) };
    });
  }
  /* train gear cost(level n -> n+1) = baseCost * growth^n Blueprints; no cap, no Temper */
  B.TRAINS = {
    heart: train(['Sinus Wheel', 'Atrial Wheel', 'Ventricle Wheel', 'Aortic Wheel'],                         0.5, 0.5, 1,   8,  1.6),
    lungs: train(['Reed Valve', 'Bellows Cam', 'Diaphragm Wheel', 'Windchest Wheel', 'Great Bellows'],       0.5, 0.5, 2,   8,  1.6),
    larm:  train(['Finger Pinion', 'Knuckle Wheel', 'Wrist Wheel', 'Elbow Wheel'],                           0.5, 0.5, 10,  10, 1.7),
    rarm:  train(['Finger Pinion', 'Knuckle Wheel', 'Wrist Wheel', 'Shoulder Wheel'],                        0.5, 0.5, 60,  10, 1.7),
    legs:  train(['Ankle Pinion', 'Heel Cam', 'Knee Wheel', 'Crank Wheel', 'Hip Wheel', 'Stride Wheel'],     0.5, 0.5, 800, 10, 1.8),
    head:  train(['Flicker Pinion', 'Whim Wheel', 'Notion Wheel', 'Memory Wheel', 'Reason Wheel', 'Dream Wheel'], 4, 0.6, 1e6, 12, 1.8)
  };

  /* Heart: Chambers bought with Pulse. cost = base * growth^level */
  B.CHAMBERS = [
    { name: 'Chamber of Ticks',  desc: 'Ticks ×3 per level',             base: 10,  growth: 10,  eff: [['tick',  function (n) { return p(3, n); }]] },
    { name: 'Chamber of Motion', desc: 'Gear speed ×1.5 per level',      base: 100, growth: 30,  eff: [['speed', function (n) { return p(1.5, n); }]] },
    { name: 'Chamber of Memory', desc: 'Multiplier gain ×2 per level',   base: 1e3, growth: 100, eff: [['gain',  function (n) { return p(2, n); }]] },
    { name: 'Chamber of Brass',  desc: 'Cogs ×3 per level',              base: 1e4, growth: 300, eff: [['cogs',  function (n) { return p(3, n); }]] }
  ];

  /* Lungs: Steam tank + time warp.
     Warp factor f burns WARP_DRAIN * WARP_DRAIN_GROWTH^(f-2) Steam per real second: every step faster costs
     WARP_DRAIN_GROWTH times the last, so growing the Lungs raises the warp they can sustain one notch at a time.
     The tank holds STEAM_CAP_SECS seconds of the Lungs' own breathing (never less than STEAM_CAP), times M.steamCap.
     Pacing: the Lungs' breathing grows ~24 orders of magnitude from building them to the first Awaken (cascade
     compounding, not purchases), so one notch is 3 of those orders: x2 just after the Lungs, x3-x4 by the Right
     Arm / Legs, x6-x7 at the Head, x10 in the second Awakening. See PACING.md "Time warp rework". */
  B.STEAM_CAP = 600;
  B.STEAM_CAP_SECS = 600;
  B.WARP_DRAIN = 1;
  B.WARP_DRAIN_GROWTH = 1000;
  B.WARP_MIN = 2; B.WARP_MAX = 10;

  /* Resource-derived, always-on effects. when(s) gates them. */
  B.DERIVED = [
    { id: 'lungsOffline', when: function (s) { return s.built >= 2; }, eff: [['offlineHrs', function () { return 4; }]] },
    { id: 'steamPressure', when: function (s) { return s.built >= 2; }, eff: [['tick', function (n, s) { var l = 1 + s.tot.steam.l1p(); return l * l; }]] },
    { id: 'gripSpeed', when: function (s) { return s.built >= 3; }, eff: [['autoInt', function (n, s) { return 1 / p(1 + s.res.grip.l1p(), 1.5); }]] },
    { id: 'gripBulk',  when: function (s) { return s.built >= 3 && s.res.grip.l1p() >= 3; }, eff: [['autoBulk', function () { return 1; }]] },
    { id: 'reachTemper',   when: function (s) { return s.built >= 4 && s.res.reach.l1p() >= B.REACH_AT[0]; }, eff: [['autoTemper', function () { return 1; }]] },
    { id: 'reachRewind',   when: function (s) { return s.built >= 4 && s.res.reach.l1p() >= B.REACH_AT[1]; }, eff: [['autoRewind', function () { return 1; }]] },
    { id: 'reachWarp',     when: function (s) { return s.built >= 4 && s.res.reach.l1p() >= B.REACH_AT[2]; }, eff: [['autoWarp', function () { return 1; }]] },
    { id: 'reachOverhaul', when: function (s) { return s.built >= 4 && s.res.reach.l1p() >= B.REACH_AT[3]; }, eff: [['autoOverhaul', function () { return 1; }]] },
    { id: 'gripTeeth', when: function (s) { return s.built >= 3; }, eff: [['teeth', function (n, s) { return p(1 + s.res.grip.l1p(), B.GRIP_TEETH_POW); }]] },
    { id: 'reachBlueprints', when: function (s) { return s.built >= 4; }, eff: [['blueprints', function (n, s) { return p(1 + s.res.reach.l1p(), B.REACH_BP_POW); }]] },
    { id: 'milesMomentum', when: function (s) { return s.built >= 5; }, eff: [['speed', function (n, s) { return p(1 + s.res.miles.l1p(), B.MILES_SPEED_POW); }]] }
  ];
  B.GRIP_TEETH_POW = 1;       // Left Arm: cascade teeth x (1 + log10(1 + Grip))^GRIP_TEETH_POW
  B.REACH_BP_POW = 1;         // Right Arm: Blueprints x (1 + log10(1 + Reach))^REACH_BP_POW
  B.MILES_SPEED_POW = 1.5;    // Legs: gear speed x (1 + log10(1 + Miles))^MILES_SPEED_POW
  B.REACH_AT = [1, 2, 3, 4];  // log10(1 + Reach) needed for auto-Temper, auto-Rewind, the Governor (holds time warp), auto-Overhaul (early: the Right Arm is the casual player's relief)
  B.REACH_NAMES = ['Auto-Temper', 'Auto-Rewind', 'Governor', 'Auto-Overhaul'];

  /* Legs: Journeys. atE = log10 Miles to unlock. goalE = log10 Ticks to reach inside the run. rules = mod overrides while active. */
  B.JOURNEYS = [
    { id: 'j1', name: 'The Silent Road',  rule: 'Bell Cams do nothing.',                 atE: 1,  goalE: 110, rules: [['noBell', 1]],                    reward: 'Bell Cams ring ×10 louder',            eff: [['bell', function () { return 10; }]] },
    { id: 'j2', name: 'The Long Climb',   rule: 'Every gear turns at half speed.',       atE: 4,  goalE: 114, rules: [['speedRule', 0.5]],               reward: 'All gears ×3 faster',                  eff: [['speed', function () { return 3; }]] },
    { id: 'j3', name: 'Four Wheels',      rule: 'Only the first 4 gears exist.',         atE: 5,  goalE: 90, rules: [['gearLimit', 4]],                 reward: 'Every gear level cap +5',              eff: [['capAdd', function () { return 5; }]] },
    { id: 'j4', name: 'Dry Bearings',     rule: 'No Oil. No Overwind.',                  atE: 7, goalE: 130, rules: [['noOil', 1], ['noOverwind', 1]],  reward: 'Oil is 3% stronger per level; Overwind ×2', eff: [['oilBase', function () { return 0.03; }], ['owPow', function () { return 2; }]] },
    { id: 'j5', name: 'Loose Teeth',      rule: 'Gears add no teeth to each other.',     atE: 9, goalE: 130, rules: [['noTeeth', 1]],                   reward: 'Cascade teeth ×10',                    eff: [['teeth', function () { return 10; }]] },
    { id: 'j6', name: 'Barehanded',       rule: 'No Workshop. No auto-buyers.',          atE: 10, goalE: 128, rules: [['noWorkshop', 1], ['noAuto', 1]], reward: 'Cogs ×100; auto-buyers twice as fast', eff: [['cogs', function () { return 100; }], ['autoInt', function () { return 0.5; }]] }
  ];

  /* Spine: Vertebrae light on Blueprints earned in this Awakening, spent or not, once the Spine is built: Vertebra k is lit when
     log10(1 + tot.blueprintsAw) >= atE. The marks never move. The first lights with the Spine itself; the rest come one at a time,
     through the first Awakening (PACING.md "The Vertebrae, one at a time"), and the last is for the Clocktower.
     The order matters as much as the marks: metal kept through a Rewind before any gear levels are kept stalled a run for 30 hours.
     was (its place before v0.5) and atOh (the Overhauls it took before v0.3.2) only tell 10-save what an older save had lit. */
  B.VERTEBRAE = [
    { at: 1e8   , was:  1, atOh:    4, desc: 'Every gear auto-buyer is installed',            eff: [['autoGears', function () { return 1; }]] },
    { at: 5e8   , was: 14, atOh:  120, desc: 'All gears ×10 faster',                           eff: [['speed', function () { return 10; }]] },
    { at: 6e8   , was:  6, atOh:   25, desc: 'Ticks ×100',                                     eff: [['tick', function () { return 100; }]] },
    { at: 7.5e8 , was:  3, atOh:   12, desc: 'Every global auto-buyer is installed',          eff: [['autoGlobals', function () { return 1; }]] },
    { at: 9e8   , was: 16, atOh:  160, desc: 'Blueprints ×2',                                  eff: [['blueprints', function () { return 2; }]] },
    { at: 1.2e9 , was: 10, atOh:   60, desc: 'Overhaul keeps the Workshop',                    eff: [['keepWorkshop', function () { return 1; }]] },
    { at: 1.6e9 , was: 11, atOh:   70, desc: 'Cogs ×10',                                       eff: [['cogs', function () { return 10; }]] },
    { at: 2e9   , was:  8, atOh:   40, desc: 'Rewind keeps gear levels up to 10',              eff: [['keepLvl', function () { return 10; }]] },
    { at: 3e9   , was:  4, atOh:   16, desc: 'Rewind keeps your global upgrades',              eff: [['keepGlobals', function () { return 1; }]] },
    { at: 4e9   , was:  2, atOh:    8, desc: 'Begin every run with 2 gears at level 10',       eff: [['startGears', function () { return 2; }]] },
    { at: 5e9   , was: 13, atOh:  100, desc: 'Rewind keeps gear levels up to 25',              eff: [['keepLvl', function () { return 25; }]] },
    { at: 6.5e9 , was: 15, atOh:  140, desc: 'Auto-buyers buy in bulk',                        eff: [['autoBulk', function () { return 1; }]] },
    { at: 9e9   , was:  5, atOh:   20, desc: 'Begin every run with 4 gears at level 10',       eff: [['startGears', function () { return 4; }]] },
    { at: 1.3e10, was: 17, atOh:  200, desc: 'Rewind keeps gear levels up to 45',              eff: [['keepLvl', function () { return 45; }]] },
    { at: 2e10  , was:  9, atOh:   50, desc: 'Begin every run with 6 gears at level 10',       eff: [['startGears', function () { return 6; }]] },
    { at: 3e10  , was:  7, atOh:   30, desc: 'Rewind keeps Tempered metal',                    eff: [['keepTemper', function () { return 1; }]] },
    { at: 5e10  , was: 18, atOh:  480, desc: 'Multiplier gain ×100',                           eff: [['gain', function () { return 100; }]] },
    { at: 1e11  , was: 12, atOh:   80, desc: 'Begin every run with all 8 gears at level 10',   eff: [['startGears', function () { return 8; }]] },
    { at: 2e11  , was: 19, atOh:  560, desc: 'Begin every Overhaul with 1e6 Cogs',             eff: [['startCogs', function () { return 1e6; }]] },
    { at: 4e11  , was: 20, atOh:  640, desc: 'Body trains ×3 faster',                          eff: [['trainSpeed', function () { return 3; }]] },
    { at: 1.2e12, was: 22, atOh:  800, desc: 'Blueprints ×3',                                  eff: [['blueprints', function () { return 3; }]] },
    { at: 5e12  , was: 23, atOh:  900, desc: 'Ticks ×1e3',                                     eff: [['tick', function () { return 1e3; }]] },
    { at: 1e14  , was: 21, atOh:  720, desc: 'Rewind keeps every gear level',                  eff: [['keepLvl', function () { return 999; }]] },
    { at: 1.5e14, was: 24, atOh: 1000, desc: 'The whole mechanism runs ×1.5 faster',           eff: [['gameSpeed', function () { return 1.5; }]] }
  ];
  B.VERTEBRAE.forEach(function (v) { v.atE = Math.log10(v.at); });
  /* v0.3.2 to v0.4.8: the marks (log10) by `was`; from the 18th on they rose by 2.5 for every Awaken made */
  B.VERTEBRAE_WAS = { atE: [1, 1.5, 2, 2.5, 3, 3.5, 4, 4.5, 5, 5.5, 6, 6.5, 7, 7.5, 8, 8.5, 9, 10, 10.75, 11.5, 12.25, 13, 13.75, 14.5], late: 18, step: 2.5 };

  /* Head: Mind tree, bought with Thought. req = ids that must be owned. x,y = layout grid (col 0..2, row 0..5) */
  B.MIND = [
    { id: 'm1',  name: 'Cogito',      desc: 'Ticks ×1e4',                                 cost: 1e11,   req: [],             x: 1, y: 0, eff: [['tick', function () { return 1e4; }]] },
    { id: 'm2',  name: 'Recall',      desc: 'Thought ×3',                                 cost: 1e18,  req: ['m1'],         x: 0, y: 1, eff: [['thought', function () { return 3; }]] },
    { id: 'm3',  name: 'Rhythm',      desc: 'All gears ×5 faster',                        cost: 1e22,  req: ['m1'],         x: 2, y: 1, eff: [['speed', function () { return 5; }]] },
    { id: 'm4',  name: 'Insight',     desc: 'Blueprints ×5',                              cost: 1e25,  req: ['m2'],         x: 0, y: 2, eff: [['blueprints', function () { return 5; }]] },
    { id: 'm5',  name: 'Dexterity',   desc: 'Grip and Reach ×10',                         cost: 1e27,  req: ['m3'],         x: 2, y: 2, eff: [['grip', function () { return 10; }], ['reach', function () { return 10; }]] },
    { id: 'm6',  name: 'Wanderlust',  desc: 'Miles ×10',                                  cost: 1e29,  req: ['m3'],         x: 1, y: 2, eff: [['miles', function () { return 10; }]] },
    { id: 'm7',  name: 'Breath',      desc: 'Steam ×10 and 8 more hours of offline time', cost: 1e31,  req: ['m4'],         x: 0, y: 3, eff: [['steam', function () { return 10; }], ['offlineHrs', function () { return 8; }]] },
    { id: 'm8',  name: 'Heartbeat',   desc: 'Pulse ×10',                                  cost: 1e33,  req: ['m4'],         x: 1, y: 3, eff: [['pulse', function () { return 10; }]] },
    { id: 'm9',  name: 'Obsession',   desc: 'Unspent Thought multiplies Ticks',           cost: 1e36, req: ['m5', 'm6'],   x: 2, y: 3, eff: [['tick', function (n, s) { return p(1 + s.res.thought.l1p(), 3); }]] },
    { id: 'm10', name: 'Clarity',     desc: 'Body trains ×3 faster',                      cost: 2e40, req: ['m7', 'm8'],   x: 0, y: 4, eff: [['trainSpeed', function () { return 3; }]] },
    { id: 'm11', name: 'Genius',      desc: 'Multiplier gain ×1000; gear caps +10',       cost: 1e41, req: ['m9', 'm10'],  x: 1, y: 4, eff: [['gain', function () { return 1e3; }], ['capAdd', function () { return 10; }]] },
    { id: 'm12', name: 'Self',        desc: 'Ticks ×1e30. The last thought before waking.', cost: 1e48, req: ['m11'],      x: 1, y: 5, eff: [['tick', function () { return 1e30; }]] }
  ];

  /* ---------- layer 3: Awaken -> Sparks -> Menagerie + Dreams ---------- */
  /* requires Head built and Ticks at the cap. sparks = floor( M.sparks * (lucid ? 10^((log10(T)-308)/SPARK_DIV) : 1) ) */
  B.SPARK_DIV = 150;
  B.WHALE_POW = 3;            // Whale: Ticks x (1 + all-time Sparks)^WHALE_POW
  B.CREATURES = [
    { id: 'moth',   name: 'Moth',   cost: 1,   desc: 'Drawn to the lamp. Body trains ×5 faster, and it buys their gears for you.',      eff: [['trainSpeed', function () { return 5; }], ['autoTrains', function () { return 1; }]] },
    { id: 'beetle', name: 'Beetle', cost: 4,   desc: 'Patient and armoured. Blueprints ×10, and it builds body parts and buys Heart Chambers the moment you can afford them.', eff: [['blueprints', function () { return 10; }], ['autoParts', function () { return 1; }], ['autoChambers', function () { return 1; }]] },
    { id: 'owl',    name: 'Owl',    cost: 60,  desc: 'It remembers. Awaken keeps the Mind and your Vertebrae; Thought ×25.',            eff: [['keepMind', function () { return 1; }], ['keepSpine', function () { return 1; }], ['thought', function () { return 25; }]] },
    { id: 'fox',    name: 'Fox',    cost: 30,  desc: 'Quick paws. Awaken keeps the Chambers, the Workshop and every fitted auto-buyer.', eff: [['keepChambers', function () { return 1; }], ['keepWorkshopAw', function () { return 1; }]] },
    { id: 'hare',   name: 'Hare',   cost: 128, desc: 'Never still. The whole mechanism runs ×3 faster, forever.',                       eff: [['gameSpeed', function () { return 3; }]] },
    { id: 'whale',  name: 'Whale',  cost: 400, desc: 'Vast and slow. Sparks ×5, and every Spark you have ever struck multiplies Ticks.', eff: [['sparks', function () { return 5; }], ['tick', function (n, s) { return s.tot.sparks.add(1).pow(B.WHALE_POW); }]] }
  ];
  /* Dreams, in menu (tier) order: started from the Menagerie after the first Awaken. Clearing = reaching goalE Ticks inside the Dream. Each clear: every later Awaken pays Sparks ×2, plus eff.
     goalE retuned in v0.3 for players who chain Dreams (PACING.md "v0.3"): One Hand 170 -> 205, Silence 75 -> 77, Stillness 100 -> 104,
     Lead 215 -> 230, Rust 210 -> 215. Silence and Stillness are steep: a few more orders turn them into multi-hour plateaus.
     Retuned again in v0.4.4 for the greedy player (PACING.md "v0.4.4"), whose late Dreams were a 2 h Stillness and then five near-skips:
     Stillness 104 -> 100.5 (reverses the v0.3 raise; 104 ran over 2 h), the Small 90 -> 110, Fog 67 -> 77, Rust 215 -> 217,
     Waking 150 -> 166, with the Fox at 30 Sparks (was 25) so Lead is no longer cleared in seconds. Now two climbs (Stillness ~1 h,
     the Small ~80 min) then bursts of 7-30 min into Lucid. Walls: Fog at 80-84, the Small plateaus near 115, Waking is steep
     (165 ~3 min, 167 ~17, chained play stalls near 169). Chained Stillness and Rust still run over 2 h; that needs a non-goal lever. */
  /* deep: once Hour VIII has struck (BAL.TOWER.DEEP_HOUR) a cleared Dream opens again under the same rule, with this goal and this reward for the
     tower (CLOCKTOWER.md section 10). An empty eff is worked in 08-tower: Fog in T.strength (DEEP_COMP), Waking in T.chimeGain (DEEP_CHIMES).
     A climb gets most of the way in a minute and then creeps, so a few zeros here are many minutes. PACING.md, "Deeper Dreams", has the times. */
  B.DREAMS = [
    { id: 'd3', needDone: 0, name: 'Dream of One Hand',  rule: 'No automation of any kind.',                         goalE: 205, rules: [['noAuto', 1]],                                         reward: 'The whole mechanism ×1.5 faster', eff: [['gameSpeed', function () { return 1.5; }]],
      deep: { goalE: 545, reward: 'Swings are 15% wider', eff: [['arc', function () { return 1.15; }]] } },
    { id: 'd2', needDone: 0, name: 'Dream of Silence',   rule: 'No Bell Cams, Ratchets, Oil or Escapements.',        goalE: 77, rules: [['noGlobals', 1]],                                      reward: 'Ticks ×1e6',              eff: [['tick', function () { return 1e6; }]],
      deep: { goalE: 447, reward: 'Quarter Bells count ×8 instead of ×5', eff: [['quarter', function () { return 3; }]] } },
    { id: 'd7', needDone: 2, name: 'Dream of Stillness', rule: 'No cascade teeth. No Overwind. No time warp.',       goalE: 100.5, rules: [['noTeeth', 1], ['noOverwind', 1], ['noWarp', 1]],      reward: 'Cascade teeth ×1000',     eff: [['teeth', function () { return 1e3; }]],
      deep: { goalE: 723, reward: 'Tower wheels grow twice as fast', eff: [['turn', function () { return 2; }]] } },
    { id: 'd5', needDone: 2, name: 'Dream of the Small', rule: 'Only 4 gears turn, and body trains have 3.',         goalE: 110, rules: [['gearLimit', 4], ['trainGearLimit', 3]],               reward: 'Gear caps +10',           eff: [['capAdd', function () { return 10; }]],
      deep: { goalE: 513, reward: 'The Ninth Gear turns 3 times as fast', eff: [['ninth', function () { return 3; }]] } },
    { id: 'd4', needDone: 2, name: 'Dream of Fog',       rule: 'No Workshop. No Chambers.',                          goalE: 77, rules: [['noWorkshop', 1], ['noChambers', 1]],                  reward: 'Cogs ×1e6',               eff: [['cogs', function () { return 1e6; }]],
      deep: { goalE: 657, reward: 'Complications work 25% stronger', eff: [] } },
    { id: 'd6', needDone: 2, name: 'Dream of Lead',      rule: 'Every gear cost is squared.',                        goalE: 230, rules: [['costPow', 2]],                                        reward: 'Blueprints ×100',         eff: [['blueprints', function () { return 100; }]],
      deep: { goalE: 995, reward: 'Sparks ×5', eff: [['sparks', function () { return 5; }]] } },
    { id: 'd1', needDone: 6, name: 'Dream of Rust',      rule: 'Every payout is raised to the power 0.75.',          goalE: 217, rules: [['tickPow', 0.75]],                                     reward: 'Ticks ×1e10',             eff: [['tick', function () { return 1e10; }]],
      deep: { goalE: 624, reward: 'Ticks get 4% more zeros, like an Hour', eff: [['tickPow', function () { return 1.04; }]] } },
    { id: 'd8', needDone: 6, name: 'Dream of Waking',    rule: 'Rust and Lead together, with no Menagerie and no Journey rewards.', goalE: 166, rules: [['tickPow', 0.75], ['costPow', 2], ['noMenagerie', 1], ['noJourneyRewards', 1]], reward: 'Sparks ×10', eff: [['sparks', function () { return 10; }]],
      deep: { goalE: 508, reward: 'Strikes pay twice the Chimes', eff: [] } }
  ];
  B.DREAM_SPARK_MULT = 2;     // per Dream cleared: every LATER Awaken strikes this many times the Sparks (a clear strikes none itself)
  /* Dream tiers: the menu is in tier order and a Dream's `needDone` is how many Dreams must be cleared before it can be started
     (locks apply only at start). 0: open after the first Awaken, 2: open at 2 Dreams cleared, 6: open at 6 Dreams cleared. */
  B.TEASERS = [
    { id: 'clocktower', name: 'Clocktower', hint: 'Something far larger is keeping time. Each Dream you clear lights a lamp.', req: 'Opens at Lucid' },
    { id: 'orrery',     name: 'Orrery',     hint: 'The stars are gears too. A future expansion, not built yet.', req: 'Locked, for now…' }
  ];

  /* ---------- layer 4: the Clocktower (opens at Lucid) -> Strokes -> Hours -> Chimes. See CLOCKTOWER.md ----------
     One real Awaken is one swing of the pendulum. Outermost tower wheel first: mult[k] += gain[k] * lvl[k] * arc * mult[k+1]
     (the outermost uses 1), then strokes += lvl[0] * mult[0] * arc * depth * quarter * M.strokes.
     arc = how wide the swing is: seconds since the last Awaken / ARC_SECS, at most ARC_MAX, x M.arc. A Lucid player with every creature
     can Awaken every 3 s by hand (every 80 s for the pacing bot), so without it the tower's pace would hang on tapping speed; with it
     Strokes per minute hardly depend on how often you swing: 5 s taps and 60 s swings strike Hour I at much the same time. */
  B.TOWER = {
    /* wheel 0 is the innermost (its level pays the Strokes), wheel 4 the outermost. cost(level n -> n+1) = baseCost * growth^n Sparks, no cap */
    WHEELS: [
      { id: 'w1', name: 'Escape Wheel',     baseCost: 2e3, growth: 1.6, gain: 0.10 },
      { id: 'w2', name: 'Fly Wheel',        baseCost: 8e3, growth: 1.7, gain: 0.08 },
      { id: 'w3', name: 'Going Wheel',      baseCost: 3e4, growth: 1.8, gain: 0.06 },
      { id: 'w4', name: 'Strike Wheel',     baseCost: 1.2e5, growth: 1.9, gain: 0.05 },
      { id: 'w5', name: 'Foundation Wheel', baseCost: 5e5, growth: 2.0, gain: 0.04 }
    ],
    WHEEL_START: 2,           // wheels 2 to 5 start at this multiplier once installed (the first pays by its level at once): a new wheel is felt
    WHEEL_UNLOCK_LVL: 3,      // wheel k+1 opens when wheel k reaches this level
    ARC_SECS: 60,
    ARC_MAX: 3,
    DEPTH_DIV: 120,           // depth = 10^((log10(Ticks this Awakening) - 308) / DEPTH_DIV), never below 1
    /* The twelve Hours of the dial. at = Strokes to strike it, chimes = its base pay, sym = icon key for the dial painter.
       An Hour past HOURS_BUILT has no `at`: it is engraved on the dial and never offered as a target. */
    HOURS_BUILT: 8,
    HOUR_POW: 0.04,           // every Hour struck raises all main payouts to the power 1 + this * Hours, for good: 4% more zeros each
    HAND_POW: 0.25,           // the minute hand stands at (strokes / at)^HAND_POW: the first swing shows, and late ones still move it
    PACE_SWINGS: 8,           // Strokes a minute are read over this many swings (two quarters)
    HOURS: [
      { n: 1,  roman: 'I',    name: 'The Pendulum',        sym: 'pendulum',   at: 4e5, chimes: 10,  desc: 'The tower Awakens by itself, about every 1 to 3 minutes. You choose how often.' },
      { n: 2,  roman: 'II',   name: 'First Complication',  sym: 'slot',       at: 8e6, chimes: 25,  desc: 'One slot for a Complication. Swap it whenever you like.' },
      { n: 3,  roman: 'III',  name: 'Quarter Bells',       sym: 'bells',      at: 8e8, chimes: 60,  desc: 'Every 4th swing counts ×5.' },
      { n: 4,  roman: 'IV',   name: 'Change Ringing',      sym: 'changes',    at: 7e11, chimes: 150, desc: 'Ring a Peal by your own rules. Later Strikes pay more.' },
      { n: 5,  roman: 'V',    name: 'Second Complication', sym: 'slot2',      at: 5e13, chimes: 400, desc: 'A second slot. Two Complications work at once.' },
      { n: 6,  roman: 'VI',   name: 'The Procession',      sym: 'procession', at: 5e15, chimes: 900, desc: 'Your creatures cross the dial, one a swing, and each does its part. You set the order.' },
      { n: 7,  roman: 'VII',  name: 'The Ninth Gear',      sym: 'ninth',      at: 1e21, chimes: 2000, desc: 'One more gear, too large for the Idol. It drives the other eight and never starts over.' },
      { n: 8,  roman: 'VIII', name: 'Deeper Dreams',       sym: 'dreams',     at: 2e24, chimes: 4500, desc: 'Every Dream opens again, with a farther goal and a reward for the tower.' },
      { n: 9,  roman: 'IX',   name: 'Night Watch',         sym: 'watch',      at: null, chimes: 0, desc: '' },
      { n: 10, roman: 'X',    name: 'Third Complication',  sym: 'slot3',      at: null, chimes: 0, desc: '' },
      { n: 11, roman: 'XI',   name: 'The Open Roof',       sym: 'roof',       at: null, chimes: 0, desc: '' },
      { n: 12, roman: 'XII',  name: 'Midnight',            sym: 'midnight',   at: null, chimes: 0, desc: '' }
    ],
    OVERSHOOT_POW: 0.25,      // Chimes = floor(HOURS[hour].chimes * (strokes / at)^OVERSHOOT_POW * pealBonus)
    OVERSHOOT_MAX: 4,         // that power of the overshoot is never worth more: wheels left growing at a finished dial are not paid thousands of times over
    /* Hour I, the Pendulum: auto-Awaken once this Awakening's Ticks are `past` orders beyond the limit and it has lasted `secs`.
       Both, because with every creature a hands-off climb passes the limit in 1.3 s and is 70 orders past it within 2 s: a strong player's
       length is the time, a weak one's the climb. Short feeds the wheels (most Sparks a minute), Long goes deepest once they are bought. */
    PEND_HOUR: 1,
    LENGTHS: [
      { id: 'short',  name: 'Short',  past: 0,  secs: 60,  desc: 'Swings at the limit, once a minute at most. Most Sparks.' },
      { id: 'medium', name: 'Medium', past: 40, secs: 90,  desc: 'A minute and a half, and 40 zeros past the limit.' },
      { id: 'long',   name: 'Long',   past: 55, secs: 150, desc: 'Two and a half minutes, and 55 zeros past the limit. Deepest.' }
    ],
    STALL_SECS: 120,          // a climb that gains less than STALL_ORDERS in this long swings anyway
    STALL_ORDERS: 1,
    AWAY_FULL_SECS: 300,      // the game closed: the Pendulum swings as if it were open for this long, then makes AWAY_SWINGS of those swings (T.awaySwings).
    AWAY_SWINGS: 0.25,        // The Night Watch, Hour IX, is to make it 1
    PEND_LATE: 4,             // a climb this many times its length old and still under the limit: the tab says so and names the Workshop
    PEND_EFF: [['autoRewind', function () { return 1; }], ['autoOverhaul', function () { return 1; }]],   // from Hour I on: no waiting for Reach in a new Awakening, or the Pendulum would need hands
    /* Hours II, V, X: the Complication slots. eff = [modKey, fn(strength, s)]; strength runs from WEAR_MIN to 1 as `wear` goes 0 -> 1 */
    SLOT_HOURS: [2, 5, 10],
    WEAR_SECS: 1200,          // mounted play time to wear in fully; wear is never lost
    WEAR_MIN: 0.6,
    /* Upgrades, bought with Chimes: level n -> n+1 costs cost x COMP_UP_GROWTH^n. Each level adds `up` to the strength of what it
       does (descAt says it in words at full wear). The Tourbillon cannot do more than always: its levels make Overwind itself stronger
       (COMP_UP_OW) and bring back Golden Cogs, which alone moved nothing (PACING.md) */
    COMP_UP_MAX: 5,
    COMP_UP_GROWTH: 2,
    COMP_UP_OW: 0.25,         // Tourbillon: Overwind's multiplier, more per level
    COMP_UP_GOLD: 0.4,        // Tourbillon: Golden Cogs come at this share of the usual rate, per level
    COMPS: [
      { id: 'tourbillon', name: 'Tourbillon', cost: 15, up: 0, desc: 'Overwind is always on.', descAt: function (n, l) { return 'Overwind is always on, and ' + Math.round(100 * ((1 + B.TOWER.COMP_UP_OW * l) * Math.max(1, n) - 1)) + '% stronger.'; }, drawback: 'Golden Cogs do not appear.',
        eff: [['owShare', function (n) { return Math.min(1, n); }], ['noGolden', function (n, s) { return compLvl(s, 'tourbillon') ? 0 : 1; }],
              ['goldFreq', function (n, s) { var l = compLvl(s, 'tourbillon'); return l ? B.TOWER.COMP_UP_GOLD * l : 1; }],
              ['owPow', function (n, s) { return (1 + B.TOWER.COMP_UP_OW * compLvl(s, 'tourbillon')) * Math.max(1, n); }]] },   // it cannot be on more than always: strength past 1 goes here
      { id: 'fusee',      name: 'Fusee',      cost: 25, up: 0.25, desc: 'Each Awakening starts with Ticks carried from the last one, and swings sweep up to 15% wider.', drawback: '',
        descAt: function (n) { return 'Each Awakening starts with Ticks carried from the last one, and swings sweep up to ' + Math.round(15 * n) + '% wider.'; },
        eff: [['carry', function (n) { return 0.4 * Math.min(1, n); }], ['arc', function (n) { return 1 + 0.15 * n; }]] },
      { id: 'repeater',   name: 'Repeater',   cost: 40, up: 0.25, desc: 'Overhauls pay double Blueprints, and Awakens up to 50% more Sparks.', drawback: 'Rewinds pay half the Cogs.',
        descAt: function (n) { return 'Overhauls pay up to ×' + (1 + n) + ' Blueprints, and Awakens up to ' + Math.round(50 * n) + '% more Sparks.'; },
        eff: [['blueprints', function (n) { return 1 + n; }], ['sparks', function (n) { return 1 + 0.5 * n; }], ['cogs', function () { return 0.5; }]] },
      { id: 'moonphase',  name: 'Moonphase',  cost: 60, up: 0.25, desc: 'Strokes wax and wane over 8 swings, never below ×1.',  drawback: '',
        eff: [['strokes', function (n, s) { return moonMult(n, s.tower.moon); }]] }
    ],
    CARRY_CAP_E: 150,         // Fusee: Ticks carried = 10^(M.carry * log10 of the last Awakening's Ticks), never past 10^this
    MOON_SWINGS: 8,
    MOON_AMP: 1.5,              // strokes x (1 + MOON_AMP * strength) at the full moon, x1 at the new moon
    /* Hour III */
    QUARTER_HOUR: 3,
    QUARTER_EVERY: 4,
    QUARTER_MULT: 5,          // at even swings; the extra is reckoned on the average width of the QUARTER_EVERY swings (T.quarter)
    /* Hour IV, Change Ringing: a Peal is any PEAL_MIN or more changes at once. score = number of changes * log10(Ticks this Peal).
       Each change keeps the best score of any Peal it was in, and adds PEAL_SHARE * score^PEAL_POW to the multiplier on the Chimes
       of every later Strike. PEAL_OLD_DIV: before v0.5's nine records there was one best, worth (best / PEAL_OLD_DIV)^0.5. */
    PEAL_HOUR: 4,
    PEAL_MIN: 2,
    PEAL_SHARE: 0.01,
    PEAL_POW: 0.5,
    PEAL_OLD_DIV: 1000,
    /* every rule has to cost a Lucid climb something, or its change belongs in every Peal (PACING.md, "Nine records") */
    CHANGES: [
      { id: 'hand',      name: 'One Hand',  desc: 'No automation of any kind.',                    rules: [['noAuto', 1]] },
      { id: 'silence',   name: 'Silence',   desc: 'No Bell Cams, Ratchets, Oil or Escapements.',   rules: [['noGlobals', 1]] },
      { id: 'teeth',     name: 'Smooth',    desc: 'No cascade teeth.',                             rules: [['noTeeth', 1]] },
      { id: 'still',     name: 'Stillness', desc: 'No Overwind, no time warp. Gears turn a million times slower.', rules: [['noOverwind', 1], ['noWarp', 1], ['speedRule', 1e-6]] },
      { id: 'small',     name: 'Small',     desc: 'Only 4 gears turn, and body trains have 3.',    rules: [['gearLimit', 4], ['trainGearLimit', 3]] },
      { id: 'fog',       name: 'Fog',       desc: 'No Workshop. No Chambers.',                     rules: [['noWorkshop', 1], ['noChambers', 1]] },
      { id: 'lead',      name: 'Lead',      desc: 'Every gear cost is raised to the power 10.',    rules: [['costPow', 10]] },
      { id: 'rust',      name: 'Rust',      desc: 'Every payout is raised to the power 0.75.',     rules: [['tickPow', 0.75]] },
      { id: 'alone',     name: 'Alone',     desc: 'No Menagerie and no Journey rewards.',          rules: [['noMenagerie', 1], ['noJourneyRewards', 1]] }
    ],
    /* Hour VI, the Procession: the creatures cross the dial, one a swing, in the player's order. An 'eff' creature multiplies its mod `key` by 1 + amt
       on the swing that crosses it, amt = add x strength x push, strength = 1 + MARCH_UP a level. 'lead' (Moth): push x (1 + strength) for the
       next that acts. 'echo' (Owl): does again what the one before it did. text(amt) says it on a row. The rules are T.march's, in 08-tower */
    MARCH_HOUR: 6,
    MARCH_UP: 0.25,
    MARCH_MAX: 5,             // levels of training a creature, for good: level n -> n+1 costs MARCH_COST x MARCH_GROWTH^n Chimes
    MARCH_COST: 300,
    MARCH_GROWTH: 2,
    MARCH: [
      { id: 'moth',   role: 'lead', key: null,      add: 1,   text: function (a) { return 'The next creature does ×' + times(a) + ' as much'; } },
      { id: 'beetle', role: 'eff',  key: 'turn',    add: 2,   text: function (a) { return 'The wheels grow ×' + times(a); } },
      { id: 'owl',    role: 'echo', key: null,      add: 1,   text: function () { return 'Repeats the creature before it'; } },
      { id: 'fox',    role: 'eff',  key: 'sparks',  add: 2,   text: function (a) { return 'Sparks ×' + times(a); } },
      { id: 'hare',   role: 'eff',  key: 'arc',     add: 0.5, text: function (a) { return 'The swing is ' + Math.round(100 * a) + '% wider'; } },
      { id: 'whale',  role: 'eff',  key: 'strokes', add: 2,   text: function (a) { return 'Strokes ×' + times(a); } }
    ],
    /* Hour VII, the Ninth Gear: not one of BAL.GEARS, and no reset touches it. log10 of the Ticks level n -> n+1 costs = [0] + [1] n + [2] n^2.
       It turns level x NINTH_SPEED x M.ninth times a second, away too, and all eight gears run (1 + turns)^NINTH_POW times as fast. */
    NINTH_HOUR: 7,
    NINTH_COST: [880, 11, 1],
    NINTH_SPEED: 1 / 120,     // half a turn a minute a level: slow, so the first half hour is worth about 40 zeros on a climb and three hours 50 (PACING.md)
    NINTH_POW: 1,
    /* Hour VIII, Deeper Dreams (B.DREAMS[].deep) */
    DEEP_HOUR: 8,
    DEEP_COMP: 1.25,          // the deeper Fog: Complications this much stronger
    DEEP_CHIMES: 2            // the deeper Waking: Strikes pay this many times the Chimes
  };
  function times(a) { return String(Math.round((1 + a) * 100) / 100); }          // 'x5', 'x2.25'
  /* the Moonphase multiplier for the swing that follows `n` full swings (a narrow one counts as its width): 1 at the new moon, 1 + MOON_AMP * strength at the full */
  function compLvl(s, id) { return s && s.tower ? s.tower.comps[id].lvl : 0; }
  function moonMult(strength, n) {
    return 1 + B.TOWER.MOON_AMP * strength * (1 - Math.cos(2 * Math.PI * (n % B.TOWER.MOON_SWINGS) / B.TOWER.MOON_SWINGS)) / 2;
  }
  B.TOWER.moonMult = moonMult;

  /* ---------- Golden Cog ---------- */
  function spanText(secs) {
    secs = Math.round(secs);
    if (secs < 60) return secs + (secs === 1 ? ' second' : ' seconds');
    var m = Math.floor(secs / 60), r = secs % 60;
    return m + (m === 1 ? ' minute' : ' minutes') + (r ? ' ' + r + (r === 1 ? ' second' : ' seconds') : '');
  }
  B.GOLDEN = { minGap: 180, maxGap: 360, life: 13 };
  /* the real amount is secs x M.goldDur: `desc` is the base text (goldDur 1), `text(M)` the true one (I.golden.buffText) */
  var windfall = { id: 'windfall', name: 'Windfall', dur: 0, instant: 'windfall', secs: 120 };
  windfall.desc = spanText(windfall.secs) + ' of Ticks at once';
  windfall.text = function (M) { return spanText(windfall.secs * (M && M.goldDur > 0 ? M.goldDur : 1)) + ' of Ticks at once'; };
  B.BUFFS = [
    { id: 'frenzy',   name: 'Frenzy',        desc: 'Ticks ×7',                  dur: 30, eff: [['tick', function () { return 7; }]] },
    { id: 'surge',    name: 'Surge',         desc: 'Gears ×3 faster',           dur: 30, eff: [['speed', function () { return 3; }]] },
    { id: 'goldteeth',name: 'Golden Teeth',  desc: 'Cascade teeth ×10',         dur: 30, eff: [['teeth', function () { return 10; }]] },
    windfall,
    { id: 'sprung',   name: 'Sprung',        desc: 'Overwind is fully wound',   dur: 0, instant: 'overwind' }
  ];

  /* ---------- modifier table: key -> [combine op, default]. 'mul' values are BN; others are Numbers. ---------- */
  B.MODS = {
    tick: ['mul', 1], speed: ['mul', 1], gain: ['mul', 1], teeth: ['mul', 1], bell: ['mul', 1],
    cogs: ['mul', 1], blueprints: ['mul', 1], sparks: ['mul', 1], trainSpeed: ['mul', 1],
    pulse: ['mul', 1], steam: ['mul', 1], grip: ['mul', 1], reach: ['mul', 1], miles: ['mul', 1], thought: ['mul', 1],
    startTicks: ['max', 0], startCogs: ['max', 0], startGears: ['max', 0], keepLvl: ['max', 0],
    capAdd: ['add', 0], offlineHrs: ['add', 0], owDur: ['add', 0], oilBase: ['add', 0],
    owPow: ['nmul', 1], goldFreq: ['nmul', 1], goldDur: ['nmul', 1], steamCap: ['nmul', 1], autoInt: ['nmul', 1], gameSpeed: ['nmul', 1],
    autoGears: ['flag', 0], autoGlobals: ['flag', 0], autoTemper: ['flag', 0], autoRewind: ['flag', 0], autoWarp: ['flag', 0], autoOverhaul: ['flag', 0],
    autoTrains: ['flag', 0], autoParts: ['flag', 0], autoChambers: ['flag', 0], autoBulk: ['flag', 0],
    keepGlobals: ['flag', 0], keepTemper: ['flag', 0], keepWorkshop: ['flag', 0], keepMind: ['flag', 0], keepSpine: ['flag', 0], keepChambers: ['flag', 0], keepWorkshopAw: ['flag', 0],
    /* challenge rules */
    noBell: ['flag', 0], noOil: ['flag', 0], noOverwind: ['flag', 0], noTeeth: ['flag', 0], noWorkshop: ['flag', 0], noAuto: ['flag', 0],
    noGlobals: ['flag', 0], noChambers: ['flag', 0], noWarp: ['flag', 0], noJourneyRewards: ['flag', 0], noMenagerie: ['flag', 0],
    gearLimit: ['min', 8], trainGearLimit: ['min', 6], tickPow: ['nmul', 1], costPow: ['nmul', 1], speedRule: ['nmul', 1],
    /* the Clocktower: strokes per swing; arc: the width of a swing; owShare: the share (0..1) of Overwind that is always on; carry: the power of the last Awakening's Ticks the next starts with */
    strokes: ['mul', 1], arc: ['nmul', 1], owShare: ['max', 0], carry: ['max', 0], noGolden: ['flag', 0],
    /* turn: how fast the tower's wheels grow; quarter: added to QUARTER_MULT; ninth: how fast the Ninth Gear turns */
    turn: ['nmul', 1], quarter: ['add', 0], ninth: ['nmul', 1]
  };

  I.BAL = B;
})(globalThis.IDOL = globalThis.IDOL || {});
