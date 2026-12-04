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

  root.FridgyCore = root.FridgyCore || {};
  root.FridgyCore.match = match;
}(typeof globalThis !== 'undefined' ? globalThis : this));
