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

  // An explicit ?screen= wins. Otherwise a first-time visitor starts at the
  // two-step onboarding (when it exists) and a returning one at S1.
  function requestedScreen(state) {
    var name = new URLSearchParams(window.location.search).get('screen');
    if (SCREENS.indexOf(name) !== -1) return name;
    // S0a registers after the shell's first render; ui-onboarding.js draws it
    // as soon as it loads (its own late hook), so no existence check here.
    return onboardingDone(state) ? 's1' : 's0a';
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

    var first = requestedScreen(ctx.state);
    render(root, ctx, first);
    // `#stats` (MEAS-002): the fragment alone selects the stats view. The
    // module registers FridgyUI.stats later (index.html loads it last), so
    // the shell shows the frame by the fragment and the module paints into
    // it once it loads. An explicit ?screen= other than s1 still wins.
    var explicitScreen = new URLSearchParams(window.location.search).get('screen');
    var plainLoad = SCREENS.indexOf(explicitScreen) === -1 || explicitScreen === 's1';
    if (plainLoad && window.location.hash === '#stats') {
      root.textContent = '';
      root.dataset.screen = 'stats';
      root.classList.remove('hidden');
    }
    document.documentElement.dataset.fridgyShell = 'ready';
    return ctx;
  }

  return mount();
})();

/* Decorative art: an emoji per ingredient and per recipe. Purely visual
   (aria-hidden at the call sites); the names stay the source of meaning. */
var FridgyArt = (function () {
  var INGREDIENTS = [
    [/egg/, '\uD83E\uDD5A'], [/tomato/, '\uD83C\uDF45'], [/spinach|lettuce|kale|salad|arugula|rocket/, '\uD83E\uDD6C'],
    [/cheese|cheddar|mozzarella|feta|parmesan|halloumi/, '\uD83E\uDDC0'], [/milk|cream|yog/, '\uD83E\uDD5B'],
    [/butter/, '\uD83E\uDDC8'], [/onion|shallot|leek/, '\uD83E\uDDC5'], [/garlic/, '\uD83E\uDDC4'],
    [/potato/, '\uD83E\uDD54'], [/carrot/, '\uD83E\uDD55'], [/pepper|chili|chilli/, '\uD83E\uDED1'],
    [/mushroom/, '\uD83C\uDF44'], [/rice/, '\uD83C\uDF5A'], [/pasta|spaghetti|penne|noodle/, '\uD83C\uDF5D'],
    [/bread|toast|baguette/, '\uD83C\uDF5E'], [/chicken|turkey/, '\uD83C\uDF57'], [/beef|mince|steak|pork|bacon|ham/, '\uD83E\uDD69'],
    [/fish|salmon|tuna|cod/, '\uD83D\uDC1F'], [/shrimp|prawn/, '\uD83C\uDF64'], [/bean|chickpea|lentil|pea\b/, '\uD83E\uDED8'],
    [/corn/, '\uD83C\uDF3D'], [/avocado/, '\uD83E\uDD51'], [/lemon|lime/, '\uD83C\uDF4B'], [/apple/, '\uD83C\uDF4E'],
    [/banana/, '\uD83C\uDF4C'], [/olive|oil/, '\uD83E\uDED2'], [/cucumber|zucchini|courgette/, '\uD83E\uDD52'],
    [/broccoli|cabbage/, '\uD83E\uDD66']
  ];
  var RECIPES = [
    [/toast|sandwich|wrap/, '\uD83E\uDD6A'], [/salad/, '\uD83E\uDD57'], [/omelet|omelette|egg|frittata|scramble/, '\uD83C\uDF73'],
    [/pasta|spaghetti|noodle/, '\uD83C\uDF5D'], [/stew|soup|chili|curry|ragu|ragout/, '\uD83C\uDF72'], [/rice|risotto|paella/, '\uD83C\uDF5A'],
    [/skillet|pan|saute|stir/, '\uD83E\uDD58'], [/pizza/, '\uD83C\uDF55']
  ];
  function pick(table, name, fallback) {
    var n = String(name || '').toLowerCase();
    for (var i = 0; i < table.length; i += 1) if (table[i][0].test(n)) return table[i][1];
    return fallback;
  }
  function hash(name) {
    var h = 0, n = String(name || '');
    for (var i = 0; i < n.length; i += 1) h = (h * 31 + n.charCodeAt(i)) >>> 0;
    return h;
  }
  return {
    ingredient: function (name) { return pick(INGREDIENTS, name, '\uD83E\uDD58'); },
    recipe: function (name) { return pick(RECIPES, name, '\uD83C\uDF7D\uFE0F'); },
    tone: function (name) { return hash(name) % 4; }
  };
})();

/* Tab bar of the app frame: Fridge (S1), Tonight (S2) and the Preferences
   sheet. Only real screens are linked; the bar is hidden during onboarding.
   The frame is optional markup: without it nothing happens. */
var FridgyNav = (function () {
  if (typeof document !== 'object' || !document || typeof document.querySelector !== 'function' ||
      typeof MutationObserver !== 'function' || typeof FridgyApp !== 'object' || !FridgyApp) return null;
  var device = document.querySelector('.device');
  var bar = document.querySelector('.tabbar');
  var root = document.getElementById('app');
  if (!device || !bar || !root) return null;
  var tabs = [].slice.call(bar.querySelectorAll('[data-tab]'));
  var last = 's1';

  function tabFor(screen) {
    if (screen === 's1') return 's1';
    if (screen === 's2' || screen === 's3') return 's2';
    return null;
  }
  function mark(name) {
    tabs.forEach(function (tab) {
      if (tab.getAttribute('data-tab') === name) tab.setAttribute('aria-current', 'page');
      else tab.removeAttribute('aria-current');
    });
  }
  function sync() {
    var screen = root.dataset.screen || 's1';
    device.dataset.screen = screen;
    var name = tabFor(screen);
    if (name) { last = name; mark(name); }
  }
  new MutationObserver(sync).observe(root, { attributes: true, attributeFilter: ['data-screen'] });

  tabs.forEach(function (tab) {
    tab.addEventListener('click', function () {
      var name = tab.getAttribute('data-tab');
      if (name !== 'prefs') { FridgyApp.navigate(name); return; }
      var ui = (typeof FridgyUI === 'object' && FridgyUI) ? FridgyUI : null;
      if (!ui || typeof ui.preferences !== 'function') return;
      mark('prefs');
      ui.preferences(FridgyApp, {
        onChange: function () {},
        onClose: function () { FridgyApp.navigate(last); }
      });
    });
  });
  sync();
  return { sync: sync };
})();

