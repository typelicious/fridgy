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
    return count < MIN_ITEMS ? count + ' of ' + MIN_ITEMS + ' added' : count + (count === 1 ? ' ingredient' : ' ingredients');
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

  // A recognized photo item. `source` is "photo-sim" so it survives a reload
  // through the store (UI-007, criterion 3); `kept` is the per-Acceptance
  // toggle this screen owns, not persisted.
  function photoItem(name) {
    return { name: name, source: 'photo-sim', kept: true };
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

    // UI-007: a secondary control to choose a photo. The label is the visible
    // control; the hidden (sr-only) file input inside it carries the actual
    // accept/capture contract so the control stays keyboard reachable.
    var photoButton = document.createElement('button');
    photoButton.type = 'button';
    photoButton.className = 'btn-secondary fridge-photo';
    photoButton.textContent = 'Add a photo of your fridge';

    var photoLabel = document.createElement('span');
    photoLabel.className = 'sr-only';
    photoLabel.textContent = 'Choose a photo of your fridge';

    var photoInput = document.createElement('input');
    photoInput.type = 'file';
    photoInput.className = 'fridge-photo-input sr-only';
    photoInput.setAttribute('accept', 'image/*');
    photoInput.setAttribute('capture', 'environment');
    photoInput.appendChild(photoLabel);

    photoButton.addEventListener('click', function () {
      // Only the chosen file is ever described (a sample group); its bytes,
      // name and size are never read.
      if (typeof photoInput.click === 'function') photoInput.click();
    });

    var error = document.createElement('p');
    error.className = 'fridge-error';
    error.setAttribute('role', 'alert');
    error.hidden = true;

    var simNotice = document.createElement('p');
    simNotice.className = 'fridge-sim';
    simNotice.textContent = 'Simulated recognition for the demo';

    // UI-007: the photo never leaves the device. Only an orientation sample id
    // is described; image bytes, file name and size are never read or stored.
    var deviceNotice = document.createElement('p');
    deviceNotice.className = 'fridge-device';
    deviceNotice.textContent = 'Photo stays on your device';

    var photoList = document.createElement('ul');
    photoList.className = 'photo-chip-list';
    photoList.setAttribute('aria-label', 'Recognized ingredients');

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

    // Photo first: the screen opens with the photo control, the recognized
    // list is where the user decides what to use, typing is the fallback.
    var lead = document.createElement('p');
    lead.className = 'fridge-lead';
    lead.textContent = 'Start with a photo. You decide what to use.';

    ctx.root.appendChild(heading);
    ctx.root.appendChild(lead);
    ctx.root.appendChild(photoButton);
    ctx.root.appendChild(simNotice);
    ctx.root.appendChild(deviceNotice);
    ctx.root.appendChild(photoList);
    ctx.root.appendChild(label);
    ctx.root.appendChild(field);
    ctx.root.appendChild(addButton);
    ctx.root.appendChild(photoInput); // visually hidden; kept after the text field
    ctx.root.appendChild(error);
    ctx.root.appendChild(list);
    ctx.root.appendChild(hint);
    ctx.root.appendChild(cta);
    var statusNotice = notice(ctx, ctx.statusNotice);
    if (statusNotice) ctx.root.appendChild(statusNotice);

    var highlighted = null;
    var photoItems = [];
    // UI-007, criterion 6: manual adds since the last photo. Only the count is
    // kept; the names live in the inventory like any other manual chip.
    var manualSincePhoto = 0;

    function renderChips() {
      var items = inventory(ctx);
      list.textContent = '';
      items.forEach(function (item) {
        var li = document.createElement('li');
        li.className = 'chip';

        var art = document.createElement('span');
        art.className = 'chip-art';
        art.setAttribute('aria-hidden', 'true');
        art.textContent = typeof FridgyArt === 'object' ? FridgyArt.ingredient(item.name) : '';
        li.appendChild(art);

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

    // One recognized item: a chip with a visible kept/removed text toggle and
    // a real button target (>= 44x44 px, keyboard reachable). The state text
    // changes synchronously, so the list updates instantly once it appears.
    function renderPhotoList() {
      photoList.textContent = '';
      photoItems.forEach(function (item) {
        var li = document.createElement('li');
        li.className = 'photo-chip';

        var pArt = document.createElement('span');
        pArt.className = 'chip-art';
        pArt.setAttribute('aria-hidden', 'true');
        pArt.textContent = typeof FridgyArt === 'object' ? FridgyArt.ingredient(item.name) : '';
        li.appendChild(pArt);

        var name = document.createElement('span');
        name.className = 'photo-chip-name';
        name.textContent = item.name;

        var toggle = document.createElement('button');
        toggle.type = 'button';
        toggle.className = 'photo-chip-toggle';
        toggle.textContent = item.kept ? 'kept' : 'removed';
        toggle.setAttribute('aria-label', item.name + ': ' + (item.kept ? 'kept' : 'removed'));
        toggle.setAttribute('aria-pressed', item.kept ? 'true' : 'false');
        toggle.addEventListener('click', function () { togglePhoto(item); });

        li.appendChild(name);
        li.appendChild(toggle);
        photoList.appendChild(li);
      });
    }

    function renderState() {
      var items = inventory(ctx);
      renderChips();
      renderPhotoList();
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
      manualSincePhoto += 1;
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

    // Toggle a recognized item between kept and removed. Kept items enter the
    // inventory; removed items leave it. The photo bytes are never touched.
    function togglePhoto(item) {
      item.kept = !item.kept;
      var items = inventory(ctx);
      if (item.kept) {
        if (!items.some(function (i) { return i.name.toLowerCase() === item.name.toLowerCase(); })) {
          items.push({ name: item.name, source: 'photo-sim' });
        }
      } else {
        var idx = items.findIndex(function (i) { return i.name.toLowerCase() === item.name.toLowerCase(); });
        if (idx !== -1) items.splice(idx, 1);
      }
      write(ctx.state);
      renderState();
    }

    function choosePhoto() {
      var recognize = (typeof FridgyRecognize === 'object' && FridgyRecognize)
        ? FridgyRecognize : null;
      // No photo bytes are read. The chosen file supplies only an orientation
      // sample id; recognition is simulated from a static fixture.
      var meta = { sampleId: 'salad-drawer' };
      var result = recognize && recognize.recognize ? recognize.recognize(meta) : null;
      var valid = recognize && recognize.consume ? recognize.consume(result) : null;
      if (!valid || valid.ok !== true) {
        return;
      }
      var names = (valid.result.items || []).map(function (item) {
        return typeof item === 'string' ? item : item.name;
      }).filter(function (name) {
        return typeof name === 'string' && name.trim().length >= MIN_LENGTH;
      });
      // The counts describe the list as it stands from this photo: how many
      // chips are shown and how many of them are removed.
      reportPhotoCounts(names.length, photoItems.filter(function (item) {
        return !item.kept;
      }).length);
      // A newly chosen photo replaces the previous list rather than
      // accumulating onto it: kept prior items leave the inventory first.
      var items = inventory(ctx);
      var kept = photoItems.filter(function (item) { return item.kept; });
      kept.forEach(function (item) {
        var idx = items.findIndex(function (i) { return i.name.toLowerCase() === item.name.toLowerCase(); });
        if (idx !== -1) items.splice(idx, 1);
      });
      photoItems = names.map(photoItem);
      photoItems.forEach(function (item) {
        if (!items.some(function (i) { return i.name.toLowerCase() === item.name.toLowerCase(); })) {
          items.push({ name: item.name, source: 'photo-sim' });
        }
      });
      write(ctx.state);
      renderState();
      field.focus();
    }

    // Hand counts only to js/measure.js: how many recognized chips the photo
    // shows, how many are removed and how many items were added by hand since
    // the previous photo. No photo, file name, size or image data is passed
    // or stored. MEAS-001 owns that module; while it is absent the hand-off
    // is a no-op.
    function reportPhotoCounts(shown, removed) {
      var counts = {
        shown: shown,
        removed: removed,
        manualAdded: manualSincePhoto
      };
      manualSincePhoto = 0;
      var measure = (typeof FridgyMeasure === 'object' && FridgyMeasure) ? FridgyMeasure : null;
      if (measure && typeof measure.recordPhoto === 'function') measure.recordPhoto(counts);
    }

    field.addEventListener('input', clearError);
    field.addEventListener('keydown', function (event) {
      if (event.key === 'Enter' && !event.isComposing) {
        event.preventDefault();
        addChip();
      }
    });
    addButton.addEventListener('click', addChip);
    photoInput.addEventListener('change', choosePhoto);

    cta.addEventListener('click', function () {
      if (cta.disabled) return;
      ctx.navigate('s2');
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
