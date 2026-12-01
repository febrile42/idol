/* Effects that end mid-step are applied for the whole step: warp is switched off (and Steam charged) only
   after the trains have run, and a buff's mods are sampled at step start. With offline steps (up to 24 s)
   a sliver of Steam or of buff time buys a full step. */
'use strict';
const I = require('./review-logic-lib');
const B = I.BAL, BN = I.BN;
function mk(kind) {
  const s = I.newState(0);
  s.pawl = true; s.built = 2; s.golden.next = 1e9; s.time.lastSeen = 1;
  s.trains.main[0].lvl = 25; s.trains.main[1].lvl = 10;
  s.trains.lungs[0].lvl = 0;                      // no Steam production: isolate the sliver
  s.auto.gears.on = s.auto.globals.on = false;
  if (kind === 'warp') { s.res.steam = BN.from(1); s.warp = { on: true, factor: 10 }; }
  if (kind === 'buff') { s.buffs = [{ id: 'frenzy', t: 0.5 }]; }
  I.dirty(s); return s;
}
function gain(kind, how) {
  const s = mk(kind), b = mk('none');
  if (how === 'offline') { I.save.offline(s, 1 + 8 * 3600 * 1000); I.save.offline(b, 1 + 8 * 3600 * 1000); }
  else { const n = Math.ceil(8 * 3600 / B.STEP); s._offline = b._offline = true; I.sim.advance(s, 8 * 3600, n); I.sim.advance(b, 8 * 3600, n); }
  return s.tot.ticks.sub(b.tot.ticks);         // extra Ticks owed to the sliver
}
for (const kind of ['warp', 'buff']) {
  const live = gain(kind, 'live'), off = gain(kind, 'offline');
  console.log(kind === 'warp' ? '1 Steam at warp x10 (0.11 s of warp)' : 'Frenzy with 0.5 s left', '-> extra Ticks: live', live.toString(), ' offline', off.toString(),
              ' ratio', Math.pow(10, off.log10() - live.log10()).toFixed(1));
}
