/* Fridgy v2 - S1 fridge screen. Implemented by UI-002 and UI-007.
   One labelled text field (focus on load, Enter adds a chip), one primary
   button that stays disabled until the inventory holds 3 items. The screen
   registers itself as FridgyUI.s1(ctx) for the shell in js/app.js; persistence
   goes through the shared state and store.save, never localStorage. */
'use strict';

var FridgyUI = (typeof FridgyUI === 'object' && FridgyUI) ? FridgyUI : {};

FridgyUI.s1 = (function () {
  var MIN_LENGTH = 3;
  var MIN_ITEMS = 3;
  var HIGHLIGHT_MS = 600;
  var BLOCKED = ['readonly', 'memory'];

  function store() {
    return typeof FridgyStore !== 'undefined' ? FridgyStore : null;
  }

  // A foreign record (readonly) or a throwing storage (memory) never sees
  // a write: the screen keeps working on the in-memory state instead.
  function write(state) {
    var s = store();
    if (!s || BLOCKED.indexOf(s.status) !== -1) return;
    s.save(state);
  }

  function inventory(ctx) {
    if (!Array.isArray(ctx.state.inventory)) ctx.state.inventory = [];
    return ctx.state.inventory;
  }

  function countText(count) {
    return count + ' of ' + MIN_ITEMS + ' added';
  }

  function remainingText(count) {
    return count < MIN_ITEMS ? 'Add ' + (MIN_ITEMS - count) + ' more' : 'Ready for ideas';
  }

  function notice(ctx, message) {
    if (!message) return null;
    var notice = document.createElement('p');
    notice.className = 'fridge-notice';
    notice.textContent = message;
    return notice;
  }

  return function (ctx) {
    ctx.root.textContent = '';

    var heading = document.createElement('h1');
    heading.className = 'screen-title';
    heading.textContent = "What's in your fridge?";

    var label = document.createElement('label');
    label.className = 'fridge-label';
    label.htmlFor = 'ingredient';
    label.textContent = 'Ingredient';

    var field = document.createElement('input');
    field.id = 'ingredient';
    field.type = 'text';
    field.className = 'fridge-input';
    field.placeholder = 'e.g. eggs';
    field.autocomplete = 'off';
    field.setAttribute('autocapitalize', 'none');
    field.setAttribute('spellcheck', 'false');

    var addButton = document.createElement('button');
    addButton.type = 'button';
    addButton.className = 'fridge-add';
    addButton.textContent = 'Add';

    var error = document.createElement('p');
    error.className = 'fridge-error';
    error.setAttribute('role', 'alert');
    error.hidden = true;

    var list = document.createElement('ul');
    list.className = 'chip-list';
    list.setAttribute('aria-label', 'Ingredients');

    var hint = document.createElement('p');
    hint.className = 'fridge-hint';
    hint.setAttribute('aria-live', 'polite');

    var cta = document.createElement('button');
    cta.type = 'button';
    cta.className = 'btn-primary fridge-start';
    cta.textContent = 'What can I cook?';

    ctx.root.appendChild(heading);
    ctx.root.appendChild(label);
    ctx.root.appendChild(field);
    ctx.root.appendChild(addButton);
    ctx.root.appendChild(error);
    ctx.root.appendChild(list);
    ctx.root.appendChild(hint);
    ctx.root.appendChild(cta);
    var statusNotice = notice(ctx, ctx.statusNotice);
    if (statusNotice) ctx.root.appendChild(statusNotice);

    var highlighted = null;

    function renderChips() {
      var items = inventory(ctx);
      list.textContent = '';
      items.forEach(function (item) {
        var li = document.createElement('li');
        li.className = 'chip';

        var name = document.createElement('span');
        name.className = 'chip-name';
        name.textContent = item.name;

        var remove = document.createElement('button');

        remove.type = 'button';
        remove.className = 'chip-remove';
        remove.textContent = '\u00d7';
        remove.setAttribute('aria-label', 'Remove ' + item.name);
        remove.addEventListener('click', function () {
          removeChip(item);
        });

        li.appendChild(name);
        li.appendChild(remove);
        if (highlighted !== null && highlighted.toLowerCase() === item.name.toLowerCase()) {
          li.classList.add('chip-highlight');
        }
        list.appendChild(li);
      });
    }

    function renderState() {
      var items = inventory(ctx);
      renderChips();
      var disabled = items.length < MIN_ITEMS;
      cta.disabled = disabled;
      cta.setAttribute('aria-disabled', disabled ? 'true' : 'false');
      hint.textContent = remainingText(items.length) + ' \u00b7 ' + countText(items.length);
    }

    function showError(message) {
      error.textContent = message;
      error.hidden = false;
      field.setAttribute('aria-invalid', 'true');
    }

    function clearError() {
      error.textContent = '';
      error.hidden = true;
      field.removeAttribute('aria-invalid');
    }

    function highlight(name) {
      highlighted = name;
      renderChips();
      setTimeout(function () {
        if (highlighted !== name) return;
        highlighted = null;
        renderChips();
      }, HIGHLIGHT_MS);
    }

    function addChip() {
      var name = field.value.trim();
      if (name.length < MIN_LENGTH) {
        showError('Use at least 3 letters');
        field.focus();
        return false;
      }
      var items = inventory(ctx);
      var duplicate = items.some(function (item) {
        return item.name.toLowerCase() === name.toLowerCase();
      });
      if (duplicate) {
        clearError();
        field.value = '';
        highlight(name);
        return false;
      }
      clearError();
      items.push({ name: name, source: 'manual' });
      highlighted = null;
      field.value = '';
      write(ctx.state);
      renderState();
      field.focus();
      return true;
    }

    function removeChip(item) {
      var items = inventory(ctx);
      var index = items.indexOf(item);
      if (index !== -1) items.splice(index, 1);
      write(ctx.state);
      renderState();
      field.focus();
    }

    field.addEventListener('input', clearError);
    field.addEventListener('keydown', function (event) {
      if (event.key === 'Enter' && !event.isComposing) {
        event.preventDefault();
        addChip();
      }
    });
    addButton.addEventListener('click', addChip);

    cta.addEventListener('click', function () {
      if (cta.disabled) return;
      // S2 (results) ships with UI-004; until then the shell keeps S1.
    });

    renderState();
    field.focus();
  };
})();

// index.html loads js/app.js before this file, so the shell's first render
// ran while FridgyUI.s1 did not exist yet and #app is still empty. Now that
// the screen is registered, render it again - but only if the shell is still
// on S1 and nothing has drawn it in the meantime.
(function () {
  if (typeof FridgyApp !== 'object' || !FridgyApp || !FridgyApp.root) return;
  var root = FridgyApp.root;
  if (root.dataset.screen !== 's1') return;
  function rerender() {
    if (FridgyApp.root.dataset.screen !== 's1') return;
    if (FridgyApp.root.children.length) return;
    FridgyApp.navigate('s1');
  }
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', rerender);
  } else {
    rerender();
  }
})();
