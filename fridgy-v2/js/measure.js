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

  // MEAS-002: every write goes through the shell, which routes it to
  // store.save. A failed write (memory or readonly store) leaves the on-screen
  // stats claiming data it does not have, so the open stats view is repainted.
  function save() {
    var shell = app();
    if (!shell || typeof shell.save !== 'function') return undefined;
    var written = shell.save();
    repaintStats();
    return written;
  }

  function repaintStats() {
    var shell = app();
    if (shell && shell.root && shell.root.dataset.screen === 'stats' &&
        typeof shell.navigate === 'function') {
      shell.navigate('stats');
    }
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

  // --- MEAS-002: stats summary and data deletion --------------------------

  var SUMMARY_VERSION = 1;
  var APP_VERSION = '2.0.0';
  var WINDOW_DAYS = Math.round(MAX_AGE_MS / (24 * 60 * 60 * 1000));
  // Data contract, summaryVersion 1: these fields always, nothing else. The
  // optional fields ride along only when the data exists so an older reader
  // of the same version keeps parsing the text.
  var SUMMARY_BASE = ['summaryVersion', 'appVersion', 'opens', 'yes', 'somethingElse',
    'no', 'notYet', 'unknown', 'windowDays'];
  var SUMMARY_OPTIONAL = ['opensWithTimeFilter', 'recognitionShown',
    'recognitionRemoved', 'recognitionManualAdded'];
  var PRIVACY_LINE = 'Everything stays on this device unless you copy it.';
  var CONFIRM_TEXT_STATS = 'Delete everything on this device?';

  function count(value) {
    return (typeof value === 'number' && isFinite(value) && value >= 0) ? value : 0;
  }

  // The aggregate the stats view shows and copies: the cookedRate buckets over
  // the stored log, plus the number of opens under a time filter and the
  // recognition totals. Numbers only - no recipe id, ingredient, preference
  // or timestamp.
  function summary(at) {
    var time = (typeof at === 'number' && isFinite(at)) ? at : now();
    var shell = app();
    var entries = [];
    if (shell && shell.state) {
      entries = Array.isArray(shell.state.cookLog) ? shell.state.cookLog : [];
      if (!Array.isArray(shell.state.cookLog)) shell.state.cookLog = entries;
    }
    var rate = cookedRate(entries, time);
    var out = {
      summaryVersion: SUMMARY_VERSION,
      appVersion: APP_VERSION,
      opens: rate.opens,
      yes: rate.yes,
      somethingElse: rate.somethingElse,
      no: rate.no,
      notYet: rate.notYet,
      unknown: rate.unknown,
      windowDays: WINDOW_DAYS
    };
    var filtered = entries.filter(function (entry) {
      return usable(entry) && entry.timeFilter === true;
    }).length;
    if (filtered > 0) out.opensWithTimeFilter = filtered;
    var totals = shell && shell.state && shell.state.recognitionStats;
    if (totals && typeof totals === 'object') {
      var shown = count(totals.shown);
      var removed = count(totals.removed);
      var manualAdded = count(totals.manualAdded);
      if (shown || removed || manualAdded) {
        out.recognitionShown = shown;
        out.recognitionRemoved = removed;
        out.recognitionManualAdded = manualAdded;
      }
    }
    return out;
  }

  // The text `Copy my stats` produces: one `key\tvalue` line per field.
  function summaryText(at) {
    var data = summary(at);
    return SUMMARY_BASE.concat(SUMMARY_OPTIONAL).filter(function (key) {
      return key in data;
    }).map(function (key) {
      return key + '\t' + data[key];
    }).join('\n') + '\n';
  }

  // Plain-language line for the deleted state, or null.
  function rateText(rate) {
    return rate.opens ? (rate.yes + ' of ' + rate.opens + ' opens') : 'No opens yet';
  }

  // --- DOM: the #stats view -----------------------------------------------

  function fieldRow(label, value) {
    var row = el('div', 'stats-row');
    row.appendChild(el('span', 'stats-label', label));
    row.appendChild(el('span', 'stats-value', String(value)));
    return row;
  }

  // Everything shown for the user is written with textContent; the summary
  // text only leaves the device through the explicit copy action below.
  function statsView(ctx) {
    var shell = app();
    if (!shell || !shell.root) return;
    ctx.root.textContent = '';
    ctx.root.classList.remove('hidden');
    ctx.root.dataset.screen = 'stats';

    var data = summary();
    var heading = el('h1', 'screen-title', 'Your stats');
    ctx.root.appendChild(heading);

    var list = el('dl', 'stats-list');
    list.appendChild(fieldRow('Opens', data.opens));
    list.appendChild(fieldRow('Cooked', data.yes));
    list.appendChild(fieldRow('Something else', data.somethingElse));
    list.appendChild(fieldRow('No', data.no));
    list.appendChild(fieldRow('Not answered yet', data.notYet));
    list.appendChild(fieldRow('Unknown', data.unknown));
    list.appendChild(fieldRow('Cooked rate', rateText(cookedRate(
      Array.isArray(shell.state.cookLog) ? shell.state.cookLog : [], now()))));
    ctx.root.appendChild(list);

    var copy = button('Copy my stats', 'btn-primary stats-copy', function () {
      copyStats(ctx);
    });
    ctx.root.appendChild(copy);

    var status = el('p', 'stats-status');
    status.setAttribute('role', 'status');
    status.setAttribute('aria-live', 'polite');
    ctx.root.appendChild(status);

    var confirm = el('div', 'stats-confirm');
    confirm.hidden = true;
    confirm.appendChild(el('p', 'stats-confirm-text', CONFIRM_TEXT_STATS));
    var no = button('Keep my data', 'btn-secondary stats-cancel', function () {
      confirm.hidden = true;
      deleteButton.focus();
    });
    var yes = button('Delete everything', 'btn-danger stats-reset', function () {
      deleteAll();
    });
    confirm.appendChild(no);
    confirm.appendChild(yes);
    ctx.root.appendChild(confirm);

    var deleteButton = button('Delete my data', 'btn-secondary stats-delete', function () {
      confirm.hidden = false;
      yes.focus();
    });
    ctx.root.appendChild(deleteButton);

    // criterion 4: one plain-language sentence in the app.
    ctx.root.appendChild(el('p', 'stats-privacy', PRIVACY_LINE));

    if (typeof document !== 'undefined' && document.body) {
      document.body.classList.add('stats-open');
    }
  }

  // `Copy my stats` copies the summary text; only a successful clipboard
  // write may be reported, and the text is also shown so it can be copied by
  // hand when the clipboard is unavailable.
  function copyStats(ctx) {
    var text = summaryText();
    var status = find(ctx.root, 'stats-status');
    var view = el('textarea', 'stats-export');
    view.readOnly = true;
    view.value = text;
    view.setAttribute('aria-label', 'Stats to copy');
    var old = find(ctx.root, 'stats-export');
    if (old) {
      old.value = text;
    } else {
      ctx.root.appendChild(view);
      view.focus();
      if (typeof view.select === 'function') view.select();
    }
    function done(ok) {
      if (status) {
        status.textContent = ok ? 'Copied.' : 'Could not copy automatically. Copy the text above.';
      }
    }
    var nav = (typeof navigator !== 'undefined' && navigator) ? navigator : null;
    if (nav && nav.clipboard && typeof nav.clipboard.writeText === 'function') {
      try {
        nav.clipboard.writeText(text).then(function () { done(true); },
          function () { done(false); });
      } catch (err) {
        done(false);
      }
    } else {
      done(false);
    }
  }

  // criterion 2: `Delete my data` is confirmed, then it is the sole caller of
  // store.reset(). The shell's in-memory state is cleared too so the stats
  // view (and every screen after it) shows zeros; a failed reset re-reads the
  // record instead of pretending it is gone.
  function deleteAll() {
    var shell = app();
    var store = (typeof FridgyStore === 'object' && FridgyStore) ? FridgyStore : null;
    if (!shell || !store || typeof store.reset !== 'function') return false;
    store.reset();
    if (store.status === 'ok') {
      var empty = store.empty();
      shell.state.inventory = empty.inventory;
      shell.state.prefs = empty.prefs;
      shell.state.cookLog = empty.cookLog;
      delete shell.state.recognitionStats;
      confirmation = null;
      repaintStats();
      return true;
    }
    var reloaded = typeof store.load === 'function' ? store.load() : null;
    if (reloaded && typeof reloaded === 'object') {
      Object.keys(reloaded).forEach(function (key) { shell.state[key] = reloaded[key]; });
    }
    repaintStats();
    return false;
  }

  // Register the view on the shell's screen registry. index.html loads this
  // file last, after the shell already routed; the rerender wrapper below
  // draws the view if this load *is* the `#stats` navigation.
  if (typeof FridgyUI === 'object' && FridgyUI) {
    FridgyUI.stats = function (ctx) { statsView(ctx); };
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
    recordPhoto: recordPhoto,
    summaryVersion: SUMMARY_VERSION,
    privacyLine: PRIVACY_LINE,
    summary: summary,
    summaryText: summaryText,
    deleteAll: deleteAll
  };
})();

// `#stats` nav hops (`#s3` -> `#stats`) fire no re-render on their own: the
// shell routes them only once, from the hash it was loaded with. Load last,
// this file turns each later hop into a stats render.
(function () {
  if (typeof window === 'undefined' || typeof window.addEventListener !== 'function') return;
  window.addEventListener('hashchange', function () {
    if (window.location.hash !== '#stats') return;
    var shell = (typeof FridgyApp === 'object' && FridgyApp) ? FridgyApp : null;
    if (shell && typeof shell.navigate === 'function') shell.navigate('stats');
  });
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
  // The shell replaced `#stats` with `#s3` once the module renders; redirect
  // after routing so a script-less reload never sits on `#s3`.
  var viaHash = function () {
    return typeof window !== 'undefined' && window.location.hash === '#stats';
  };
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', function () {
      settle();
      attach();
      if (viaHash()) FridgyApp.navigate('stats');
    });
  } else {
    attach();
    if (viaHash()) FridgyApp.navigate('stats');
  }
})();
