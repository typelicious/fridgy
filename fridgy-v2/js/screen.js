/* Fridgy v2 - test harness. Renders each screen with the markup contract of
   design-report.md 1.5 inside the real shell, so shell.test.js can check
   layout and touch targets in a headless browser before the per-screen
   modules exist. Test-only: it is not loaded by index.html. */
'use strict';

var FridgyScreen = (function () {
  var SCREENS = ['s0a', 's0b', 's1', 's2', 's3'];

  function el(tag, attrs, text) {
    var node = document.createElement(tag);
    Object.keys(attrs || {}).forEach(function (name) {
      if (name === 'class') {
        node.className = attrs[name];
      } else if (name === 'disabled') {
        if (attrs[name]) {
          node.disabled = true;
        }
      } else {
        node.setAttribute(name, attrs[name]);
      }
    });
    if (text) {
      node.textContent = text;
    }
    return node;
  }

  function button(label, kind, disabled) {
    return el('button', { type: 'button', class: kind, disabled: disabled }, label);
  }

  function s0a() {
    return [
      el('h1', { class: 'screen-title' }, 'Welcome'),
      el('p', {}, "Tell Fridgy what's in your fridge. Get dinner for tonight."),
      el('p', { class: 'muted' }, 'Takes 10 seconds. Change anytime.'),
      button('Next', 'btn-primary'),
      button('Skip', 'btn-secondary'),
      button('Skip all', 'btn-secondary'),
    ];
  }

  function s0b() {
    return [
      el('h1', { class: 'screen-title' }, 'Avoid'),
      el('p', {}, 'We hide recipes that list these. Always check labels.'),
      button('Nuts', 'chip', false),
      button('Shellfish', 'chip', false),
      button('None', 'chip', false),
      button('Next', 'btn-primary'),
      button('Skip', 'btn-secondary'),
    ];
  }

  function s1() {
    var field = el('input', { id: 'ingredient', type: 'text', placeholder: 'e.g. eggs', autocomplete: 'off' });
    return [
      el('h1', { class: 'screen-title' }, "What's in your fridge?"),
      el('label', { for: 'ingredient' }, 'Ingredient'),
      field,
      button('Add', 'btn-secondary'),
      el('p', { class: 'hint' }, 'Add 2 more'),
      button('What can I cook?', 'btn-primary', true),
    ];
  }

  function s2() {
    var header = el('header', {}, '');
    header.appendChild(el('h1', { class: 'screen-title' }, 'Tonight'));
    header.appendChild(el('p', { class: 'muted' }, 'No filters set · change'));
    var list = el('ul', { class: 'recipe-list' }, '');
    for (var recipe of ['Fridge-Raid Omelette · 10 min · have 4 of 5', 'Garlic Chili Spaghetti · 15 min · have 3 of 4']) {
      var item = el('li', { class: 'card' }, recipe);
      item.appendChild(button('Open', 'btn-secondary'));
      list.appendChild(item);
    }
    return [header, list];
  }

  function s3() {
    var steps = el('ol', { class: 'steps' }, '');
    steps.appendChild(el('li', {}, 'Beat the eggs.'));
    steps.appendChild(el('li', {}, 'Cook the omelette.'));
    var ingredients = el('ul', { class: 'ingredients' }, '');
    ingredients.appendChild(el('li', {}, 'eggs have'));
    return [
      el('h1', { class: 'screen-title' }, 'Fridge-Raid Omelette'),
      ingredients,
      steps,
      el('p', {}, 'Vegetarian · Check labels.'),
      button('I cooked this', 'btn-primary'),
    ];
  }

  var RENDER = { s0a: s0a, s0b: s0b, s1: s1, s2: s2, s3: s3 };

  function runPage(screen) {
    var root = document.getElementById('app');
    var name = SCREENS.indexOf(screen) === -1 ? 's1' : screen;
    root.replaceChildren.apply(root, RENDER[name]());
    root.dataset.screen = name;
    document.documentElement.dataset.fridgyShell = 'ready';
  }

  return { runPage: runPage };
})();
