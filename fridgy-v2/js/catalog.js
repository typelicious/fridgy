/* Fridgy v2 - recipe catalog. Implemented by DATA-001.
 *
 * Every recipe carries the full shape the ranking and UI layers rely on:
 *   id, name, minutes, diet[], avoid[], ingredients[{name, staple}], steps[]
 *
 * Vocabulary:
 *   diet  - vegan, vegetarian, pescatarian, meat
 *   avoid - nuts, shellfish, gluten, dairy, eggs
 *
 * `diet` describes who the recipe suits; a vegan recipe is not re-tagged for
 * every stricter diet. Diet does not imply allergen safety: avoid tags are the
 * only trusted signal and the UI always says to check labels.
 */
(function (root) {
  'use strict';

  var DIET_VALUES = ['vegan', 'vegetarian', 'pescatarian', 'meat'];
  var AVOID_VALUES = ['nuts', 'shellfish', 'gluten', 'dairy', 'eggs'];

  // Staple ingredients that are assumed in every kitchen. They are flagged
  // staple:true so ranking can count them as present without them in the fridge.
  function i(name, staple) {
    return { name: name, staple: staple === true };
  }
  function s(name) {
    return i(name, false);
  }
  function st(name) {
    return i(name, true);
  }

  var RECIPES = [
    // ---------- 15 minutes or less ----------
    {
      id: 'fridge-raid-omelette',
      name: 'Fridge-Raid Omelette',
      minutes: 10,
      diet: ['vegetarian'],
      avoid: ['eggs', 'dairy'],
      ingredients: [
        s('eggs'), s('cheddar cheese'), s('tomato'), s('onion'), s('spinach'),
        st('butter'), st('salt'), st('black pepper'), st('olive oil'),
      ],
      steps: [
        'Beat the eggs with a pinch of salt and pepper.',
        'Soften the onion and tomato in butter or oil until juicy.',
        'Pour in the eggs, cook gently, then fold over the cheese and spinach.',
      ],
    },
    {
      id: 'garlic-chili-spaghetti',
      name: 'Garlic Chili Spaghetti',
      minutes: 15,
      diet: ['vegan'],
      avoid: ['gluten'],
      ingredients: [
        s('spaghetti'), s('garlic'), s('chili'), s('parsley'),
        st('olive oil'), st('salt'), st('black pepper'),
      ],
      steps: [
        'Boil the spaghetti in salted water until al dente.',
        'Warm the garlic and chili gently in plenty of olive oil.',
        'Toss the pasta with the oil, a splash of pasta water and the parsley.',
      ],
    },
    {
      id: 'egg-fried-rice-express',
      name: 'Egg Fried Rice Express',
      minutes: 15,
      diet: ['vegetarian'],
      avoid: ['eggs', 'gluten'],
      ingredients: [
        s('rice'), s('eggs'), s('spring onion'), s('soy sauce'), s('peas'),
        s('carrot'), s('garlic'),
        st('oil'), st('salt'),
      ],
      steps: [
        'Heat a wide pan until very hot and scramble the eggs.',
        'Add the cold rice, peas and carrot and toss for a few minutes.',
        'Season with soy sauce, garlic and spring onion.',
      ],
    },
    {
      id: 'tomato-garlic-toast',
      name: 'Tomato Garlic Toast',
      minutes: 10,
      diet: ['vegan'],
      avoid: ['gluten'],
      ingredients: [
        s('bread'), s('tomato'), s('garlic'), s('basil'),
        st('olive oil'), st('salt'), st('black pepper'),
      ],
      steps: [
        'Toast the bread until crisp.',
        'Rub the cut garlic over the hot toast and top with crushed tomato.',
        'Drizzle with olive oil, salt, pepper and basil.',
      ],
    },
    {
      id: 'avocado-bean-toast',
      name: 'Avocado Bean Toast',
      minutes: 10,
      diet: ['vegan'],
      avoid: ['gluten'],
      ingredients: [
        s('avocado'), s('cannellini beans'), s('lemon'), s('chili flakes'),
        s('bread'), st('olive oil'), st('salt'),
      ],
      steps: [
        'Mash the avocado with lemon juice, salt and chili flakes.',
        'Warm the beans and crush them roughly.',
        'Spoon beans and avocado onto toast and finish with olive oil.',
      ],
    },
    {
      id: 'chickpea-tuna-salad',
      name: 'Chickpea Tuna Salad',
      minutes: 10,
      diet: ['pescatarian'],
      avoid: [],
      ingredients: [
        s('chickpeas'), s('tuna'), s('tomato'), s('cucumber'), s('red onion'),
        s('lemon'), s('parsley'), st('olive oil'), st('salt'), st('black pepper'),
      ],
      steps: [
        'Drain the chickpeas and tuna.',
        'Chop the tomato, cucumber and red onion and combine with the lemon juice and olive oil.',
        'Fold everything together with the parsley and season.',
      ],
    },
    {
      id: 'quick-eggs-and-spinach',
      name: 'Quick Eggs and Spinach',
      minutes: 10,
      diet: ['vegetarian'],
      avoid: ['eggs', 'dairy'],
      ingredients: [
        s('eggs'), s('spinach'), s('onion'), s('chili'),
        st('butter'), st('salt'), st('black pepper'),
      ],
      steps: [
        'Soften the onion and chili in butter.',
        'Wilt in the spinach.',
        'Scramble in the eggs until just set and season.',
      ],
    },
    {
      id: 'caprese-salad',
      name: 'Caprese Salad',
      minutes: 10,
      diet: ['vegetarian'],
      avoid: ['dairy'],
      ingredients: [
        s('tomato'), s('mozzarella'), s('basil'),
        st('olive oil'), st('salt'), st('black pepper'),
      ],
      steps: [
        'Slice the tomato and mozzarella.',
        'Layer with torn basil.',
        'Dress with olive oil, salt and pepper.',
      ],
    },
    {
      id: 'cucumber-yogurt-salad',
      name: 'Cucumber Yogurt Salad',
      minutes: 10,
      diet: ['vegetarian'],
      avoid: ['dairy'],
      ingredients: [
        s('cucumber'), s('yogurt'), s('garlic'), s('mint'), s('lemon'),
        st('olive oil'), st('salt'),
      ],
      steps: [
        'Grate the cucumber and squeeze out the excess water.',
        'Stir it into the yogurt with grated garlic, lemon and chopped mint.',
        'Drizzle with olive oil and season.',
      ],
    },
    {
      id: 'sardines-on-toast',
      name: 'Sardines on Toast',
      minutes: 10,
      diet: ['pescatarian'],
      avoid: ['gluten'],
      ingredients: [
        s('sardines'), s('bread'), s('lemon'), s('parsley'),
        st('olive oil'), st('black pepper'),
      ],
      steps: [
        'Toast the bread.',
        'Top with sardines, a squeeze of lemon and parsley.',
        'Finish with olive oil and black pepper.',
      ],
    },

    // ---------- 20 to 30 minutes ----------
    {
      id: 'chickpea-spinach-skillet',
      name: 'Chickpea Spinach Skillet',
      minutes: 20,
      diet: ['vegan'],
      avoid: [],
      ingredients: [
        s('chickpeas'), s('spinach'), s('onion'), s('garlic'), s('tomato'),
        s('cumin'), st('olive oil'), st('salt'),
      ],
      steps: [
        'Fry the onion and garlic until soft.',
        'Add the cumin, tomato and chickpeas and simmer for 10 minutes.',
        'Wilt in the spinach and season.',
      ],
    },
    {
      id: 'mushroom-toast',
      name: 'Garlic Mushroom Toast',
      minutes: 20,
      diet: ['vegetarian'],
      avoid: ['gluten', 'dairy'],
      ingredients: [
        s('mushrooms'), s('garlic'), s('parsley'), s('bread'),
        st('butter'), st('salt'), st('black pepper'),
      ],
      steps: [
        'Fry the mushrooms in butter until golden.',
        'Add the garlic and cook for a minute more.',
        'Pile onto toast and finish with parsley, salt and pepper.',
      ],
    },
    {
      id: 'peanut-noodles',
      name: 'Sesame Peanut Noodles',
      minutes: 20,
      diet: ['vegan'],
      avoid: ['nuts', 'gluten'],
      ingredients: [
        s('noodles'), s('peanut butter'), s('soy sauce'), s('sesame oil'),
        s('cucumber'), s('garlic'), s('spring onion'), s('lime'),
        st('salt'),
      ],
      steps: [
        'Cook the noodles and rinse under cold water.',
        'Whisk peanut butter, soy sauce, sesame oil, lime juice and garlic.',
        'Toss with the noodles, cucumber and spring onion.',
      ],
    },
    {
      id: 'chicken-veggie-stir-fry',
      name: 'Chicken Veggie Stir-Fry',
      minutes: 25,
      diet: ['meat'],
      avoid: ['gluten'],
      ingredients: [
        s('chicken breast'), s('bell pepper'), s('broccoli'), s('soy sauce'),
        s('garlic'), s('ginger'), s('rice'),
        st('oil'), st('salt'),
      ],
      steps: [
        'Slice the chicken and stir-fry it until browned.',
        'Add the pepper, broccoli, garlic and ginger and toss for a few minutes.',
        'Stir in the soy sauce and serve over cooked rice.',
      ],
    },
    {
      id: 'tomato-chickpea-stew',
      name: 'Tomato Chickpea Stew',
      minutes: 30,
      diet: ['vegan'],
      avoid: [],
      ingredients: [
        s('chickpeas'), s('tomato'), s('onion'), s('garlic'), s('cumin'),
        s('paprika'), s('spinach'),
        st('olive oil'), st('salt'),
      ],
      steps: [
        'Sweat the onion and garlic in oil.',
        'Add the cumin, paprika, tomato and chickpeas and simmer for 20 minutes.',
        'Wilt in the spinach and season.',
      ],
    },
    {
      id: 'salmon-greens-tray',
      name: 'Salmon Greens Tray',
      minutes: 25,
      diet: ['pescatarian'],
      avoid: [],
      ingredients: [
        s('salmon'), s('broccoli'), s('lemon'), s('cherry tomatoes'),
        st('olive oil'), st('salt'), st('black pepper'),
      ],
      steps: [
        'Roast the broccoli and cherry tomatoes with oil and salt.',
        'Add the salmon for the last 12 minutes.',
        'Finish with lemon and black pepper.',
      ],
    },
    {
      id: 'lentil-walnut-salad',
      name: 'Lentil Walnut Salad',
      minutes: 20,
      diet: ['vegan'],
      avoid: ['nuts'],
      ingredients: [
        s('lentils'), s('walnuts'), s('cherry tomatoes'), s('red onion'),
        s('lemon'), s('parsley'), s('mixed greens'),
        st('olive oil'), st('salt'), st('black pepper'),
      ],
      steps: [
        'Rinse the cooked lentils and toss with the mixed greens.',
        'Add the halved cherry tomatoes, sliced red onion and walnuts.',
        'Dress with lemon, olive oil, salt and pepper.',
      ],
    },
    {
      id: 'cheesy-eggs-on-toast',
      name: 'Cheesy Eggs on Toast',
      minutes: 15,
      diet: ['vegetarian'],
      avoid: ['eggs', 'dairy', 'gluten'],
      ingredients: [
        s('eggs'), s('cheddar cheese'), s('chives'), s('bread'),
        st('butter'), st('salt'), st('black pepper'),
      ],
      steps: [
        'Toast the bread and butter it.',
        'Scramble the eggs slowly with the grated cheese.',
        'Spoon onto toast and finish with chives, salt and pepper.',
      ],
    },

    // ---------- up to 34 minutes ----------
    {
      id: 'pesto-pasta-peas',
      name: 'Pesto Pasta with Peas',
      minutes: 20,
      diet: ['vegetarian'],
      avoid: ['gluten', 'dairy', 'nuts'],
      ingredients: [
        s('pasta'), s('pesto'), s('frozen peas'), s('parmesan'), s('lemon'),
        st('olive oil'), st('salt'), st('black pepper'),
      ],
      steps: [
        'Cook the pasta, adding peas for the last two minutes.',
        'Drain and stir through the pesto.',
        'Finish with parmesan, lemon and black pepper.',
      ],
    },
    {
      id: 'tuna-pasta',
      name: 'Tuna Tomato Pasta',
      minutes: 25,
      diet: ['pescatarian'],
      avoid: ['gluten'],
      ingredients: [
        s('pasta'), s('tuna'), s('tomato'), s('garlic'),
        s('chili flakes'), s('parsley'),
        st('olive oil'), st('salt'), st('black pepper'),
      ],
      steps: [
        'Cook the pasta.',
        'Warm garlic, chili and tuna in olive oil, then stir in the tomato.',
        'Toss with the pasta and finish with parsley.',
      ],
    },
    {
      id: 'red-lentil-dahl',
      name: 'Red Lentil Dahl',
      minutes: 30,
      diet: ['vegan'],
      avoid: [],
      ingredients: [
        s('red lentils'), s('onion'), s('garlic'), s('ginger'), s('tomato'),
        s('turmeric'), s('coriander'), s('spinach'),
        st('oil'), st('salt'),
      ],
      steps: [
        'Fry the onion, garlic and ginger in oil.',
        'Add turmeric, tomato, lentils and water and simmer for 20 minutes.',
        'Stir in the spinach and coriander and season.',
      ],
    },
    {
      id: 'beany-tomato-soup',
      name: 'Beany Tomato Soup',
      minutes: 25,
      diet: ['vegan'],
      avoid: ['gluten'],
      ingredients: [
        s('cannellini beans'), s('tomato'), s('onion'), s('garlic'),
        s('basil'), s('bread'),
        st('olive oil'), st('salt'), st('black pepper'),
      ],
      steps: [
        'Soften the onion and garlic in oil.',
        'Add the tomato, beans and a little water and simmer for 15 minutes.',
        'Blend roughly, add torn basil and serve with toast.',
      ],
    },
    {
      id: 'vegetable-omelette',
      name: 'Vegetable Omelette',
      minutes: 15,
      diet: ['vegetarian'],
      avoid: ['eggs', 'dairy'],
      ingredients: [
        s('eggs'), s('bell pepper'), s('mushrooms'), s('onion'), s('cheddar cheese'),
        st('butter'), st('salt'), st('black pepper'),
      ],
      steps: [
        'Soften the pepper, mushrooms and onion in butter.',
        'Pour over the beaten eggs and cook until set.',
        'Fold with the cheese and season.',
      ],
    },
    {
      id: 'garlic-butter-shrimp',
      name: 'Garlic Butter Shrimp',
      minutes: 15,
      diet: ['pescatarian'],
      avoid: ['shellfish', 'dairy'],
      ingredients: [
        s('shrimp'), s('garlic'), s('parsley'), s('lemon'), s('chili'),
        st('butter'), st('salt'), st('black pepper'),
      ],
      steps: [
        'Melt the butter and cook the garlic and chili gently.',
        'Add the shrimp and cook until pink.',
        'Finish with lemon, parsley, salt and pepper.',
      ],
    },
    {
      id: 'hummus-plate',
      name: 'Hummus Plate',
      minutes: 10,
      diet: ['vegan'],
      avoid: ['nuts', 'gluten'],
      ingredients: [
        s('chickpeas'), s('tahini'), s('lemon'), s('garlic'), s('cucumber'),
        s('tomato'), s('pita'),
        st('olive oil'), st('salt'),
      ],
      steps: [
        'Blend the chickpeas, tahini, lemon, garlic and salt with a little water.',
        'Spread onto a plate and drizzle with olive oil.',
        'Serve with cucumber, tomato and toasted pita.',
      ],
    },
    {
      id: 'eggplant-tomato-bake',
      name: 'Eggplant Tomato Bake',
      minutes: 35,
      diet: ['vegetarian'],
      avoid: ['dairy'],
      ingredients: [
        s('eggplant'), s('tomato'), s('garlic'), s('onion'), s('mozzarella'),
        s('basil'), s('breadcrumbs'),
        st('olive oil'), st('salt'), st('black pepper'),
      ],
      steps: [
        'Slice and grill the eggplant.',
        'Layer with tomato sauce, mozzarella and basil.',
        'Top with breadcrumbs and bake for 20 minutes.',
      ],
    },
    {
      id: 'tuna-white-bean-salad',
      name: 'Tuna White Bean Salad',
      minutes: 10,
      diet: ['pescatarian'],
      avoid: [],
      ingredients: [
        s('tuna'), s('cannellini beans'), s('red onion'), s('lemon'),
        s('parsley'),
        st('olive oil'), st('salt'), st('black pepper'),
      ],
      steps: [
        'Drain the tuna and beans.',
        'Toss with thinly sliced red onion, lemon juice and olive oil.',
        'Finish with parsley, salt and pepper.',
      ],
    },
    {
      id: 'crispy-chickpeas',
      name: 'Crispy Roasted Chickpeas',
      minutes: 30,
      diet: ['vegan'],
      avoid: [],
      ingredients: [
        s('chickpeas'), s('paprika'), s('cumin'), s('garlic'),
        st('olive oil'), st('salt'),
      ],
      steps: [
        'Pat the chickpeas dry and toss with oil, paprika, cumin and salt.',
        'Roast until crisp and golden.',
        'Finish with grated garlic while still warm.',
      ],
    },
    {
      id: 'miso-soup-noodles',
      name: 'Miso Soup Noodles',
      minutes: 15,
      diet: ['vegetarian'],
      avoid: ['gluten'],
      ingredients: [
        s('noodles'), s('miso'), s('tofu'), s('mushrooms'), s('spring onion'),
        s('spinach'),
        st('water'), st('salt'),
      ],
      steps: [
        'Simmer the noodles and mushrooms in water.',
        'Add the tofu and spinach for the last two minutes.',
        'Whisk in the miso off the heat and finish with spring onion.',
      ],
    },
    {
      id: 'black-bean-tacos',
      name: 'Black Bean Tacos',
      minutes: 20,
      diet: ['vegan'],
      avoid: ['gluten'],
      ingredients: [
        s('black beans'), s('tortillas'), s('tomato'), s('red onion'),
        s('avocado'), s('lime'), s('coriander'), s('cumin'),
        st('oil'), st('salt'),
      ],
      steps: [
        'Fry the red onion and cumin in oil.',
        'Add the black beans and a splash of water and warm through.',
        'Fill the tortillas with beans, tomato, avocado and coriander, and finish with lime.',
      ],
    },
  ];

  var CATALOG = {
    schemaVersion: 1,
    dietValues: DIET_VALUES.slice(),
    avoidValues: AVOID_VALUES.slice(),
    recipes: RECIPES,
  };

  root.FridgyCatalog = CATALOG;
})(typeof globalThis !== 'undefined' ? globalThis : this);

if (typeof module !== 'undefined' && module.exports) {
  module.exports = globalThis.FridgyCatalog;
}
