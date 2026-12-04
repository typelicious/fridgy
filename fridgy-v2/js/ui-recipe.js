/* Fridgy v2 - S3 recipe screen. Implemented by UI-005.
   One recipe, read from the S2 list: the title, a diet/allergen line that
   always ends in "Check labels.", every ingredient with the text state
   `have`, `missing` or `assumed`, the steps as an ordered list, and exactly
   one primary button, `I cooked this`. No Save, Share or Cook Mode.

   All recipe and ingredient text is inserted with textContent, never parsed
   as markup. The have/missing/assumed state comes from the rank result S2
   ranked with (FridgyCore.rank, CORE-002) so S3 never re-matches on its own;
   staples are `assumed` unless they already match the fridge.

   The cook-log entry on opening S3 is owed to MEAS-001 (its criteria 0, 1, 5
   and 6); this screen only reports the tap through `onCooked`. */
'use strict';

var FridgyUI = (typeof FridgyUI === 'object' && FridgyUI) ? FridgyUI : {};

FridgyUI.s3 = (function () {
  var COOKED_LABEL = 'I cooked this';
  var CHECK_LABELS = 'Check labels.';
  var BACK_LABEL = 'Back to tonight';

  // Display labels for the catalog vocabulary (diet[], avoid[]).
  var DIET_LABELS = { vegan: 'Vegan', vegetarian: 'Vegetarian', pescatarian: 'Pescatarian', meat: 'Meat' };
  var AVOID_LABELS = { nuts: 'nuts', shellfish: 'shellfish', gluten: 'gluten', dairy: 'dairy', eggs: 'eggs' };

  function el(tag, className, text, tagValue) {
    var node = document.createElement(tag);
    if (className) node.className = className;
    if (tagValue !== undefined) node.setAttribute('data-tag', tagValue);
    if (text !== undefined) node.textContent = text;
    return node;
  }

  function button(label, className) {
    var node = el('button', className, label);
    node.type = 'button';
    return node;
  }

  function inventory(ctx) {
    return Array.isArray(ctx.state.inventory) ? ctx.state.inventory : [];
  }

  function prefs(ctx) {
    return (ctx.state.prefs && typeof ctx.state.prefs === 'object') ? ctx.state.prefs : {};
  }

  // The ranked result for this recipe, ranked with the same inventory and
  // prefs S2 used. A direct S3 mount without one ranks the whole list.
  function rankedResult(ctx, recipe, result) {
    if (result && Array.isArray(result.have)) return result;
    var core = (typeof FridgyCore !== 'undefined' && FridgyCore) ? FridgyCore : null;
    var catalog = (typeof FridgyCatalog !== 'undefined' && FridgyCatalog) ? FridgyCatalog : null;
    if (!core || typeof core.rank !== 'function' || !catalog) return null;
    var ranked = core.rank(inventory(ctx), prefs(ctx), catalog) || [];
    return ranked.filter(function (r) { return r.id === recipe.id; })[0] || null;
  }

  // have / missing / assumed per ingredient. rank() reports matches as
  // ingredient names, which are compared here.
  function ingredientState(recipe, result) {
    var have = result ? result.have : [];
    var missing = result ? result.missing : [];
    return (recipe.ingredients || []).map(function (ingredient) {
      var state;
      if (have.indexOf(ingredient.name) !== -1) state = 'have';
      else if (missing.indexOf(ingredient.name) !== -1) state = 'missing';
      else if (ingredient.staple) state = 'assumed';
      else state = 'missing';
      return { name: ingredient.name, state: state };
    });
  }

  function ingredientRow(ingredient) {
    var row = el('li', 'recipe-ingredient recipe-ingredient-' + ingredient.state);
    row.appendChild(el('span', 'recipe-ingredient-name', ingredient.name));
    row.appendChild(el('span', 'recipe-ingredient-state recipe-label-' + ingredient.state, ingredient.state));
    return row;
  }

  function tagLine(recipe) {
    var line = el('p', 'recipe-labels');
    line.appendChild(el('span', 'recipe-tags-label', 'Diet: '));
    (recipe.diet || []).forEach(function (tag) {
      line.appendChild(el('span', 'recipe-tag recipe-tag-diet', DIET_LABELS[tag] || tag, tag));
    });
    line.appendChild(el('span', 'recipe-tags-label', ' \u00b7 Allergens: '));
    if ((recipe.avoid || []).length) {
      recipe.avoid.forEach(function (tag) {
        line.appendChild(el('span', 'recipe-tag recipe-tag-avoid', AVOID_LABELS[tag] || tag, tag));
      });
    } else {
      line.appendChild(el('span', 'recipe-tag recipe-tag-avoid', 'None', 'none'));
    }
    line.appendChild(el('span', 'recipe-check', ' ' + CHECK_LABELS));
    return line;
  }

  function screen(ctx, options) {
    var opts = options || {};
    var recipe = opts.recipe;
    ctx.root.textContent = '';
    if (!recipe) {
      if (typeof opts.back === 'function') opts.back();
      return;
    }

    if (typeof opts.back === 'function') {
      var back = button(BACK_LABEL, 'btn-secondary recipe-back');
      back.addEventListener('click', function () { opts.back(); });
      ctx.root.appendChild(back);
    }

    ctx.root.appendChild(el('h1', 'screen-title', recipe.name));
    ctx.root.appendChild(el('p', 'recipe-minutes', recipe.minutes + ' min'));

    // Criterion 3: diet and allergen tags as text, then "Check labels.".
    ctx.root.appendChild(tagLine(recipe));

    // Criterion 0: have / missing / assumed as text on every ingredient.
    var result = rankedResult(ctx, recipe, opts.result);
    var list = el('ul', 'recipe-ingredients');
    ingredientState(recipe, result).forEach(function (ingredient) {
      list.appendChild(ingredientRow(ingredient));
    });
    ctx.root.appendChild(list);

    // Criterion 1: the steps in recipe order, numbered by the <ol> itself.
    var steps = el('ol', 'recipe-steps');
    (recipe.steps || []).forEach(function (step) {
      steps.appendChild(el('li', 'recipe-step', step));
    });
    ctx.root.appendChild(steps);

    // Criterion 2: exactly one primary button, `I cooked this`.
    var cooked = button(COOKED_LABEL, 'btn-primary recipe-cooked');
    cooked.addEventListener('click', function () {
      if (typeof opts.onCooked === 'function') opts.onCooked(recipe);
    });
    ctx.root.appendChild(cooked);
  }

  // MEAS-001 owns the cookLog through js/measure.js (loaded after this file,
  // so every call is guarded). Opening S3 appends the entry `I cooked this`
  // answers; a missing module leaves the screen working without a log.
  function measure() {
    return (typeof FridgyMeasure === 'object' && FridgyMeasure) ? FridgyMeasure : null;
  }

  // The options S3 was opened with, so `I cooked this` can draw the screen
  // again with the same recipe, rank result and back action.
  var current = null;

  // `I cooked this` answers the open entry; the screen is drawn again so the
  // answer and its timestamp are in force, then the confirmation is painted.
  function cookedLocally(ctx, recipe) {
    var module = measure();
    if (!module || !current) return;
    module.cooked(recipe);
    screen(ctx, current);
    // The redraw cleared the screen, so the confirmation is painted again.
    module.paintConfirmation();
  }

  function s3(ctx, options) {
    var opts = options || {};
    // S2 opens S3 directly (UI-004): mark the screen so the surfaces that
    // read it (confirmation, next-visit card) know where they are.
    if (ctx && ctx.root) ctx.root.dataset.screen = 's3';
    // S2 opens S3 once; this hop appends the cookLog entry (criterion 0).
    if (measure()) measure().openRecipe(opts.recipe);
    current = typeof opts.onCooked === 'function' ? null : opts;
    if (typeof opts.onCooked === 'function') {
      screen(ctx, opts);
    } else {
      screen(ctx, {
        recipe: opts.recipe,
        result: opts.result,
        back: opts.back,
        onCooked: function (recipe) { cookedLocally(ctx, recipe); }
      });
    }
    if (measure()) measure().paintConfirmation();
  }

  return s3;
})();
