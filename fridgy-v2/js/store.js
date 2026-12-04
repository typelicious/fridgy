/* Fridgy v2 - persisted state. Implemented by DATA-003. */
(function (root) {
  'use strict';

  var STORAGE_KEY = 'fridgy.v2';
  var SCHEMA_VERSION = 1;
  var MAX_ITEM_LENGTH = 40;
  var MAX_ITEMS = 30;
  var ITEM_SOURCES = ['manual', 'photo-sim'];

  function emptyState() {
    return {
      schemaVersion: SCHEMA_VERSION,
      inventory: [],
      prefs: { diet: '', avoid: [], onboardingDone: false },
      cookLog: []
    };
  }

  function clone(value) {
    return JSON.parse(JSON.stringify(value));
  }

  function isRecord(value) {
    return typeof value === 'object' && value !== null && !Array.isArray(value);
  }

  function normalizeItem(raw) {
    var item = isRecord(raw) ? raw : { name: raw };
    if (typeof item.name !== 'string' || !item.name.trim()) return null;
    // Truncate first so an over-long name cannot shadow a shorter one.
    var name = item.name.trim().slice(0, MAX_ITEM_LENGTH).trim();
    if (!name) return null;
    var source = ITEM_SOURCES.indexOf(item.source) === -1 ? 'manual' : item.source;
    return { name: name, source: source };
  }

  function normalizeInventory(raw) {
    if (!Array.isArray(raw)) return [];
    var seen = Object.create(null);
    var items = [];
    for (var i = 0; i < raw.length; i++) {
      var item = normalizeItem(raw[i]);
      if (!item) continue;
      var key = item.name.toLowerCase();
      if (seen[key]) continue;
      seen[key] = true;
      items.push(item);
      if (items.length === MAX_ITEMS) break;
    }
    return items;
  }

  function normalizePrefs(raw) {
    var prefs = emptyState().prefs;
    if (!isRecord(raw)) return prefs;
    if (typeof raw.diet === 'string') prefs.diet = raw.diet;
    if (Array.isArray(raw.avoid)) {
      prefs.avoid = raw.avoid.filter(function (tag) { return typeof tag === 'string'; });
    }
    prefs.onboardingDone = raw.onboardingDone === true;
    return prefs;
  }

  function normalizeCookLog(raw) {
    if (!Array.isArray(raw)) return [];
    return raw.filter(isRecord).map(clone);
  }

  function normalizeStats(raw) {
    if (!isRecord(raw)) return null;
    var stats = {};
    ['shown', 'removed', 'manualAdded'].forEach(function (field) {
      if (typeof raw[field] === 'number' && isFinite(raw[field])) stats[field] = raw[field];
    });
    return stats;
  }

  // Accepts only records of the current schema version; anything else is
  // treated as foreign data and never written back.
  function normalizeRecord(raw) {
    if (!isRecord(raw) || raw.schemaVersion !== SCHEMA_VERSION) return null;
    // Fields the contract declares are required must have their declared
    // shape; otherwise the record is not ours to rewrite.
    if (raw.inventory !== undefined && !Array.isArray(raw.inventory)) return null;
    if (raw.prefs !== undefined && !isRecord(raw.prefs)) return null;
    if (raw.cookLog !== undefined && !Array.isArray(raw.cookLog)) return null;
    if (raw.recognitionStats !== undefined && !isRecord(raw.recognitionStats)) return null;
    var state = {
      schemaVersion: SCHEMA_VERSION,
      inventory: normalizeInventory(raw.inventory),
      prefs: normalizePrefs(raw.prefs),
      cookLog: normalizeCookLog(raw.cookLog)
    };
    var stats = normalizeStats(raw.recognitionStats);
    if (stats) state.recognitionStats = stats;
    return state;
  }

  function storage() {
    try {
      return root.localStorage || null;
    } catch (err) {
      return null;
    }
  }

  function readRaw(target) {
    try {
      return target.getItem(STORAGE_KEY);
    } catch (err) {
      return undefined;
    }
  }

  var store = {
    key: STORAGE_KEY,
    schemaVersion: SCHEMA_VERSION,
    maxItemLength: MAX_ITEM_LENGTH,
    maxItems: MAX_ITEMS,
    status: 'ok',
    _state: null,

    empty: emptyState,

    load: function (target) {
      target = target || storage();
      if (!target) {
        store.status = 'memory';
        store._state = store._state || emptyState();
        return clone(store._state);
      }
      var raw = readRaw(target);
      // An unreadable store must not mask edits that only live in memory.
      if (raw === undefined || (raw === null && store.status === 'memory')) {
        store.status = 'memory';
        store._state = store._state || emptyState();
        return clone(store._state);
      }
      if (raw === null) {
        store.status = 'ok';
        store._state = emptyState();
        return clone(store._state);
      }
      var parsed;
      try {
        parsed = JSON.parse(raw);
      } catch (err) {
        store.status = 'readonly';
        // Keep any in-memory state: it is newer than the foreign record.
        store._state = store._state || emptyState();
        return clone(store._state);
      }
      var state = normalizeRecord(parsed);
      if (!state) {
        store.status = 'readonly';
        store._state = store._state || emptyState();
        return clone(store._state);
      }
      store.status = 'ok';
      store._state = state;
      return clone(state);
    },

    save: function (state, target) {
      // A missing version means "the working state the app edits"; anything
      // else must be exactly the current version.
      var normalized = normalizeRecord(
        isRecord(state) && state.schemaVersion === undefined
          ? Object.assign({}, state, { schemaVersion: SCHEMA_VERSION })
          : state
      ) || emptyState();
      store._state = normalized;
      target = target || storage();
      if (!target) {
        store.status = 'memory';
        return clone(normalized);
      }
      try {
        target.setItem(STORAGE_KEY, JSON.stringify(normalized));
      } catch (err) {
        store.status = 'memory';
        return clone(normalized);
      }
      // A previous load may have flagged foreign data at this key; writing
      // our own record replaces it and clears the flag. A successful write
      // also proves storage is reachable again after a memory fallback.
      store.status = 'ok';
      return clone(normalized);
    },

    reset: function (target) {
      target = target || storage();
      store._state = emptyState();
      if (!target) {
        store.status = 'memory';
        return;
      }
      try {
        target.removeItem(STORAGE_KEY);
      } catch (err) {
        store.status = 'memory';
        return;
      }
      // Only claim "ok" when the key is verifiably gone; a key we could not
      // read before removal stays flagged readonly.
      store.status = readRaw(target) === null ? 'ok' : store.status;
    }
  };

  root.FridgyStore = store;
})(typeof globalThis !== 'undefined' ? globalThis : this);
