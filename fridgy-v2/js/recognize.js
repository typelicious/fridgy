/* Fridgy v2 - simulated recognition. Implemented by REC-001. */

var FridgyRecognize = (function () {
  'use strict';

  var SCHEMA_VERSION = 1;
  var MAX_ITEMS = 10;

  // Curated demo fixtures (OQ-15): 3 sample photos, 6 to 10 lower-case
  // ingredient names each. Names come from the cooking vocabulary that
  // DATA-001 recipes use; `tomatoes` is singularized by CORE-001 to `tomato`.
  var FIXTURES = {
    'salad-drawer': [
      'eggs', 'spinach', 'cherry tomatoes', 'onion',
      'carrot', 'lemon', 'olive oil', 'parsley',
    ],
    'fridge-door': [
      'butter', 'yogurt', 'eggs', 'carrot',
      'bell pepper', 'lemon', 'olive oil',
    ],
    'pasta-shelf': [
      'pasta', 'garlic', 'chili flakes', 'olive oil',
      'parsley', 'red onion', 'spinach', 'eggs', 'tomato',
    ],
  };

  var DEFAULT_FIXTURE = 'salad-drawer';
  var NOTICE_UNRECOGNIZED = 'Recognition is unavailable. Please add your items by hand.';

  // The chosen photo is described by a sample id only. File names, sizes and
  // image bytes are never read, so nothing identifies the user.
  function fixtureFor(sampleId) {
    if (typeof sampleId === 'string' &&
        Object.prototype.hasOwnProperty.call(FIXTURES, sampleId)) {
      return sampleId;
    }
    return DEFAULT_FIXTURE;
  }

  /**
   * Deterministically "recognize" ingredients for a chosen photo.
   * @param {*} [meta] adapter metadata. Supported field: `sampleId` (one of
   *   the curated sample ids). Unknown or missing input returns the default
   *   fixture.
   * @returns {{schemaVersion: number, simulated: true, items: Array<{name: string}>}}
   */
  function recognize(meta) {
    var sampleId = (meta !== null && typeof meta === 'object') ? meta.sampleId : undefined;
    return {
      schemaVersion: SCHEMA_VERSION,
      simulated: true,
      items: FIXTURES[fixtureFor(sampleId)].slice(0, MAX_ITEMS).map(function (name) {
        return { name: name };
      }),
    };
  }

  /**
   * Validate a recognition result before the UI may show it. A future real
   * adapter is not allowed to slip in unlabeled: only a result that declares
   * the known schema version and `simulated: true` is accepted. Anything else
   * is rejected with a visible notice instead of a list of items.
   * @param {*} result the adapter result to validate.
   * @returns {{ok: true, result: *} | {ok: false, notice: string}}
   */
  function consume(result) {
    if (result === null || typeof result !== 'object') {
      return { ok: false, notice: NOTICE_UNRECOGNIZED };
    }
    if (result.schemaVersion !== SCHEMA_VERSION) {
      return { ok: false, notice: NOTICE_UNRECOGNIZED };
    }
    if (result.simulated !== true) {
      return { ok: false, notice: NOTICE_UNRECOGNIZED };
    }
    return { ok: true, result: result };
  }

  return {
    schemaVersion: SCHEMA_VERSION,
    fixtures: FIXTURES,
    recognize: recognize,
    consume: consume,
  };
}());
