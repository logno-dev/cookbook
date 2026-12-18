import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readFileSync, mkdtempSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { createClient } from '@libsql/client';
import { drizzle } from 'drizzle-orm/libsql';
import { getTableConfig } from 'drizzle-orm/sqlite-core';
import { eq } from 'drizzle-orm';
import * as schema from '../src/db/schema.ts';
import { changeRecipeLink, getRecipeLinks, replaceRecipeLinks } from '../src/lib/recipe-links.ts';

async function fixture(t: { after: (fn: () => void) => void }) {
  const directory = mkdtempSync(join(tmpdir(), 'recipe-links-test-'));
  const client = createClient({ url: `file:${join(directory, 'test.sqlite')}` });
  t.after(() => { client.close(); rmSync(directory, { recursive: true, force: true }); });
  const { name, columns } = getTableConfig(schema.recipes);
  await client.execute(`CREATE TABLE "${name}" (${columns.map(c => `"${c.name}" ${c.getSQLType()}${c.primary ? ' PRIMARY KEY' : ''}${c.notNull ? ' NOT NULL' : ''}`).join(', ')})`);
  await client.executeMultiple(readFileSync(new URL('../drizzle/0010_recipe_links.sql', import.meta.url), 'utf8'));
  const db = drizzle(client, { schema });
  await db.insert(schema.recipes).values([
    { id: 'dough', userId: 'alice', title: 'Dough', ingredients: [], instructions: [] },
    { id: 'pizza', userId: 'alice', title: 'Pizza', ingredients: [], instructions: [] },
    { id: 'private', userId: 'bob', title: 'Private recipe', ingredients: [], instructions: [] },
  ]);
  return db;
}

test('links recipes with automatic backlinks; duplicate additions are harmless', async t => {
  const db = await fixture(t);
  await changeRecipeLink(db, 'alice', 'dough', 'pizza');
  await changeRecipeLink(db, 'alice', 'dough', 'pizza');
  assert.deepEqual(await getRecipeLinks(db, 'alice', 'dough'), {
    outgoing: [{ id: 'pizza', title: 'Pizza' }], incoming: [],
  });
  assert.deepEqual(await getRecipeLinks(db, 'alice', 'pizza'), {
    outgoing: [], incoming: [{ id: 'dough', title: 'Dough' }],
  });
  await db.update(schema.recipes).set({ title: 'Pizza night' }).where(eq(schema.recipes.id, 'pizza'));
  assert.equal((await getRecipeLinks(db, 'alice', 'dough')).outgoing[0].title, 'Pizza night');
  await changeRecipeLink(db, 'alice', 'dough', 'pizza', true);
  assert.deepEqual(await getRecipeLinks(db, 'alice', 'pizza'), { outgoing: [], incoming: [] });
});

test('rejects self links, malformed IDs, missing recipes and cross-user reads/writes', async t => {
  const db = await fixture(t);
  for (const target of [null, '', 42, {}, 'dough']) {
    await assert.rejects(changeRecipeLink(db, 'alice', 'dough', target), { status: 400 });
  }
  for (const [user, source, target] of [
    ['alice', 'dough', 'private'], ['bob', 'dough', 'private'],
    ['alice', 'missing', 'pizza'], ['alice', 'dough', 'missing'],
  ]) {
    await assert.rejects(changeRecipeLink(db, user, source, target), { status: 404 });
    await assert.rejects(changeRecipeLink(db, user, source, target, true), { status: 404 });
  }
  await assert.rejects(getRecipeLinks(db, 'bob', 'dough'), { status: 404 });
  assert.equal((await db.select().from(schema.recipeLinks)).length, 0);
});

test('deleting either recipe cascades link cleanup', async t => {
  const db = await fixture(t);
  for (const deletedId of ['pizza', 'dough']) {
    await changeRecipeLink(db, 'alice', 'dough', 'pizza');
    await db.delete(schema.recipes).where(eq(schema.recipes.id, deletedId));
    assert.equal((await db.select().from(schema.recipeLinks)).length, 0);
    await db.insert(schema.recipes).values({
      id: deletedId, userId: 'alice', title: deletedId, ingredients: [], instructions: [],
    });
  }
});

test('editor saves replace links and clear backlinks when links are removed', async t => {
  const db = await fixture(t);
  await db.transaction(tx => replaceRecipeLinks(tx, 'alice', 'dough', ['pizza', 'pizza']));
  assert.deepEqual((await getRecipeLinks(db, 'alice', 'pizza')).incoming, [{ id: 'dough', title: 'Dough' }]);
  await db.transaction(tx => replaceRecipeLinks(tx, 'alice', 'dough', []));
  assert.deepEqual(await getRecipeLinks(db, 'alice', 'dough'), { outgoing: [], incoming: [] });
  assert.deepEqual((await getRecipeLinks(db, 'alice', 'pizza')).incoming, []);
});

test('invalid editor links roll back the entire recipe save and retain existing links', async t => {
  const db = await fixture(t);
  await changeRecipeLink(db, 'alice', 'dough', 'pizza');
  for (const [targets, status] of [
    [null, 400], [[''], 400], [['dough'], 400], [['private'], 404], [['missing'], 404],
  ] as const) {
    await assert.rejects(db.transaction(async tx => {
      await tx.update(schema.recipes).set({ title: 'Unsaved title' }).where(eq(schema.recipes.id, 'dough'));
      await replaceRecipeLinks(tx, 'alice', 'dough', targets);
    }), { status });
    const [recipe] = await db.select().from(schema.recipes).where(eq(schema.recipes.id, 'dough'));
    assert.equal(recipe.title, 'Dough');
    assert.deepEqual((await getRecipeLinks(db, 'alice', 'dough')).outgoing, [{ id: 'pizza', title: 'Pizza' }]);
  }
});
