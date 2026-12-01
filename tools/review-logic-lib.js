/* shared loader for review-logic-* scripts: loads the DOM-free sources in order */
'use strict';
const path = require('path');
['00-bignum.js','01-format.js','02-balance.js','03-state.js','04-sim.js','05-layers.js','06-body.js','07-endgame.js','10-save.js']
  .forEach(f => require(path.join(__dirname, '..', 'src', f)));
module.exports = globalThis.IDOL;
