/* Fridgy v2 - first-launch onboarding, S0a (diet) and S0b (avoid). UI-003.
   Two optional steps; neither has a required field. Every tap is persisted
   immediately, so Skip, Skip all and a reload in between never lose a choice.
   Once the last step is done or skipped the record carries
   prefs.onboardingDone = true and the shell no longer asks for ?screen=s0a
   or ?screen=s0b. Diet and avoid values are the catalog vocabulary
   (js/catalog.js), lowercase, so CORE-002 ranking reads them unchanged. */
'use strict';

var FridgyUI = (typeof FridgyUI === 'object' && FridgyUI) ? FridgyUI : {};

FridgyUI.onboarding = (function () {
  var PROMISE = "Tell Fridgy what's in your fridge. Get dinner for tonight.";
  var NOTE = 'Takes 10 seconds. Change anytime.';
  var AVOID_LINE = 'We hide recipes that list these. Always check labels.';
  var BLOCKED = ['readonly', 'memory'];

  // Options are [label, stored value]; None is the empty choice.
  var DIETS = [
    ['None', ''],
    ['Vegetarian', 'vegetarian'],
    ['Vegan', 'vegan']
  ];
  var AVOIDS = [
    ['Nuts', 'nuts'],
    ['Shellfish', 'shellfish'],
    ['Gluten', 'gluten'],
    ['Dairy', 'dairy'],
    ['Eggs', 'eggs'],
    ['None', '']
  ];

  function store() {
    return typeof FridgyStore !== 'undefined' ? FridgyStore : null;
  }

  function prefs(ctx) {
    if (!ctx.state.prefs || typeof ctx.state.prefs !== 'object') {
      ctx.state.prefs = { diet: '', avoid: [], onboardingDone: false };
    }
    if (!Array.isArray(ctx.state.prefs.avoid)) ctx.state.prefs.avoid = [];
    return ctx.state.prefs;
  }

  // A foreign record (readonly) or a throwing storage (memory) never sees a
  // write; the step still works on the in-memory state and still advances.
  function write(ctx) {
    var s = store();
    if (!s || BLOCKED.indexOf(s.status) !== -1) return;
    s.save(ctx.state);
  }

  function heading(text, className) {
    var node = document.createElement('h1');
    node.className = className;
    node.textContent = text;
    return node;
  }

  function paragraph(text, className) {
    var node = document.createElement('p');
    if (className) node.className = className;
    node.textContent = text;
    return node;
  }

  function action(label, kind) {
    var node = document.createElement('button');
    node.type = 'button';
    node.className = 'onboarding-action ' + kind;
    node.textContent = label;
    return node;
  }

  // Step 0 hands over to step 1; step 1 marks onboarding done (keeping the
  // choices tapped so far) and opens S1.
  function next(ctx, from) {
    if (from === 's0b') {
      prefs(ctx).onboardingDone = true;
      write(ctx);
    }
    ctx.navigate(from === 's0a' ? 's0b' : 's1');
  }

  // Skip keeps only what was tapped before it, so skipping a step never sets
  // its filter. On step 0 it skips the diet question; on step 1 it finishes.
  function skip(ctx, from) {
    if (from === 's0a') prefs(ctx).diet = '';
    write(ctx);
    next(ctx, from);
  }

  // Next and Skip share one row and one flex basis, so they are the same
  // size; only the colour tells them apart.
  function actionsRow(ctx, from) {
    var row = document.createElement('div');
    row.className = 'onboarding-actions';
    var nextButton = action('Next', 'btn-primary');
    var skipButton = action('Skip', 'btn-secondary');
    nextButton.addEventListener('click', function () {
      next(ctx, from);
    });
    skipButton.addEventListener('click', function () {
      skip(ctx, from);
    });
    row.appendChild(nextButton);
    row.appendChild(skipButton);
    return row;
  }

  function chip(label, selected, onTap) {
    var node = document.createElement('button');
    node.type = 'button';
    node.className = selected ? 'onboarding-chip is-selected' : 'onboarding-chip';
    node.textContent = label;
    node.setAttribute('aria-pressed', selected ? 'true' : 'false');
    node.addEventListener('click', onTap);
    return node;
  }

  function chipGroup(label, options, isSelected, onTap) {
    var group = document.createElement('div');
    group.className = 'onboarding-chips';
    group.setAttribute('role', 'group');
    group.setAttribute('aria-label', label);
    options.forEach(function (option) {
      var selected = isSelected(option[1]);
      var node = chip(option[0], selected, function () {
        onTap(option[1], selected);
      });
      group.appendChild(node);
    });
    return group;
  }

  function renderDiet(ctx) {
    var chosen = prefs(ctx).diet;
    return chipGroup('Diet', DIETS, function (value) {
      return (value || '') === (chosen || '');
    }, function (value) {
      // Tapping the selected diet again clears it; None is always empty.
      prefs(ctx).diet = value && value !== chosen ? value : '';
      write(ctx);
      ctx.navigate('s0a');
    });
  }

  function renderAvoid(ctx) {
    var list = prefs(ctx).avoid;
    return chipGroup('Avoid', AVOIDS, function (value) {
      return value ? list.indexOf(value) !== -1 : list.length === 0;
    }, function (value) {
      var current = prefs(ctx).avoid;
      if (!value) {
        prefs(ctx).avoid = [];
      } else {
        var index = current.indexOf(value);
        if (index === -1) current.push(value);
        else current.splice(index, 1);
      }
      write(ctx);
      ctx.navigate('s0b');
    });
  }

  function s0a(ctx) {
    // Onboarding already finished (a late Skip/Next); the shell sends the
    // first screen to S1 instead.
    if (prefs(ctx).onboardingDone === true) {
      ctx.navigate('s1');
      return;
    }
    ctx.root.textContent = '';
    ctx.root.appendChild(heading(PROMISE, 'screen-title onboarding-promise'));
    ctx.root.appendChild(paragraph(NOTE, 'muted'));

    var question = document.createElement('h2');
    question.className = 'onboarding-question';
    question.textContent = 'Any diet?';
    ctx.root.appendChild(question);
    ctx.root.appendChild(renderDiet(ctx));
    ctx.root.appendChild(actionsRow(ctx, 's0a'));

    var skipAll = action('Skip all', 'onboarding-skip-all');
    skipAll.addEventListener('click', function () {
      var p = prefs(ctx);
      p.diet = '';
      p.avoid = [];
      p.onboardingDone = true;
      write(ctx);
      ctx.navigate('s1');
    });
    ctx.root.appendChild(skipAll);
  }

  function s0b(ctx) {
    if (prefs(ctx).onboardingDone === true) {
      ctx.navigate('s1');
      return;
    }
    ctx.root.textContent = '';
    ctx.root.appendChild(heading('Avoid', 'screen-title onboarding-title'));
    ctx.root.appendChild(paragraph(AVOID_LINE, 'onboarding-avoid-line'));
    ctx.root.appendChild(renderAvoid(ctx));
    ctx.root.appendChild(actionsRow(ctx, 's0b'));
  }

  // The Preferences sheet edits the same diet/avoid filters as onboarding,
  // reachable from S2. UI-004 owns S2 and supplies ``onChange``; UI-003 owns
  // the sheet itself so the two never touch the same file. A tap flips the
  // filter, persists it and re-ranks synchronously through FridgyCore.rank,
  // so the caller can observe the new result list well within 100 ms.
  function preferences(ctx, options) {
    var opts = options || {};
    ctx.root.textContent = '';

    ctx.root.appendChild(heading('Preferences', 'screen-title onboarding-title'));

    var dietHeading = document.createElement('h2');
    dietHeading.className = 'onboarding-question';
    dietHeading.textContent = 'Any diet?';
    ctx.root.appendChild(dietHeading);
    ctx.root.appendChild(renderPrefsDiet(ctx, opts));

    var avoidHeading = document.createElement('h2');
    avoidHeading.className = 'onboarding-question';
    avoidHeading.textContent = 'Avoid';
    ctx.root.appendChild(avoidHeading);
    ctx.root.appendChild(paragraph(AVOID_LINE, 'onboarding-avoid-line'));
    ctx.root.appendChild(renderPrefsAvoid(ctx, opts));

    var done = action('Done', 'btn-primary onboarding-prefs-done');
    done.addEventListener('click', function () {
      if (typeof opts.onClose === 'function') opts.onClose();
    });
    ctx.root.appendChild(done);
  }

  function reRank(ctx, opts) {
    if (typeof opts.onChange !== 'function') return;
    var changedAt = Date.now();
    var result = rankNow(ctx);
    opts.onChange(result, changedAt);
  }

  // Recompute the ranked list with the current inventory, prefs and catalog.
  // Falls back to an empty list when ranking is unavailable (e.g. before
  // CORE-002 or the catalog load), so the sheet still works in isolation.
  function rankNow(ctx) {
    if (typeof FridgyCore !== 'undefined' && typeof FridgyCore.rank === 'function') {
      return FridgyCore.rank(ctx.state.inventory, prefs(ctx), FridgyCatalog);
    }
    return [];
  }

  function renderPrefsDiet(ctx, opts) {
    var chosen = prefs(ctx).diet;
    return chipGroup('Diet', DIETS, function (value) {
      return (value || '') === (chosen || '');
    }, function (value) {
      prefs(ctx).diet = value && value !== chosen ? value : '';
      write(ctx);
      reRank(ctx, opts);
      preferences(ctx, opts);
    });
  }

  function renderPrefsAvoid(ctx, opts) {
    var list = prefs(ctx).avoid;
    return chipGroup('Avoid', AVOIDS, function (value) {
      return value ? list.indexOf(value) !== -1 : list.length === 0;
    }, function (value) {
      var current = prefs(ctx).avoid.slice();
      if (!value) {
        prefs(ctx).avoid = [];
      } else {
        var index = current.indexOf(value);
        if (index === -1) current.push(value);
        else current.splice(index, 1);
      }
      prefs(ctx).avoid = current;
      write(ctx);
      reRank(ctx, opts);
      preferences(ctx, opts);
    });
  }

  return { s0a: s0a, s0b: s0b, preferences: preferences };
})();

FridgyUI.preferences = function (ctx, options) {
  FridgyUI.onboarding.preferences(ctx, options);
};

FridgyUI.s0a = function (ctx) {
  FridgyUI.onboarding.s0a(ctx);
};

FridgyUI.s0b = function (ctx) {
  FridgyUI.onboarding.s0b(ctx);
};

// index.html loads js/app.js first, so the first render ran before these
// screens existed and #app is still empty. Re-run it now, but only when the
// shell is still on an onboarding screen and nothing drew it yet.
(function () {
  if (typeof FridgyApp !== 'object' || !FridgyApp) return;
  function rerender() {
    var root = document.getElementById('app');
    var screen = root && root.dataset.screen;
    if ((screen !== 's0a' && screen !== 's0b') || root.children.length) return;
    FridgyApp.navigate(screen);
  }
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', rerender);
  } else {
    rerender();
  }
})();
