/* No-dead-ends UI check (dev only): shots into tools/shots/nde-*.png plus state assertions through real taps.
   Usage: NODE_PATH=... node tools/nde-shots.js   (run `node build.js` first) */
'use strict';
const { lib, SHOTS, VPS, setupFn, path } = require('./nde-lib.js');
let fails = 0, errsAll = [];
function check(ok, msg) { console.log((ok ? '  ok   ' : '  FAIL ') + msg); if (!ok) fails++; }
const out = (vp, n) => path.join(SHOTS, 'nde-' + vp.width + '-' + n + '.png');

/* screenshot of one element's box, tall viewport temporarily so nothing is clipped */
async function elShot(p, vp, sel, file, pad) {
  const box = await p.evaluate(s => {
    const e = document.querySelector(s); if (!e) return null;
    e.scrollIntoView({ block: 'start' });
    const r = e.getBoundingClientRect(); return { y: r.top, h: r.height };
  }, sel);
  if (!box) { check(false, 'missing ' + sel); return; }
  await p.waitForTimeout(250);
  const r = await p.evaluate(s => { const b = document.querySelector(s).getBoundingClientRect(); return { x: 0, y: Math.max(0, b.top - 6), w: innerWidth, h: Math.min(b.height + 12, innerHeight - Math.max(0, b.top - 6)) }; }, sel);
  await p.screenshot({ path: file, clip: { x: r.x, y: r.y, width: r.w, height: r.h } });
}
async function overflow(p, vp, label) {
  const bad = await p.evaluate(() => {
    const W = innerWidth, o = [];
    const pn = document.querySelector('.panel:not([hidden])');
    if (pn && pn.scrollWidth > pn.clientWidth + 1) o.push('panel scrollW ' + pn.scrollWidth + ' > ' + pn.clientWidth);
    if (document.documentElement.scrollWidth > W + 1) o.push('doc scrollW');
    if (pn) for (const e of pn.querySelectorAll('*')) {
      if (e.closest('[hidden]') || e.closest('canvas') || e.closest('.ws-hero')) continue;
      const r = e.getBoundingClientRect();
      if (r.width && r.right > W + 1) o.push((e.className && e.className.baseVal === undefined ? e.className : e.tagName) + ' right ' + Math.round(r.right));
    }
    return o.slice(0, 6);
  });
  check(bad.length === 0, label + ' no horizontal overflow at ' + vp.width + (bad.length ? ': ' + bad.join(' | ') : ''));
}
const settle = p => p.waitForTimeout(450);

