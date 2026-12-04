/* Fridgy v2 - ingredient matching and ranking. Implemented by CORE-001 and CORE-002. */
/* CORE-001: pure whole-token matcher. No DOM, storage or global state access. */
(function (root) {
  'use strict';

  var MIN_TOKEN_LENGTH = 3;

  /* Explicit exception list for words a suffix rule would get wrong. */
  var EXCEPTIONS = {
    eggs: 'egg',
    tomatoes: 'tomato',
    potatoes: 'potato',
    anchovies: 'anchovy'
  };

  /*
   * Known ingredient phrases kept glued into one token, keyed by their
   * normalised form ("chili flakes" arrives as "chili flake"). This stops
   * "pepper" matching "bell pepper" or "red pepper" while "black pepper"
   * stays reachable through the alias map below.
   */
  var PHRASES = {
    'bell pepper': 'bellpepper',
    'red pepper': 'redpepper',
    'black pepper': 'blackpepper'
  };

  /* Aliases from a single user word to a canonical ingredient word. */
  var ALIASES = {
    pasta: 'spaghetti',
    cheddar: 'cheese',
    yoghurt: 'yogurt',
    chilli: 'chili',
    chillies: 'chili',
    'chilli flake': 'chili',
    pepper: 'blackpepper'
  };

  function singularize(word) {
    if (Object.prototype.hasOwnProperty.call(EXCEPTIONS, word)) return EXCEPTIONS[word];
    if (/chill?ies$/.test(word)) return 'chili';
    if (word.length > 4 && /ies$/.test(word)) return word.slice(0, -3) + 'y';
    if (word.length > 4 && /(ches|shes|sses|xes)$/.test(word)) return word.slice(0, -2);
    if (word.length > 3 && /s$/.test(word) && !/ss$/.test(word)) return word.slice(0, -1);
    return word;
  }

  function normalize(text) {
    if (typeof text !== 'string') return '';
    var cleaned = text.toLowerCase().replace(/[^a-z0-9\s-]/g, ' ').replace(/-/g, ' ').replace(/\s+/g, ' ').trim();
    if (!cleaned) return '';
    if (Object.prototype.hasOwnProperty.call(ALIASES, cleaned)) return ALIASES[cleaned];
    var normalized = cleaned.split(' ').map(singularize).join(' ');
    if (Object.prototype.hasOwnProperty.call(ALIASES, normalized)) return ALIASES[normalized];
    if (Object.prototype.hasOwnProperty.call(PHRASES, normalized)) return PHRASES[normalized];
    return normalized;
  }

  function tokens(text) {
    var normalized = normalize(text);
    return normalized ? normalized.split(' ') : [];
  }

  function isSubset(a, b) {
    return a.every(function (token) { return b.indexOf(token) !== -1; });
  }

  function match(userItem, ingredientName) {
    var user = tokens(userItem);
    var ingredient = tokens(ingredientName);
    if (!user.length || !ingredient.length) return false;
    var all = user.concat(ingredient);
    for (var i = 0; i < all.length; i++) {
      if (all[i].length < MIN_TOKEN_LENGTH) return false;
    }
    return isSubset(user, ingredient) || isSubset(ingredient, user);
  }

  /*
   * CORE-002: pure ranker. Matches each fridge item against the recipe
   * ingredients, scores coverage on non-staple ingredients only, filters by
   * diet/avoid prefs and an optional time cap, and returns the top ten.
   *
   * rank(inventory, prefs, catalog, options) -> [{ id, have, missing,
   *   staplesAssumed, coverage, minutes }]
   *
   *   inventory - [{ name }]
   *   prefs     - { diet?, avoid?[] }; the time cap is never read from here
   *   options   - { maxMinutes? }: a filter, never a score
   *
   * Order: coverage desc, minutes asc, missing count asc, id asc.
   */
  var MAX_RESULTS = 10;
  var DEFAULT_MAX_MINUTES = 45;

  function itemNames(inventory) {
    if (!Array.isArray(inventory)) return [];
    var names = [];
    for (var i = 0; i < inventory.length; i++) {
      var item = inventory[i];
      if (typeof item === 'string') names.push(item);
      else if (item && typeof item.name === 'string') names.push(item.name);
    }
    return names;
  }

  function availableIn(name, fridgeItems) {
    for (var i = 0; i < fridgeItems.length; i++) {
      if (match(fridgeItems[i], name)) return true;
    }
    return false;
  }

  function passesPrefs(recipe, prefs) {
    var diet = prefs && typeof prefs.diet === 'string' ? prefs.diet : '';
    if (diet && (recipe.diet || []).indexOf(diet) === -1) return false;
    var avoid = prefs && Array.isArray(prefs.avoid) ? prefs.avoid : [];
    for (var i = 0; i < avoid.length; i++) {
      if ((recipe.avoid || []).indexOf(avoid[i]) !== -1) return false;
    }
    return true;
  }

  function scoreRecipe(recipe, fridgeItems) {
    var have = [];
    var missing = [];
    var staplesAssumed = [];
    var ingredients = recipe.ingredients || [];
    for (var i = 0; i < ingredients.length; i++) {
      var ingredient = ingredients[i];
      if (ingredient.staple) {
        staplesAssumed.push(ingredient.name);
      } else if (availableIn(ingredient.name, fridgeItems)) {
        have.push(ingredient.name);
      } else {
        missing.push(ingredient.name);
      }
    }
    var total = have.length + missing.length;
    return {
      have: have,
      missing: missing,
      staplesAssumed: staplesAssumed,
      coverage: total ? have.length / total : 0,
      minutes: recipe.minutes,
      id: recipe.id
    };
  }

  function compareResults(a, b) {
    if (a.coverage !== b.coverage) return b.coverage - a.coverage;
    if (a.minutes !== b.minutes) return a.minutes - b.minutes;
    if (a.missing.length !== b.missing.length) return a.missing.length - b.missing.length;
    if (a.id < b.id) return -1;
    if (a.id > b.id) return 1;
    return 0;
  }

  function rank(inventory, prefs, catalog, options) {
    var recipes = catalog && Array.isArray(catalog.recipes) ? catalog.recipes : [];
    var fridgeItems = itemNames(inventory);
    var filter = prefs || {};
    var maxMinutes = options && typeof options.maxMinutes === 'number' ? options.maxMinutes : DEFAULT_MAX_MINUTES;
    var ranked = [];
    for (var i = 0; i < recipes.length; i++) {
      var recipe = recipes[i];
      if (recipe.minutes > maxMinutes) continue;
      if (!passesPrefs(recipe, filter)) continue;
      var result = scoreRecipe(recipe, fridgeItems);
      if (!result.have.length) continue;
      ranked.push(result);
    }
    ranked.sort(compareResults);
    return ranked.slice(0, MAX_RESULTS).map(function (r) {
      return {
        id: r.id,
        have: r.have,
        missing: r.missing,
        staplesAssumed: r.staplesAssumed,
        coverage: r.coverage,
        minutes: r.minutes
      };
    });
  }

  root.FridgyCore = root.FridgyCore || {};
  root.FridgyCore.match = match;
  root.FridgyCore.rank = rank;
}(typeof globalThis !== 'undefined' ? globalThis : this));
