/* Fridgy v2 - app shell. Implemented by UI-001.
   Owns the single #app frame, loads the shared state once and routes
   ?screen= to the screen modules. The data block (index.html, `data:start`)
   loads before this file; js/store.js owns persistence and validation. */
'use strict';

var FridgyApp = (function () {
  var SCREENS = ['s0a', 's0b', 's1', 's2', 's3', 'stats'];
  var DATA = (typeof FridgyData !== 'undefined') ? FridgyData : { storageKey: 'fridgy.v2', schemaVersion: 1 };
  // Time tonight is session-only (UI-006, assumption A-12): never persisted.
  var SESSION_ONLY = ['timeFilter'];
  // Shape every screen can rely on while js/store.js is unavailable.
  var MEMORY_STATE = {
    schemaVersion: 1,
    inventory: [],
    prefs: { diet: '', avoid: [], onboardingDone: false },
    cookLog: []
  };

  function appRoot() {
    return document.getElementById('app');
  }

  // Only changed keys need writing; keeping session-only fields out of the
  // record keeps the store's schemaVersion 1 shape.
  function persisted(state) {
    var copy = {};
    Object.keys(state || {}).forEach(function (key) {
      if (SESSION_ONLY.indexOf(key) === -1) {
        copy[key] = state[key];
      }
    });
    return copy;
  }

  function requestedScreen() {
    var name = new URLSearchParams(window.location.search).get('screen');
    return SCREENS.indexOf(name) === -1 ? 's1' : name;
  }

  // Single entry into the shared store. Until DATA-003 lands js/store.js the
  // shell keeps its state in memory and reports store.status = 'memory'.
  function openStore() {
    var store = typeof FridgyStore !== 'undefined' ? FridgyStore : null;
    // js/store.js owns the storage key and reports a foreign record as
    // 'readonly'; only 'ok' may be written back.
    var writable = !!store && store.status === 'ok';
    var state = store ? store.load() : MEMORY_STATE;
    if (!state || typeof state !== 'object') state = {};
    return {
      state: state,
      status: store ? store.status : 'memory',
      save: function () {
        return writable ? store.save(persisted(state)) : null;
      },
      reset: function () {
        return store ? store.reset() : null;
      }
    };
  }

  function onboardingDone(state) {
    return !!(state && state.prefs && state.prefs.onboardingDone === true);
  }

  // A screen module registers itself as FridgyUI[name](ctx) and renders into
  // ctx.root. Screens that are not implemented yet stay empty.
  function render(root, ctx, screen) {
    var ui = (typeof FridgyUI === 'object' && FridgyUI) ? FridgyUI : {};
    root.dataset.screen = screen;
    if (typeof ui[screen] === 'function') {
      // A screen that hid the frame earlier must not keep it hidden.
      if (root.classList && typeof root.classList.remove === 'function') {
        root.classList.remove('hidden');
      }
      ui[screen](ctx);
    } else {
      root.textContent = '';
      // A screen no module draws yet (S0b, S2) keeps the shell's first text:
      // take it off the screen so the next painted screen is what the user
      // sees. The shell keeps the same element so a module can draw into it.
      root.classList.add('hidden');
    }
  }

  function mount() {
    var root = appRoot();
    var store = openStore();
    var ctx = {
      root: root,
      state: store.state,
      status: store.status,
      save: store.save,
      reset: store.reset
    };

    // S0a/S0b never show once onboarding is done, even for an explicit
    // ?screen= or a late Skip/Next: the record decides, not the URL.
    ctx.navigate = function (name) {
      if (SCREENS.indexOf(name) === -1) return;
      if ((name === 's0a' || name === 's0b') && onboardingDone(ctx.state)) {
        name = 's1';
      }
      render(root, ctx, name);
    };

    render(root, ctx, requestedScreen());
    // `#stats` (MEAS-002): the fragment alone selects the stats view. The
    // module registers FridgyUI.stats later (index.html loads it last), so
    // the shell shows the frame by the fragment and the module paints into
    // it once it loads.
    if (requestedScreen() === 's1' && window.location.hash === '#stats') {
      root.textContent = '';
      root.dataset.screen = 'stats';
      root.classList.remove('hidden');
    }
    document.documentElement.dataset.fridgyShell = 'ready';
    return ctx;
  }

  return mount();
})();
