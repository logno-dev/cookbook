import { A } from '@solidjs/router';
import { createMemo, createResource, createSignal, For, Show } from 'solid-js';
import { api } from '~/lib/api-client';
import { useToast } from '~/lib/notifications';

type LinkedRecipe = { id: string; title: string };
type Links = { outgoing: LinkedRecipe[]; incoming: LinkedRecipe[] };

export default function RecipeLinks(props: { recipeId: string; canManage: boolean }) {
  const toast = useToast();
  const [adding, setAdding] = createSignal(false);
  const [query, setQuery] = createSignal('');
  const [busy, setBusy] = createSignal(false);
  const endpoint = () => `/api/recipes/${encodeURIComponent(props.recipeId)}/links`;
  const [links, { refetch }] = createResource(
    () => props.recipeId,
    () => api.call<Links>(endpoint()),
  );
  const [candidates] = createResource(
    () => adding() && props.recipeId,
    () => api.getRecipes(),
  );
  const choices = createMemo(() => {
    const excluded = new Set([props.recipeId, ...(links()?.outgoing || []).map(r => r.id)]);
    return (candidates()?.recipes as LinkedRecipe[] || []).filter(r =>
      !excluded.has(r.id) && r.title.toLowerCase().includes(query().trim().toLowerCase()),
    );
  });

  const changeLink = async (targetRecipeId: string, remove = false) => {
    if (busy()) return;
    setBusy(true);
    try {
      await api.call(endpoint(), {
        method: remove ? 'DELETE' : 'POST',
        body: JSON.stringify({ targetRecipeId }),
      });
      await refetch();
      setAdding(false);
      setQuery('');
      toast.success(remove ? 'Recipe link removed.' : 'Recipe linked. Backlink added automatically.');
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Could not update recipe link.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <section aria-label="Linked recipes" class="space-y-4">
      <Show when={links.error}>
        <p role="alert" class="text-sm text-red-600">
          Could not load linked recipes. <button onClick={() => refetch()} class="underline">Retry</button>
        </p>
      </Show>
      <Show when={props.canManage || links()?.outgoing.length}>
        <div class="rounded-lg border border-emerald-200 dark:border-emerald-900 p-4 space-y-3">
          <h2 class="text-xl font-semibold text-gray-900 dark:text-stone-100">Continue with</h2>
          <p class="text-sm text-gray-600 dark:text-stone-400">Recipes to make after the final step.</p>
          <ul class="space-y-2">
            <For each={links()?.outgoing}>
              {linked => (
                <li class="flex items-center justify-between gap-3">
                  <A href={`/recipe/${encodeURIComponent(linked.id)}`} class="text-emerald-700 dark:text-emerald-400 hover:underline">
                    {linked.title} →
                  </A>
                  <Show when={props.canManage}>
                    <button disabled={busy()} onClick={() => changeLink(linked.id, true)}
                      aria-label={`Remove link to ${linked.title}`}
                      class="text-sm text-gray-500 dark:text-stone-400 hover:underline disabled:opacity-50">Remove</button>
                  </Show>
                </li>
              )}
            </For>
          </ul>
          <Show when={props.canManage}>
            <Show when={adding()} fallback={
              <button disabled={links.loading || !!links.error} onClick={() => setAdding(true)}
                class="text-sm font-medium text-emerald-700 dark:text-emerald-400 hover:underline disabled:opacity-50">
                + Link a recipe
              </button>
            }>
              <div class="space-y-2">
                <label for="linked-recipe-search" class="sr-only">Search your recipes</label>
                <input id="linked-recipe-search" type="search" value={query()}
                  onInput={e => setQuery(e.currentTarget.value)} placeholder="Search your recipes…"
                  class="w-full px-3 py-2 border border-gray-300 dark:border-stone-600 rounded-lg bg-white dark:bg-stone-700 text-gray-900 dark:text-stone-100" />
                <Show when={candidates.loading}><p class="text-sm text-gray-500">Loading recipes…</p></Show>
                <Show when={candidates.error}><p role="alert" class="text-sm text-red-600">Could not load recipes. <button class="underline" onClick={() => { setAdding(false); }}>Close and try again</button></p></Show>
                <ul class="max-h-56 overflow-y-auto space-y-1">
                  <For each={choices()}>
                    {candidate => <li><button disabled={busy()} onClick={() => changeLink(candidate.id)}
                      class="w-full text-left px-3 py-2 rounded-lg hover:bg-emerald-50 dark:hover:bg-stone-700 text-gray-900 dark:text-stone-100 disabled:opacity-50">
                      {candidate.title}
                    </button></li>}
                  </For>
                </ul>
                <Show when={!candidates.loading && !candidates.error && choices().length === 0}>
                  <p class="text-sm text-gray-500 dark:text-stone-400">No matching recipes to link.</p>
                </Show>
                <button disabled={busy()} onClick={() => setAdding(false)} class="text-sm text-gray-600 dark:text-stone-400 hover:underline">Cancel</button>
              </div>
            </Show>
          </Show>
        </div>
      </Show>
      <Show when={links()?.incoming.length}>
        <div class="rounded-lg bg-gray-50 dark:bg-stone-900 p-4 space-y-2">
          <h2 class="font-semibold text-gray-900 dark:text-stone-100">Linked from</h2>
          <ul class="space-y-2">
            <For each={links()?.incoming}>
              {linked => <li><A href={`/recipe/${encodeURIComponent(linked.id)}`}
                class="text-emerald-700 dark:text-emerald-400 hover:underline">← {linked.title}</A></li>}
            </For>
          </ul>
        </div>
      </Show>
    </section>
  );
}
