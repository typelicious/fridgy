/* Fridgy v2 - app shell. Implemented by UI-001. */
'use strict';

var FridgyApp = (function () {
  var SCREENS = ['s0a', 's0b', 's1', 's2', 's3'];

  function mount() {
    var root = document.getElementById('app');
    var requested = new URLSearchParams(window.location.search).get('screen');
    var screen = SCREENS.indexOf(requested) === -1 ? 's1' : requested;
    root.dataset.screen = screen;
    document.documentElement.dataset.fridgyShell = 'ready';
    return { root: root, screen: screen };
  }

  return { screen: mount().screen };
})();
