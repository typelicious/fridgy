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

  function rankResults(ctx) {
    var core = (typeof FridgyCore !== 'undefined' && FridgyCore) ? FridgyCore : null;
    var catalog = (typeof FridgyCatalog !== 'undefined' && FridgyCatalog) ? FridgyCatalog : null;
    if (!core || typeof core.rank !== 'function' || !catalog) return [];
    return core.rank(inventory(ctx), prefs(ctx), catalog) || [];
  }

  // Every otherwise-matching recipe is hidden by the current filters: rank
  // without prefs still yields results that the filtered list drops.
  function filtersHideAll(ctx) {
    if (!hasFilters(prefs(ctx))) return false;
    var core = (typeof FridgyCore !== 'undefined' && FridgyCore) ? FridgyCore : null;
    var catalog = (typeof FridgyCatalog !== 'undefined' && FridgyCatalog) ? FridgyCatalog : null;
    if (!core || typeof core.rank !== 'function' || !catalog) return false;
    var unfiltered = core.rank(inventory(ctx), {}, catalog) || [];
    return unfiltered.length > 0;
  }

  function resultRow(result, names, onOpen) {
    var recipeName = names[result.id] || result.id;
    var total = result.have.length + result.missing.length;
    var row = el('button', 'results-row');
    row.type = 'button';
    row.setAttribute('data-recipe-id', result.id);
    var art = el('span', 'results-art', typeof FridgyArt === 'object' ? FridgyArt.recipe(recipeName) : '');
    art.className += ' tone-' + (typeof FridgyArt === 'object' ? FridgyArt.tone(recipeName) : 0);
    art.setAttribute('aria-hidden', 'true');
    row.appendChild(art);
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
    ctx.root.textContent = '';

    var header = el('header', 'results-header');
    header.appendChild(el('h1', 'screen-title', 'Tonight'));

    // Criterion 1: the state line is always visible and opens Preferences.
    var line = el('button', 'results-subtitle', stateLine(ctx, opts.timeLabel));
    line.type = 'button';
    line.setAttribute('aria-label', stateLine(ctx, opts.timeLabel) + ': edit preferences');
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
      },
      onClose: function () {
        screen(ctx, opts);
      }
    });
  }

  // Criterion 5: one click opens S3; the back action returns to this list.
  function openRecipe(ctx, result, opts) {
    var ui = (typeof FridgyUI === 'object' && FridgyUI) ? FridgyUI : {};
    var openS3 = function () {
      if (typeof opts.onOpen === 'function') {
        opts.onOpen(result);
        return;
      }
      if (ui.s3) ui.s3(ctx, { recipe: result, back: function () { screen(ctx, opts); } });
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
