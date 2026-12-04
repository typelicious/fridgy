/* Fridgy v2 - cook log and stats. Implemented by MEAS-001 and MEAS-002.

   Every open of S3 appends one entry `{recipeId, openedAt}` to the cookLog in
   the shared state; the log keeps at most 50 entries and never an entry older
   than 14 days. `I cooked this` answers the open entry `yes`; any other answer
   is given on the next visit, through the card above S1 (`yes` /
   `somethingElse` / `no`) - an entry still unresolved past 24 h is `unknown`.
   The confirmation text is plain: no points, streak, badge or reminder.

   The module owns the log through `FridgyMeasure`, renders the two surfaces
   that need it (the confirmation on S3, the card above S1) and keeps the
   per-photo recognition counts. Persistence stays with the shell: every write
   goes through `ctx.save`, never localStorage. index.html loads this file
   last, so each surface re-renders once the module has registered. */
'use strict';

var FridgyMeasure = (function () {
  var MAX_ENTRIES = 50;
  var MAX_AGE_MS = 14 * 24 * 60 * 60 * 1000;
  var FOLLOW_UP_MS = 24 * 60 * 60 * 1000;
  var ANSWERS = ['yes', 'somethingElse', 'no'];
  var STATS_FIELDS = ['shown', 'removed', 'manualAdded'];

  var CONFIRM_TEXT = 'Logged.';
  var QUESTION = 'Did you cook ';
  var CARD_LABEL = 'Last recipe';
  var ANSWERS_LABEL = 'How did it go';
  var OPTIONS = [
    { answer: 'yes', label: 'Yes' },
    { answer: 'somethingElse', label: 'Something else' },
    { answer: 'no', label: 'No' }
  ];

  // The confirmation shown on S3, kept here so a redraw can restore it.
  var confirmation = null;

  function app() {
    return (typeof FridgyApp === 'object' && FridgyApp) ? FridgyApp : null;
  }

  function now() {
    return Date.now();
  }

  function log() {
    var shell = app();
    if (!shell || !shell.state) return [];
    if (!Array.isArray(shell.state.cookLog)) shell.state.cookLog = [];
    return shell.state.cookLog;
  }

  function replace(entries) {
    var shell = app();
    if (shell && shell.state) shell.state.cookLog = entries;
  }

  function save() {
    var shell = app();
    if (shell && typeof shell.save === 'function') shell.save();
  }

  // A recipe arrives as a catalog recipe ({id, name}) or as the rank result
  // S2 hands S3 ({id, minutes, ...}); the id is all the log needs.
  function recipeId(recipe) {
    return (recipe && typeof recipe.id === 'string') ? recipe.id : null;
  }

  function isOpen(entry) {
    return !!entry && typeof entry === 'object' && entry.answer === undefined;
  }

  // An entry the log can count: an object with a finite openedAt.
  function usable(entry) {
    return !!entry && typeof entry === 'object' &&
      typeof entry.openedAt === 'number' && isFinite(entry.openedAt);
  }

  // Newest first, one entry per openedAt: the 14-day drop and the 50-entry
  // cap both cut the oldest entries off the front.
  function newestFirst(entries) {
    var seen = Object.create(null);
    return entries
      .filter(function (entry) {
        if (!usable(entry)) return false;
        if (seen[String(entry.openedAt)]) return false;
        seen[String(entry.openedAt)] = true;
        return true;
      })
      .sort(function (a, b) { return b.openedAt - a.openedAt; });
  }

  // An unresolved entry past 24 h becomes `unknown` and stays in the log (and
  // so in the denominator of the Cooked-rate, MEAS-002).
  function resolveStale(entries, at) {
    entries.forEach(function (entry) {
      if (isOpen(entry) && at - entry.openedAt >= FOLLOW_UP_MS) {
        entry.answer = 'unknown';
        entry.answeredAt = at;
      }
    });
    return entries;
  }

  function prune(entries, at) {
    return resolveStale(newestFirst(entries), at)
      .filter(function (entry) { return at - entry.openedAt < MAX_AGE_MS; })
      .slice(0, MAX_ENTRIES);
  }

  // The log as it should be written: pruned, stale entries resolved.
  function stored() {
    return prune(log().slice(), now());
  }

  // criterion 3: an application open persists the `unknown` resolutions, so
  // the log on disk carries the same answers `stored()` already reports.
  function persist() {
    var shell = app();
    if (!shell || !shell.state) return;
    var before = Array.isArray(shell.state.cookLog) ? shell.state.cookLog.slice() : [];
    // resolveStale() answers entries in place, so a resolution leaves the
    // entry open before the prune and answered after it, on the same object.
    var wasOpen = before.filter(isOpen);
    var after = prune(before.slice(), now());
    var changed = after.length !== before.length;
    for (var i = 0; !changed && i < after.length; i++) {
      if (after[i] !== before[i]) changed = true;
    }
    for (var j = 0; !changed && j < wasOpen.length; j++) {
      if (!isOpen(wasOpen[j])) changed = true;
    }
    if (!changed) return;
    replace(after);
    save();
  }

  // --- criterion 0: opening S3 appends {recipeId, openedAt} ---------------

  function openRecipe(recipe) {
    var id = recipeId(recipe);
    if (!id) return null;
    var at = now();
    var entries = stored();
    // A second open of the same recipe while its entry is still open is the
    // same cooking; the unanswered entry moves to now instead of doubling.
    var same = entries.filter(function (entry) {
      return entry.recipeId === id && isOpen(entry);
    })[0];
    var entry;
    if (same) {
      same.openedAt = at;
      entry = same;
    } else {
      entry = { recipeId: id, openedAt: at };
      entries.push(entry);
    }
    var kept = prune(entries, at);
    if (!same && kept.indexOf(entry) === -1) {
      // 50 newer entries already fill the log: nothing could be stored.
      replace(kept);
      confirmation = null;
      save();
      return null;
    }
    replace(kept);
    confirmation = null;
    save();
    return entry;
  }

  function openEntry(id) {
    var entries = stored();
    for (var i = 0; i < entries.length; i++) {
      if (entries[i].recipeId === id && isOpen(entries[i])) return entries[i];
    }
    return null;
  }

  // --- criterion 1: `I cooked this` answers the open entry `yes` ----------

  function cooked(recipe) {
    var id = recipeId(recipe);
    if (!id) return null;
    var at = now();
    var entries = stored();
    var entry = openEntry(id);
    if (!entry) {
      // No open entry for this recipe (opened before this module existed, or
      // pruned): the tap is still a cooking, so it is logged as answered.
      entry = { recipeId: id, openedAt: at };
      entries.push(entry);
    }
    entry.answer = 'yes';
    entry.answeredAt = at;
    replace(prune(entries, at));
    confirmation = { recipeId: id, text: CONFIRM_TEXT };
    save();
    paintConfirmation();
    return confirmation;
  }

  // --- criterion 2: the next-visit card -----------------------------------

  // The oldest entry still open and younger than 24 h - the thing the card
  // asks about. Older entries were already answered `unknown` by prune().
  function pending() {
    var at = now();
    var open = resolveStale(stored().filter(isOpen), at).filter(function (entry) {
      return isOpen(entry) && at - entry.openedAt < FOLLOW_UP_MS;
    });
    open.sort(function (a, b) { return a.openedAt - b.openedAt; });
    return open.length ? open[0] : null;
  }

  function answer(entry, value) {
    if (!entry || !isOpen(entry)) return false;
    var at = now();
    var entries = stored();
    var target = null;
    for (var i = 0; i < entries.length; i++) {
      if (entries[i].openedAt === entry.openedAt) { target = entries[i]; break; }
    }
    if (target && ANSWERS.indexOf(value) !== -1) {
      target.answer = value;
      target.answeredAt = at;
    }
    replace(prune(entries, at));
    save();
    return target ? target.answer : undefined;
  }

  function recipeName(id) {
    var catalog = (typeof FridgyCatalog === 'object' && FridgyCatalog) ? FridgyCatalog : null;
    var recipes = catalog && Array.isArray(catalog.recipes) ? catalog.recipes : [];
    for (var i = 0; i < recipes.length; i++) {
      if (recipes[i].id === id) return recipes[i].name;
    }
    return id;
  }

  // --- DOM helpers shared by both surfaces --------------------------------

  function el(tag, className, text) {
    var node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined) node.textContent = text;
    return node;
  }

  function button(label, className, onClick) {
    var node = el('button', className, label);
    node.type = 'button';
    node.addEventListener('click', onClick);
    return node;
  }

  function repaint() {
    var shell = app();
    if (!shell || typeof shell.navigate !== 'function' || !shell.root) return;
    var screen = shell.root.dataset.screen;
    if (screen === 's1' || screen === 's3') shell.navigate(screen);
  }

  function respond(entry, value) {
    answer(entry, value);
    repaint();
  }

  function buildCard(entry) {
    var card = el('section', 'cook-prompt');
    card.setAttribute('role', 'region');
    card.setAttribute('aria-label', CARD_LABEL);

    var question = el('h2', 'cook-prompt-title');
    question.appendChild(el('span', 'cook-prompt-prefix', QUESTION));
    question.appendChild(el('span', 'cook-prompt-recipe', recipeName(entry.recipeId)));
    question.appendChild(el('span', 'cook-prompt-mark', '?'));
    card.appendChild(question);

    var group = el('div', 'cook-prompt-answers');
    group.setAttribute('role', 'group');
    group.setAttribute('aria-label', ANSWERS_LABEL);
    OPTIONS.forEach(function (option) {
      group.appendChild(button(option.label, 'cook-prompt-answer', function () {
        respond(entry, option.answer);
      }));
    });
    card.appendChild(group);
    return card;
  }

  function find(root, className) {
    if (!root.all) return null;
    return root.all().filter(function (node) { return node.className === className; })[0] || null;
  }

  function drop(node) {
    if (node && node.parentNode && typeof node.parentNode.removeChild === 'function') {
      node.parentNode.removeChild(node);
    }
  }

  // The card the S1 screen draws: one at the top, or none when no entry is
  // open. Returns the card so S1 can place it before its own content.
  function cookPrompt(root) {
    var entry = pending();
    if (!entry || !root) return null;
    return buildCard(entry);
  }

  // The shell or S1 redrew a screen: put the surfaces back where they belong.
  function attach() {
    var shell = app();
    if (!shell || !shell.root) return;
    persist();
    var screen = shell.root.dataset.screen;
    if (screen === 's1') {
      var old = find(shell.root, 'cook-prompt');
      if (old) drop(old);
      var card = cookPrompt(shell.root);
      if (card) {
        if (shell.root.children.length) shell.root.insertBefore(card, shell.root.children[0]);
        else shell.root.appendChild(card);
      }
    } else if (screen === 's3' && confirmation) {
      paintConfirmation();
    }
  }

  function paintConfirmation() {
    var shell = app();
    if (!shell || !shell.root || shell.root.dataset.screen !== 's3') return;
    if (!confirmation) return;
    drop(find(shell.root, 'recipe-confirmation'));
    var note = el('p', 'recipe-confirmation', confirmation.text);
    note.setAttribute('role', 'status');
    note.setAttribute('aria-live', 'polite');
    shell.root.appendChild(note);
  }

  function clearConfirmation() {
    confirmation = null;
  }

  // --- criteria 3 and 4: cooked rate ---------------------------------------

  // The whole log counted as answers, read from the entries as they are:
  //   opens        every usable entry (the denominator)
  //   yes / somethingElse / no / unknown   the answer each entry carries
  //   notYet       still open and younger than 24 h (no answer yet)
  // An open entry 24 h old or older counts as `unknown`, like resolveStale;
  // the input is never changed and `now` is only read from the argument.
  function cookedRate(entries, at) {
    var time = (typeof at === 'number' && isFinite(at)) ? at : now();
    var stats = { opens: 0, yes: 0, somethingElse: 0, no: 0, notYet: 0, unknown: 0 };
    var list = Array.isArray(entries) ? entries : [];
    for (var i = 0; i < list.length; i++) {
      var entry = list[i];
      if (!usable(entry)) continue;
      stats.opens += 1;
      if (entry.answer === 'yes' || entry.answer === 'somethingElse') {
        stats[entry.answer] += 1;
      } else if (entry.answer === 'no') {
        stats.no += 1;
      } else if (entry.answer === 'unknown' || time - entry.openedAt >= FOLLOW_UP_MS) {
        stats.unknown += 1;
      } else {
        stats.notYet += 1;
      }
    }
    stats.rate = stats.opens ? stats.yes / stats.opens : null;
    return stats;
  }

  // --- criterion 7: recognition counts, numbers only ----------------------

  function recordPhoto(counts) {
    if (!counts || typeof counts !== 'object') return null;
    var shell = app();
    if (!shell || !shell.state) return null;
    var totals = (shell.state.recognitionStats && typeof shell.state.recognitionStats === 'object')
      ? shell.state.recognitionStats : {};
    var next = {};
    STATS_FIELDS.forEach(function (field) {
      var value = counts[field];
      var add = (typeof value === 'number' && isFinite(value) && value >= 0) ? value : 0;
      next[field] = (typeof totals[field] === 'number' ? totals[field] : 0) + add;
    });
    shell.state.recognitionStats = next;
    save();
    return next;
  }

  return {
    maxEntries: MAX_ENTRIES,
    maxAgeMs: MAX_AGE_MS,
    followUpMs: FOLLOW_UP_MS,
    openRecipe: openRecipe,
    cooked: cooked,
    pending: pending,
    answer: answer,
    cookedRate: cookedRate,
    prune: function (entries, at) { return prune(entries || [], at); },
    cookPrompt: cookPrompt,
    settle: persist,
    attach: attach,
    paintConfirmation: paintConfirmation,
    confirmation: function () { return confirmation; },
    clearConfirmation: clearConfirmation,
    recordPhoto: recordPhoto
  };
})();

// index.html loads this file last: S1 and S3 were painted before the module
// existed, so restore the card and the confirmation once it is registered.
// The cook log is settled on load either way (criterion 3), even on a
// document that never fires DOMContentLoaded.
(function () {
  if (typeof document === 'undefined') return;
  var settle = function () { FridgyMeasure.settle(); };
  var attach = function () { FridgyMeasure.attach(); };
  settle();
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', function () { settle(); attach(); });
  } else {
    attach();
  }
})();
