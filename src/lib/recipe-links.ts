import { and, asc, eq } from 'drizzle-orm';
import type { db as database } from '../db/index';
import { recipes, recipeLinks } from '../db/schema.ts';

export class RecipeLinkError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.status = status;
  }
}

async function requireRecipe(db: Pick<typeof database, 'select'>, recipeId: string, userId: string) {
  const [recipe] = await db.select({ id: recipes.id }).from(recipes)
    .where(and(eq(recipes.id, recipeId), eq(recipes.userId, userId)));
  if (!recipe) throw new RecipeLinkError('Recipe not found.', 404);
}

export async function getRecipeLinks(db: typeof database, userId: string, recipeId: string) {
  await requireRecipe(db, recipeId, userId);
  const fields = { id: recipes.id, title: recipes.title };
  const [outgoing, incoming] = await Promise.all([
    db.select(fields).from(recipeLinks)
      .innerJoin(recipes, eq(recipes.id, recipeLinks.targetRecipeId))
      .where(and(eq(recipeLinks.sourceRecipeId, recipeId), eq(recipes.userId, userId)))
      .orderBy(asc(recipes.title)),
    db.select(fields).from(recipeLinks)
      .innerJoin(recipes, eq(recipes.id, recipeLinks.sourceRecipeId))
      .where(and(eq(recipeLinks.targetRecipeId, recipeId), eq(recipes.userId, userId)))
      .orderBy(asc(recipes.title)),
  ]);
  return { outgoing, incoming };
}

export async function changeRecipeLink(
  db: typeof database, userId: string, sourceId: string, targetId: unknown, remove = false,
) {
  if (typeof targetId !== 'string' || !targetId.trim()) {
    throw new RecipeLinkError('Select a recipe to link.', 400);
  }
  if (sourceId === targetId) throw new RecipeLinkError('A recipe cannot link to itself.', 400);
  await db.transaction(async tx => {
    await requireRecipe(tx, sourceId, userId);
    await requireRecipe(tx, targetId, userId);
    if (remove) {
      await tx.delete(recipeLinks).where(and(
        eq(recipeLinks.sourceRecipeId, sourceId), eq(recipeLinks.targetRecipeId, targetId),
      ));
    } else {
      await tx.insert(recipeLinks).values({ sourceRecipeId: sourceId, targetRecipeId: targetId })
        .onConflictDoNothing();
    }
  });
}
