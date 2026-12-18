import type { APIEvent } from '@solidjs/start/server';
import { db } from '~/db';
import { requireAuth } from '~/lib/middleware';
import { changeRecipeLink, getRecipeLinks, RecipeLinkError } from '~/lib/recipe-links';

async function handle(event: APIEvent, method: 'GET' | 'POST' | 'DELETE') {
  try {
    const user = await requireAuth(event);
    const recipeId = event.params.id;
    if (!recipeId) throw new RecipeLinkError('Recipe ID is required.', 400);
    if (method === 'GET') return Response.json(await getRecipeLinks(db, user.id, recipeId));
    const body = await event.request.json();
    await changeRecipeLink(db, user.id, recipeId, body?.targetRecipeId, method === 'DELETE');
    return Response.json({ success: true });
  } catch (error) {
    if (error instanceof RecipeLinkError) {
      return Response.json({ error: error.message }, { status: error.status });
    }
    if (error instanceof Error && ['Authentication required', 'Invalid session'].includes(error.message)) {
      return Response.json({ error: 'Authentication required' }, { status: 401 });
    }
    if (error instanceof SyntaxError) {
      return Response.json({ error: 'Invalid request body.' }, { status: 400 });
    }
    console.error('Recipe links error:', error);
    return Response.json({ error: 'Could not load or update recipe links.' }, { status: 500 });
  }
}

export const GET = (event: APIEvent) => handle(event, 'GET');
export const POST = (event: APIEvent) => handle(event, 'POST');
export const DELETE = (event: APIEvent) => handle(event, 'DELETE');
