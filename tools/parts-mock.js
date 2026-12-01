/* throwaway harness: real state, a stub Automaton panel (only when 34-automaton.js is absent) that mounts the part views. */
(function (I) {
  'use strict';
  try { localStorage.clear(); } catch (e) { /* ignore */ }
  var orig = I.newState;
  I.save.load = function () { return null; };
  if (!I.ui.panels.automaton) {
    I.ui.panels.automaton = {
      mount: function (el) {
        var self = this; self.boxes = {};
        ['legs', 'spine', 'head'].forEach(function (k) {
          var b = document.createElement('div'); b.setAttribute('data-part', k); b.hidden = true; el.appendChild(b);
          self.boxes[k] = b; I.ui.partViews[k].mount(b);
        });
        self.cur = 'legs'; self.boxes.legs.hidden = false;
      },
      update: function (s) { var v = I.ui.partViews[this.cur]; if (v) v.update(s); },
      go: function (k) { var self = this; Object.keys(this.boxes).forEach(function (n) { self.boxes[n].hidden = n !== k; }); this.cur = k; if (I.ui.partViews[k]) I.ui.partViews[k].update(I.S); }
    };
  }
  void orig;
})(globalThis.IDOL);
