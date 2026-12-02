import assert from 'node:assert/strict';
import { test } from 'node:test';
import { parseRecipeText } from '../src/lib/recipe-scraper.ts';

test('organizes headed recipe text into structured recipe fields', () => {
  const recipe = parseRecipeText(`
Tomato Soup
Serves 4
Prep time: 10 min
Cook time: 30 min

Ingredients
2 tbsp olive oil
1 onion, diced

Instructions
1. Heat the oil for 2 minutes.
2. Add the onion and cook at 350 F.
  `);

  assert.equal(recipe.title, 'Tomato Soup');
  assert.equal(recipe.servings, 4);
  assert.equal(recipe.prepTime, 10);
  assert.equal(recipe.totalTime, 40);
  assert.deepEqual(recipe.ingredients[0], {
    quantity: '2',
    unit: 'tbsp',
    ingredient: 'olive oil',
    notes: undefined,
  });
  assert.equal(recipe.instructions[1].temperature, '350°F');
});

test('infers ingredients and directions when headings are missing', () => {
  const recipe = parseRecipeText(`
Quick Pancakes
2 cups flour
1 cup milk
Mix the flour and milk.
Cook until golden.
  `);

  assert.equal(recipe.ingredients.length, 2);
  assert.equal(recipe.instructions.length, 2);
  assert.equal(recipe.instructions[0].instruction, 'Mix the flour and milk.');
});
