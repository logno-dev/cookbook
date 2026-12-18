import { createMemo, createResource, createSignal, For, Show } from 'solid-js';
import { Link, Plus, Search, X } from 'lucide-solid';
import { api } from '~/lib/api-client';
import type { LinkedRecipe } from './RecipeLinks';

export default function RecipeLinkEditor(props: {
  recipeId?: string;
  value: LinkedRecipe[];
  onChange: (recipes: LinkedRecipe[]) => void;
  disabled?: boolean;
}) {
  const [adding, setAdding] = createSignal(false);
  const [query, setQuery] = createSignal('');
  const [candidates, { refetch }] = createResource(() => adding(), () => api.getRecipes());
  const choices = createMemo(() => {
    const excluded = new Set([props.recipeId, ...props.value.map(r => r.id)]);
    return (candidates()?.recipes as LinkedRecipe[] || []).filter(r =>
      !excluded.has(r.id) && r.title.toLowerCase().includes(query().trim().toLowerCase()),
    );
  });

  return (
    <section id="linked-recipes" class="recipe-editor-section space-y-3" aria-labelledby="linked-recipes-heading">
      <h2 id="linked-recipes-heading" class="flex items-center gap-2 text-xl font-semibold text-gray-900 dark:text-stone-100">
        <Link size={19} aria-hidden="true" />Linked recipes
      </h2>
      <p class="text-sm text-gray-600 dark:text-stone-400">
        Choose recipes to continue with after the last step. Backlinks are added automatically when you save.
      </p>
      <ul class="space-y-2">
        <For each={props.value}>
          {linked => <li class="flex items-center justify-between gap-3 rounded-lg border border-gray-200 dark:border-stone-700 px-3 py-2">
            <span class="text-sm text-gray-900 dark:text-stone-100">{linked.title}</span>
            <button type="button" disabled={props.disabled} class="icon-button shrink-0"
              aria-label={`Remove link to ${linked.title}`}
              onClick={() => props.onChange(props.value.filter(r => r.id !== linked.id))}>
              <X size={16} aria-hidden="true" />
            </button>
          </li>}
        </For>
      </ul>
      <Show when={adding()} fallback={
        <button type="button" disabled={props.disabled} onClick={() => setAdding(true)} class="secondary-button">
          <Plus size={16} aria-hidden="true" />Link a recipe
        </button>
      }>
        <div class="space-y-2">
          <label for="linked-recipe-search" class="sr-only">Search your recipes</label>
          <div class="collection-search">
            <Search size={18} aria-hidden="true" />
            <input id="linked-recipe-search" type="search" value={query()} disabled={props.disabled}
              onInput={e => setQuery(e.currentTarget.value)} placeholder="Search your recipes…"
              class="w-full border rounded-lg" />
          </div>
          <Show when={candidates.loading}><p class="text-sm text-gray-500">Loading recipes…</p></Show>
          <Show when={candidates.error}>
            <p role="alert" class="text-sm text-red-600">Could not load recipes. <button type="button" onClick={() => refetch()} class="underline">Retry</button></p>
          </Show>
          <ul class="max-h-56 overflow-y-auto space-y-1">
            <For each={choices()}>
              {candidate => <li><button type="button" disabled={props.disabled}
                onClick={() => {
                  props.onChange([...props.value, candidate]);
                  setAdding(false);
                  setQuery('');
                }}
                class="flex items-center gap-2 w-full text-left px-3 py-2 rounded-lg hover:bg-gray-100 dark:hover:bg-stone-700 text-gray-900 dark:text-stone-100 disabled:opacity-50">
                <Plus size={16} aria-hidden="true" />{candidate.title}
              </button></li>}
            </For>
          </ul>
          <Show when={!candidates.loading && !candidates.error && choices().length === 0}>
            <p class="text-sm text-gray-500 dark:text-stone-400">No matching recipes to link.</p>
          </Show>
          <button type="button" disabled={props.disabled} onClick={() => setAdding(false)} class="secondary-button">Close search</button>
        </div>
      </Show>
    </section>
  );
}
