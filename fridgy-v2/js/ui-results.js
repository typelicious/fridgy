/* Fridgy v2 - S2 results screen. Implemented by UI-004 and UI-006.
   One row per ranked recipe: name, minutes and "have X of Y" - no percentage
   score, never a "Synergy" label. A state line under the title is always
   visible and doubles as the way into the Preferences sheet. Zero matches
   and fully-hidden matches each get one calm message and one button. The
   recipe name is read from the catalog by id; ranking itself comes from
   FridgyCore.rank (CORE-002) and persistence from js/store.js. */
'use strict';

var FridgyUI = (typeof FridgyUI === 'object' && FridgyUI) ? FridgyUI : {};

FridgyUI.s2 = (function () {
  var NO_FILTERS = 'No filters set';
  var CHANGE = 'change';
  var EMPTY_TEXT = 'Nothing matches yet. Try adding staples like eggs, rice or pasta.';
  var HIDDEN_TEXT = 'Your filters hide everything. Change filters.';
  var NOTICE_TEXT = 'Changes here will not be kept on this device.';
  var TIME_LABEL = 'Time tonight';
  var TIME_OPTIONS = [45, 30, 15];
  var TIME_DEFAULT = 45;
  var TIME_CHECK = '\u2713 ';

  // Session-only (assumption A-12): the chosen time cap is never persisted,
  // so it lives in this closure and resets to the default on every load.
  var selectedMinutes = TIME_DEFAULT;

  // Display labels for the catalog vocabulary (diet[], avoid[]).
  var DIET_LABELS = { vegan: 'Vegan', vegetarian: 'Vegetarian', pescatarian: 'Pescatarian', meat: 'Meat' };
  var AVOID_LABELS = { nuts: 'no nuts', shellfish: 'no shellfish', gluten: 'no gluten', dairy: 'no dairy', eggs: 'no eggs' };

  function el(tag, className, text) {
    var node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined) node.textContent = text;
    return node;
  }

  function prefs(ctx) {
    if (!ctx.state.prefs || typeof ctx.state.prefs !== 'object') {
      ctx.state.prefs = { diet: '', avoid: [], onboardingDone: false };
    }
    if (!Array.isArray(ctx.state.prefs.avoid)) ctx.state.prefs.avoid = [];
    return ctx.state.prefs;
  }

  function inventory(ctx) {
    return Array.isArray(ctx.state.inventory) ? ctx.state.inventory : [];
  }

  // A filter is in effect when a diet is chosen or any avoid tag is set.
  function hasFilters(p) {
    return (typeof p.diet === 'string' && p.diet !== '') || p.avoid.length > 0;
  }

  function dietLabel(value) {
    return DIET_LABELS[value] || value;
  }

  function avoidLabel(value) {
    return AVOID_LABELS[value] || ('no ' + value);
  }

  // "Vegetarian · no nuts · change" when filters are set, otherwise
  // "No filters set · change". An optional time segment (UI-006) sits before
  // " · change"; without it the lines above are unchanged.
  function stateLine(ctx, timeLabel) {
    var p = prefs(ctx);
    var parts = [];
    if (hasFilters(p)) {
      if (p.diet) parts.push(dietLabel(p.diet));
      p.avoid.forEach(function (tag) { parts.push(avoidLabel(tag)); });
    } else {
      parts.push(NO_FILTERS);
    }
    if (timeLabel) parts.push(timeLabel);
    parts.push(CHANGE);
    return parts.join(' \u00b7 ');
  }

  // The state line only mentions time when the cap is below the default.
  function timeSegment(minutes) {
    return minutes < TIME_DEFAULT ? 'up to ' + minutes + ' min' : null;
  }

  // rank() returns { id, have[], missing[], staplesAssumed[], coverage,
  // minutes }; the row text needs the recipe name, read from the catalog.
  function namesById() {
    var map = Object.create(null);
    var catalog = (typeof FridgyCatalog !== 'undefined' && FridgyCatalog) ? FridgyCatalog : null;
    var recipes = catalog && Array.isArray(catalog.recipes) ? catalog.recipes : [];
    recipes.forEach(function (recipe) {
      map[recipe.id] = recipe.name;
    });
    return map;
  }

  // S3 (ui-recipe.js) paints the full recipe: name, ingredients, steps,
  // diet/avoid tags. rank() only returns the id and the match, so the open
  // action resolves the whole recipe here by id before handing it to S3.
  function recipeById() {
    var map = Object.create(null);
    var catalog = (typeof FridgyCatalog !== 'undefined' && FridgyCatalog) ? FridgyCatalog : null;
    var recipes = catalog && Array.isArray(catalog.recipes) ? catalog.recipes : [];
    recipes.forEach(function (recipe) {
      map[recipe.id] = recipe;
    });
    return map;
  }

  function rankResults(ctx) {
    var core = (typeof FridgyCore !== 'undefined' && FridgyCore) ? FridgyCore : null;
    var catalog = (typeof FridgyCatalog !== 'undefined' && FridgyCatalog) ? FridgyCatalog : null;
    if (!core || typeof core.rank !== 'function' || !catalog) return [];
    return core.rank(inventory(ctx), prefs(ctx), catalog, { maxMinutes: selectedMinutes }) || [];
  }

  // Every otherwise-matching recipe is hidden. A diet/avoid filter is the
  // hide-everything case whenever the fridge itself still matches. A lower
  // time cap (UI-006) only counts when it drops a result the default cap
  // would have shown - a fridge that already has no match at the default is
  // the plain zero-match case (UI-004 criterion 2), not a hidden one.
  function filtersHideAll(ctx) {
    var core = (typeof FridgyCore !== 'undefined' && FridgyCore) ? FridgyCore : null;
    var catalog = (typeof FridgyCatalog !== 'undefined' && FridgyCatalog) ? FridgyCatalog : null;
    if (!core || typeof core.rank !== 'function' || !catalog) return false;
    var unfiltered = core.rank(inventory(ctx), {}, catalog) || [];
    if (!unfiltered.length) return false;
    if (hasFilters(prefs(ctx))) return true;
    if (selectedMinutes >= TIME_DEFAULT) return false;
    var atDefault = core.rank(inventory(ctx), prefs(ctx), catalog, { maxMinutes: TIME_DEFAULT }) || [];
    return atDefault.length > 0;
  }

  function resultRow(result, names, onOpen) {
    var recipeName = names[result.id] || result.id;
    var total = result.have.length + result.missing.length;
    var row = el('button', 'results-row');
    row.type = 'button';
    row.setAttribute('data-recipe-id', result.id);
    // Decorative art is drawn by CSS from these attributes (never part of the row's text).
    row.setAttribute('data-emoji', typeof FridgyArt === 'object' ? FridgyArt.recipe(recipeName) : '');
    row.setAttribute('data-tone', String(typeof FridgyArt === 'object' ? FridgyArt.tone(recipeName) : 0));
    row.appendChild(el('span', 'results-name', recipeName));
    row.appendChild(el('span', 'results-meta',
      result.minutes + ' min \u00b7 have ' + result.have.length + ' of ' + total));
    // Coverage as dots (not a percentage): one dot per ingredient, filled when you have it.
    var dots = el('span', 'results-dots');
    dots.setAttribute('aria-hidden', 'true');
    for (var d = 0; d < total && d < 12; d += 1) {
      dots.appendChild(el('i', d < result.have.length ? 'dot is-have' : 'dot'));
    }
    row.appendChild(dots);
    row.addEventListener('click', function () {
      if (typeof onOpen === 'function') onOpen(result);
    });
    return row;
  }

  function screen(ctx, options) {
    var opts = options || {};
    var timeLabel = opts.timeLabel !== undefined ? opts.timeLabel : timeSegment(selectedMinutes);
    ctx.root.textContent = '';

    var header = el('header', 'results-header');
    header.appendChild(el('h1', 'screen-title', 'Tonight'));

    // Criterion 1: the state line is always visible and opens Preferences.
    var line = el('button', 'results-subtitle', stateLine(ctx, timeLabel));
    line.type = 'button';
    line.setAttribute('aria-label', stateLine(ctx, timeLabel) + ': edit preferences');
    line.addEventListener('click', function () {
      openPreferences(ctx, opts);
    });
    header.appendChild(line);
    ctx.root.appendChild(header);

    // Criterion 4: a blocking storage status is said in one plain line.
    if (ctx.status === 'memory' || ctx.status === 'readonly') {
      ctx.root.appendChild(el('p', 'results-notice', NOTICE_TEXT));
    }

    var results = rankResults(ctx);
    if (results.length) {
      var list = el('ul', 'recipe-list');
      var names = namesById();
      results.forEach(function (result) {
        var li = el('li');
        li.appendChild(resultRow(result, names, function (chosen) {
          openRecipe(ctx, chosen, opts);
        }));
        list.appendChild(li);
      });
      ctx.root.appendChild(list);
      return;
    }

    // Criterion 3: filters (or the time cap) hide every match - offer the
    // existing Preferences sheet, no new screen.
    if (filtersHideAll(ctx) || opts.hiddenByFilters === true) {
      ctx.root.appendChild(el('p', 'results-empty', HIDDEN_TEXT));
      var changeFilters = el('button', 'btn-secondary results-change-filters', 'Change filters');
      changeFilters.type = 'button';
      changeFilters.addEventListener('click', function () {
        openPreferences(ctx, opts);
      });
      ctx.root.appendChild(changeFilters);
      return;
    }

    // Criterion 2: nothing matches at all - one hint and one way back to S1.
    ctx.root.appendChild(el('p', 'results-empty', EMPTY_TEXT));
    var back = el('button', 'btn-secondary results-back', 'Update my fridge');
    back.type = 'button';
    back.addEventListener('click', function () {
      ctx.navigate('s1');
    });
    ctx.root.appendChild(back);
  }

  function openPreferences(ctx, opts) {
    var ui = (typeof FridgyUI === 'object' && FridgyUI) ? FridgyUI : {};
    if (!ui.preferences) return;
    ui.preferences(ctx, {
      onChange: function () {
        // Re-rank into the same S2 list the sheet was opened from.
        if (typeof opts.onChange === 'function') opts.onChange();
        screen(ctx, opts);
        // UI-003's sheet re-renders synchronously after this callback, so
        // re-attach the time section once that paint has settled.
        setTimeout(function () { renderTimeSection(ctx, opts); }, 0);
      },
      onClose: function () {
        screen(ctx, opts);
      }
    });
    // The Preferences sheet is owned by UI-003 and clears ctx.root before it
    // paints; the time section is appended once the sheet is in place.
    renderTimeSection(ctx, opts);
  }

  // Find-and-remove any existing time section before adding a fresh one, so
  // the async re-inject never stacks a duplicate on a sheet that already has
  // one (UI-003 clears root on its own re-renders, so this is only a guard).
  function removeTimeSection() {
    var root = (typeof FridgyApp === 'object' && FridgyApp && FridgyApp.root) ? FridgyApp.root : null;
    if (!root) return;
    var node = root.all ? root.all().find(function (el) { return el.getAttribute && el.getAttribute('data-time-chips'); }) : null;
    if (!node || !node.parentNode || typeof node.parentNode.removeChild !== 'function') return;
    node.parentNode.removeChild(node);
  }

  function timeChip(ctx, opts, minutes) {
    var selected = minutes === selectedMinutes;
    var chip = el('button', selected ? 'onboarding-chip is-selected' : 'onboarding-chip',
      (selected ? TIME_CHECK : '') + minutes + ' min');
    chip.type = 'button';
    chip.setAttribute('data-time-option', String(minutes));
    chip.setAttribute('aria-pressed', selected ? 'true' : 'false');
    chip.addEventListener('click', function () {
      // Only a different value does anything; the sheet stays open and the
      // shifted check mark is the feedback. The caller's onChange re-ranks.
      if (minutes === selectedMinutes) return;
      selectedMinutes = minutes;
      if (typeof opts.onChange === 'function') opts.onChange();
      openPreferences(ctx, opts);
    });
    return chip;
  }

  function renderTimeSection(ctx, opts) {
    var root = ctx.root;
    if (!root || !root.appendChild) return;
    removeTimeSection();
    var section = el('div', 'results-time');
    section.setAttribute('data-time-chips', '');
    var heading = document.createElement('h2');
    heading.className = 'results-time-title';
    heading.textContent = TIME_LABEL;
    section.appendChild(heading);
    var group = el('div', 'onboarding-chips');
    group.setAttribute('role', 'group');
    group.setAttribute('aria-label', TIME_LABEL);
    TIME_OPTIONS.forEach(function (minutes) {
      group.appendChild(timeChip(ctx, opts, minutes));
    });
    section.appendChild(group);
    root.appendChild(section);
  }

  // Criterion 5 (UI-006): opening S3 records whether a lower time cap was in
  // force. MEAS-001 appends the cookLog entry; until it lands this only keeps
  // the session flag (timeFilter is session-only, never persisted, A-12).
  function recordTimeFilter(ctx) {
    ctx.state.timeFilter = selectedMinutes < TIME_DEFAULT;
  }

  // Criterion 5 (UI-004): one click opens S3; the back action returns here.
  function openRecipe(ctx, result, opts) {
    var ui = (typeof FridgyUI === 'object' && FridgyUI) ? FridgyUI : {};
    recordTimeFilter(ctx);
    var recipes = recipeById();
    var full = recipes[result.id] || { id: result.id, name: result.id, minutes: result.minutes, diet: [], avoid: [], ingredients: [], steps: [] };
    var openS3 = function () {
      if (typeof opts.onOpen === 'function') {
        opts.onOpen(result);
        return;
      }
      if (ui.s3) ui.s3(ctx, { recipe: full, result: result, back: function () { screen(ctx, opts); } });
    };
    openS3();
  }

  function s2(ctx, options) {
    screen(ctx, options);
  }

  // Mirrors the other screens: index.html loads app.js first, so an S2 that
  // mounted before this file exists is still empty. Render it now, unless
  // something else drew it in the meantime.
  s2.rerender = function () {
    if (typeof FridgyApp !== 'object' || !FridgyApp || !FridgyApp.root) return;
    var root = FridgyApp.root;
    if (root.dataset.screen !== 's2') return;
    function rerender() {
      if (FridgyApp.root.dataset.screen !== 's2') return;
      if (FridgyApp.root.children.length) return;
      FridgyApp.navigate('s2');
    }
    if (document.readyState === 'loading') {
      document.addEventListener('DOMContentLoaded', rerender);
    } else {
      rerender();
    }
  };

  return s2;
})();

if (typeof document !== 'undefined' && FridgyUI.s2 && typeof FridgyUI.s2.rerender === 'function') {
  FridgyUI.s2.rerender();
}
