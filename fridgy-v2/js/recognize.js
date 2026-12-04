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
      'cheese', 'lemon', 'olive oil', 'parsley',
    ],
    'fridge-door': [
      'milk', 'butter', 'yoghurt', 'cheddar',
      'eggs', 'carrots', 'potatoes', 'lemon',
    ],
    'pasta-shelf': [
      'pasta', 'garlic', 'chilli flakes', 'olive oil',
      'parsley', 'onion', 'spinach', 'eggs', 'cheese',
    ],
  };

  var DEFAULT_FIXTURE = 'salad-drawer';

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

  return {
    schemaVersion: SCHEMA_VERSION,
    fixtures: FIXTURES,
    recognize: recognize,
  };
}());
