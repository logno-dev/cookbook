import { A } from '@solidjs/router';
import { createResource, For, Show } from 'solid-js';
import { ArrowLeft, ArrowRight } from 'lucide-solid';
import { api } from '~/lib/api-client';

export type LinkedRecipe = { id: string; title: string };
type Links = { outgoing: LinkedRecipe[]; incoming: LinkedRecipe[] };

export default function RecipeLinks(props: { recipeId: string }) {
  const [links, { refetch }] = createResource(
    () => props.recipeId,
    id => api.call<Links>(`/api/recipes/${encodeURIComponent(id)}/links`),
  );

  return (
    <section aria-label="Linked recipes" class="space-y-4">
      <Show when={links.error}>
        <p role="alert" class="text-sm text-red-600">
          Could not load linked recipes. <button onClick={() => refetch()} class="underline">Retry</button>
        </p>
      </Show>
      <Show when={links()?.outgoing.length}>
        <div class="linked-recipes-panel space-y-3">
          <h2 class="font-semibold text-gray-900 dark:text-stone-100">Continue with</h2>
          <p class="text-sm text-gray-600 dark:text-stone-400">Recipes to make after the final step.</p>
          <ul class="space-y-2">
            <For each={links()?.outgoing}>
              {linked => <li><A href={`/recipe/${encodeURIComponent(linked.id)}`} class="inline-flex items-center gap-2 hover:underline">
                {linked.title}<ArrowRight size={16} aria-hidden="true" />
              </A></li>}
            </For>
          </ul>
        </div>
      </Show>
      <Show when={links()?.incoming.length}>
        <div class="linked-recipes-panel space-y-3">
          <h2 class="font-semibold text-gray-900 dark:text-stone-100">Linked from</h2>
          <ul class="space-y-2">
            <For each={links()?.incoming}>
              {linked => <li><A href={`/recipe/${encodeURIComponent(linked.id)}`} class="inline-flex items-center gap-2 hover:underline">
                <ArrowLeft size={16} aria-hidden="true" />{linked.title}
              </A></li>}
            </For>
          </ul>
        </div>
      </Show>
    </section>
  );
}