(async () => {
  const pw = lib.loadPW(), b = await pw.chromium.launch();
  for (const vp of VPS) {
    console.log('== ' + vp.width + 'x' + vp.height);
    /* ---------- Mechanism: star ranks, after the Heart ---------- */
    for (const heart of [true, false]) {
      const h = await lib.open(b, { vp }), p = h.p;
      await p.evaluate(setupFn, { heart, stars: [12, 3, 0, 3, -1, -1, -1, -1], atCap: [0, 0, 1, 1] });
      await p.waitForTimeout(3500);   // let the unlock toasts clear
      await h.tab('Mechanism'); await settle(p);
      const tags = await p.evaluate(() => [0, 1, 2, 3].map(i => document.querySelector('.mech-row[data-i="' + i + '"] .mech-tag').textContent));
      console.log('  tags', tags.join(' | '));
      check(tags[0] === 'Star-Iron ★12' && tags[1] === 'Star-Iron ★3' && tags[2] === 'Star-Iron' && tags[3] === 'Star-Iron ★3', 'metal tags carry star ranks (' + (heart ? 'heart' : 'no heart') + ')');
      const per = await p.evaluate(() => !!document.body.innerText.match(/Perfected/));
      check(!per, 'no "Perfected" text anywhere (' + (heart ? 'heart' : 'no heart') + ')');
      const tmp = await p.evaluate(() => [2, 3].map(i => { const r = document.querySelector('.mech-row[data-i="' + i + '"]'); const t = r.querySelector('.mech-temper'); return { hidden: t.hidden, locked: t.classList.contains('is-locked'), txt: t.textContent.replace(/\s+/g, ' '), h: t.getBoundingClientRect().height }; }));
      console.log('  temper', JSON.stringify(tmp));
      if (heart) {
        check(!tmp[0].hidden && !tmp[0].locked && /Temper\s*→ Star-Iron ★1/.test(tmp[0].txt) && new RegExp("Level → 5 · Cap \\+10 · Gain ×" + String(await p.evaluate(() => IDOL.fmt(IDOL.BAL.STAR_GAIN))).replace(".", "\\.")).test(tmp[0].txt), 'Temper button reads "Temper → Star-Iron ★1" with the trade line');
        check(/★4/.test(tmp[1].txt), 'Temper button on a ★3 gear reads ★4');
      } else {
        check(!tmp[0].hidden && tmp[0].locked && /Build the Heart to temper beyond Star-Iron/.test(tmp[0].txt), 'before the Heart the Temper button shows the locked reason');
        check(tmp[0].h >= 44, 'locked Temper plate >= 44px tall (' + Math.round(tmp[0].h) + ')');
      }
      const tag = heart ? 'heart' : 'noheart';
      await p.evaluate(() => document.querySelector('.mech-row[data-i="0"] .mech-tag').scrollIntoView({ block: 'center' })); await settle(p);
      await p.screenshot({ path: out(vp, 'mech-' + tag + '-a') });
      await p.evaluate(() => { document.querySelector('.mech-row[data-i="2"] .mech-temper').scrollIntoView({ block: 'center' }); }); await settle(p);
      await p.screenshot({ path: out(vp, 'mech-' + tag + '-b') });
      await p.evaluate(() => { document.querySelector('.mech-row[data-i="3"] .mech-temper').scrollIntoView({ block: 'center' }); }); await settle(p);
      await p.screenshot({ path: out(vp, 'mech-' + tag + '-c') });
      await overflow(p, vp, 'mechanism ' + (heart ? 'heart' : 'no heart'));
      if (heart && vp.width === 360) {
        /* real tap: Temper the ★0 Star-Iron gear -> ★1 */
        const before = await p.evaluate(() => { const g = IDOL.S.trains.main[2]; return { star: g.star, lvl: g.lvl, temper: g.temper, tempers: IDOL.S.counts.tempers }; });
        await p.evaluate(() => document.querySelector('.mech-row[data-i="2"] .mech-temper').scrollIntoView({ block: 'center' }));
        await settle(p);
        const tapped = await h.tap('.mech-row[data-i="2"] .mech-temper');
        await settle(p);
        const after = await p.evaluate(() => { const g = IDOL.S.trains.main[2]; return { star: g.star, lvl: g.lvl, temper: g.temper, tempers: IDOL.S.counts.tempers, tag: document.querySelector('.mech-row[data-i="2"] .mech-tag').textContent }; });
        console.log('  temper tap', JSON.stringify(before), '->', JSON.stringify(after));
        check(tapped && after.star === before.star + 1 && after.lvl === 5 && after.temper === 4 && after.tempers === before.tempers + 1, 'real tap on Temper raised star 0 -> 1, level -> 5, metal unchanged');
        check(after.tag === 'Star-Iron ★1', 'metal tag updated to "Star-Iron ★1" (' + after.tag + ')');
      }
      errsAll.push(...h.errs); await h.ctx.close();
    }

    /* ---------- Ratchet row preview + Chamber cards ---------- */
    {
      const h = await lib.open(b, { vp }), p = h.p;
      await p.evaluate(setupFn, { heart: true, cogsLog: 40 });
      await p.evaluate(() => { const s = IDOL.S; s.res.pulse = IDOL.BN.pow10(30); s.res.ticks = IDOL.BN.pow10(12); s.pawl = true; IDOL.dirty(s); });
      await p.waitForTimeout(3500);
      await h.tab('Mechanism'); await settle(p);
      const rat = await p.evaluate(() => { const g = [...document.querySelectorAll('.mech-glob')].find(x => /Ratchet/.test(x.textContent)); if (!g) return null; g.scrollIntoView({ block: 'center' }); return g.querySelector('.buy-pct').textContent; });
      console.log('  ratchet preview:', rat);
      check(rat && /multiplier gain/.test(rat), 'Ratchet row previews "multiplier gain" (' + rat + ')');
      await settle(p);
      await elShot(p, vp, '.mech-globals', out(vp, 'ratchet-row'));
      errsAll.push(...h.errs);
      await h.tab('Automaton'); await settle(p);
      await h.tap('.am-chip[data-part="heart"]'); await p.waitForTimeout(700);
      const ch = await p.evaluate(() => [...document.querySelectorAll('.am-ch')].map(c => c.querySelector('.am-ch-name').textContent + ' => ' + c.querySelector('.am-ch-pct').textContent));
      console.log('  chambers:', ch.join(' || '));
      check(ch.some(c => /Memory => .*multiplier gain/.test(c)), 'Chamber of Memory previews multiplier gain');
      check(ch.some(c => /Brass => .*Cogs per Rewind/.test(c)), 'Chamber of Brass previews Cogs per Rewind');
      await p.evaluate(() => document.querySelectorAll('.am-ch')[2].scrollIntoView({ block: 'center' })); await settle(p);
      await p.screenshot({ path: out(vp, 'chambers') });
      await overflow(p, vp, 'chambers');
      errsAll.push(...h.errs.splice(0)); await h.ctx.close();
    }

    /* ---------- Workshop: Masterworks sealed and open ---------- */
    {
      const h = await lib.open(b, { vp }), p = h.p;
      await p.evaluate(setupFn, { heart: true, mainspring: 12 });
      await p.waitForTimeout(3500);
      await h.tab('Workshop'); await settle(p);
      const sealed = await p.evaluate(() => { const m = document.querySelector('.ws-mw'); return { seal: !m.querySelector('.ws-mw-seal').hidden, grid: !m.querySelector('.ws-mw-grid').hidden, txt: m.querySelector('.ws-mw-seal').textContent.replace(/\s+/g, ' ') }; });
      console.log('  sealed:', JSON.stringify(sealed));
      check(sealed.seal && !sealed.grid && /level 20/.test(sealed.txt), 'Masterworks sealed with its requirement line below Mainspring 20');
      await elShot(p, vp, '.ws-mw', out(vp, 'masterworks-sealed'));
      await overflow(p, vp, 'workshop sealed');
      // open them
      await p.evaluate(() => { IDOL.S.workshop.mainspring = 20; IDOL.dirty(IDOL.S); }); await settle(p);
      const open = await p.evaluate(() => { const m = document.querySelector('.ws-mw'); return { seal: !m.querySelector('.ws-mw-seal').hidden, cards: [...m.querySelectorAll('.ws-item')].map(c => c.querySelector('.ws-item-name').textContent + ' | ' + c.querySelector('.ws-cost-amt').textContent + ' | ' + c.querySelector('.ws-pct').textContent + ' | ' + c.className) }; });
      console.log('  open:', JSON.stringify(open));
      check(!open.seal && open.cards.length === 3, 'Masterworks open at Mainspring 20 with three cards');
      check(open.cards.every(c => !/is-max|is-locked/.test(c)), 'no MAX / locked state on Masterworks');
      // real taps: buy Drafting Table twice, Mainspring of Stars once
      await p.evaluate(() => document.querySelector('.ws-item[data-id="drafting"]').scrollIntoView({ block: 'center' })); await settle(p);
      const w0 = await p.evaluate(() => ({ d: IDOL.S.workshop.drafting || 0, st: IDOL.S.workshop.starspring || 0, cogs: IDOL.S.res.cogs.toString() }));
      await h.tap('.ws-item[data-id="drafting"]'); await h.tap('.ws-item[data-id="drafting"]');
      await p.evaluate(() => document.querySelector('.ws-item[data-id="starspring"]').scrollIntoView({ block: 'center' })); await settle(p);
      await h.tap('.ws-item[data-id="starspring"]');
      await settle(p);
      const w1 = await p.evaluate(() => ({ d: IDOL.S.workshop.drafting || 0, st: IDOL.S.workshop.starspring || 0, cogs: IDOL.S.res.cogs.toString(), bpx: IDOL.mods(IDOL.S).blueprints.toString() }));
      console.log('  buys', JSON.stringify(w0), '->', JSON.stringify(w1));
      check(w1.d === 2 && w1.st === 1, 'real taps bought Drafting Table x2 and Mainspring of Stars x1');
      const lv = await p.evaluate(() => [...document.querySelectorAll('.ws-mw .ws-item')].map(c => c.querySelector('.ws-lvl').textContent + ' / ' + c.querySelector('.ws-item-now').textContent));
      console.log('  levels:', lv.join(' || '));
      check(/Lv 2/.test(lv[0]) && /Blueprints ×1\.56/.test(lv[0]), 'Drafting card shows Lv 2 and Blueprints x1.56');
      await p.evaluate(() => document.querySelector('.ws-mw .ws-item[data-id="drafting"]').scrollIntoView({ block: 'center' })); await settle(p);
      await p.screenshot({ path: out(vp, 'masterworks-open') });
      await p.evaluate(() => document.querySelector('.ws-mw .ws-item[data-id="starspring"]').scrollIntoView({ block: 'center' })); await settle(p);
      await p.screenshot({ path: out(vp, 'masterworks-open-2') });
      await overflow(p, vp, 'workshop open');
      await p.evaluate(() => document.querySelector('.ws-item[data-id="jewels"]').scrollIntoView({ block: 'center' })); await settle(p);
      await p.screenshot({ path: out(vp, 'workshop-jewels') });
      const jw = await p.evaluate(() => document.querySelector('.ws-item[data-id="jewels"] .ws-pct').textContent);
      check(/multiplier gain/i.test(jw), 'Jewel Bearings previews multiplier gain (' + jw + ')');
      await p.evaluate(() => IDOL.save.serialize && 0);
      errsAll.push(...h.errs); await h.ctx.close();
    }

    /* ---------- Automaton part screens ---------- */
    {
      const h = await lib.open(b, { vp }), p = h.p;
      await p.evaluate(setupFn, { heart: true, built: 5, grip: 4, reach: 5, miles: 6 });
      await p.waitForTimeout(3500);
      await h.tab('Automaton'); await settle(p);
      for (const [id, key] of [['larm', 'larm'], ['rarm', 'rarm'], ['legs', 'legs']]) {
        await p.evaluate(() => { const bk = document.querySelector('.am-back, [data-act="back"]'); });
        const ok = await h.tap('.am-chip[data-part="' + id + '"]'); await p.waitForTimeout(800);
        const txt = await p.evaluate(() => document.querySelector('.am-part:not([hidden])') ? document.querySelector('.am-part:not([hidden])').textContent.replace(/\s+/g, ' ') : document.body.textContent.slice(0, 300));
        console.log('  ' + id + ':', txt.slice(0, 520));
        await p.screenshot({ path: out(vp, 'part-' + id) });
        if (id === 'larm') { check(/Cascade teeth\s*×[\d.]+/.test(txt) && /Interval between passes/.test(txt) && /Bulk buying/.test(txt), 'Left Arm shows interval, bulk and cascade teeth'); }
        if (id === 'rarm') { check(/Blueprints from Reach\s*×[\d.]+/.test(txt) && /Needs|Online/.test(txt), 'Right Arm shows milestones and Blueprints from Reach'); }
        if (id === 'legs') { check(/Gear speed\s*×[\d.]+\s*from Miles/.test(txt), 'Legs shows Gear speed from Miles'); }
        await overflow(p, vp, 'part ' + id);
        await p.evaluate(() => { const v = document.querySelector('.am-part:not([hidden]) .am-pv'); document.querySelector('.panel:not([hidden])').scrollTop += v.getBoundingClientRect().top - 380; }); await settle(p);
        await p.screenshot({ path: out(vp, 'part-' + id + '-view') });
        await p.evaluate(() => { const v = document.querySelector('.am-part:not([hidden]) .am-pv'); document.querySelector('.panel:not([hidden])').scrollTop += v.getBoundingClientRect().top - 380 + Math.max(0, v.getBoundingClientRect().height - (innerHeight - 380 - 70)); }); await settle(p);
        await p.screenshot({ path: out(vp, 'part-' + id + '-view2') });
        await p.evaluate(() => { const bk = [...document.querySelectorAll('button')].find(x => x.offsetParent && /back|Automaton$/i.test((x.getAttribute('aria-label') || '') + x.textContent) && x.closest('.am-part')); if (bk) bk.click(); });
        await p.waitForTimeout(500);
      }
      errsAll.push(...h.errs); await h.ctx.close();
    }
  }
  /* ---------- Menagerie Fox card, Windfall text ---------- */
  for (const vp of VPS) {
    const h = await lib.open(b, { vp }), p = h.p;
    await p.evaluate(setupFn, { heart: true, built: 7 });
    await p.evaluate(() => { IDOL.S.counts.awakens = 2; IDOL.S.res.sparks = IDOL.BN.pow10(12); IDOL.dirty(IDOL.S); });
    await p.waitForTimeout(3500);
    await h.tab('Menagerie'); await settle(p);
    const fox = await p.evaluate(() => { const c = document.querySelector('.mg-case[data-id="fox"] .mg-cdesc'); if (c) c.scrollIntoView({ block: 'center' }); return c && c.textContent; });
    check(fox === 'Quick paws. Awaken keeps the Chambers, the Workshop and every fitted auto-buyer.', 'Fox card text from BAL (' + fox + ')');
    await settle(p);
    await p.screenshot({ path: out(vp, 'menagerie-fox') });
    const w = await p.evaluate(() => { const s = IDOL.S; const a = IDOL.golden.buffText(s, 'windfall'); s.workshop.gilded = 1; IDOL.dirty(s); const b = IDOL.golden.buffText(s, 'windfall'); return [a, b, IDOL.mods(s).goldDur]; });
    console.log('  windfall text', JSON.stringify(w));
    check(w[0] === '2 minutes of Ticks at once' && w[1] === '4 minutes of Ticks at once', 'Windfall text states the real seconds incl. goldDur');
    await p.evaluate(() => { IDOL.emit('golden', { type: 'tap', buff: 'windfall' }); });
    await p.waitForTimeout(500);
    errsAll.push(...h.errs); await h.ctx.close();
  }
  await b.close();
  console.log(errsAll.length ? 'CONSOLE ERRORS:\n' + errsAll.join('\n') : 'zero console errors');
  check(errsAll.length === 0, 'zero console errors');
  process.exit(fails ? 1 : 0);
})();
