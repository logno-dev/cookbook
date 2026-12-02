import { Title } from "@solidjs/meta";
import { Show, createSignal, createEffect, onMount } from "solid-js";
import { useAuth } from "~/lib/auth-context";
import { useNavigate } from "@solidjs/router";
import PageLayout from "~/components/PageLayout";
import { SkeletonDashboard } from "~/components/Skeletons";
import { SearchAndFilters, RecipesGrid, RecentCookbooks, RecentGroceryLists } from "~/components/DashboardSections";
import { useFilteredRecipes, useRecipes } from "~/lib/stores";
import { api } from "~/lib/api-client";
import { useToast } from "~/lib/notifications";

export default function Dashboard() {
  const { user, loading: authLoading } = useAuth();
  const navigate = useNavigate();
  const toast = useToast();
  const [mounted, setMounted] = createSignal(false);
  
  const [searchQuery, setSearchQuery] = createSignal("");
  const [selectedTags, setSelectedTags] = createSignal<string[]>([]);
  const [sortBy, setSortBy] = createSignal("createdAt");
  const [sortOrder, setSortOrder] = createSignal("desc");
  const [showAddRecipe, setShowAddRecipe] = createSignal(false);
  const [scrapeUrl, setScrapeUrl] = createSignal("");
  const [recipeText, setRecipeText] = createSignal("");
  const [importMode, setImportMode] = createSignal<"url" | "text">("url");
  const [isLoading, setIsLoading] = createSignal(false);
  const [error, setError] = createSignal("");

  // Ensure client-side only rendering for store-dependent components
  onMount(() => {
    setMounted(true);
  });

  // Non-blocking auth redirect
  createEffect(() => {
    if (!authLoading() && !user()) {
      navigate("/login", { replace: true });
    }
  });

  // Always call stores - let them handle SSR safety internally
  const recipesStore = useRecipes();
  const filteredRecipes = useFilteredRecipes(searchQuery, selectedTags, sortBy, sortOrder,
    () => recipesStore.error() ? [] : recipesStore.data());

  const handleScrapeRecipe = async () => {
    if (importMode() === "url" ? !scrapeUrl().trim() : !recipeText().trim()) return;
    
    setIsLoading(true);
    setError("");

    try {
      const scrapeData = await api.call("/api/recipes/scrape", {
        method: "POST",
        body: JSON.stringify(importMode() === "url" ? { url: scrapeUrl().trim() } : { text: recipeText().trim() }),
      });
      
      await api.call("/api/recipes", {
        method: "POST",
        body: JSON.stringify(scrapeData.recipe),
      });

      // Clear form and close modal
      setScrapeUrl("");
      setRecipeText("");
      setShowAddRecipe(false);
      
      // Invalidate the recipes cache to force a refresh
      recipesStore.invalidate();
      
      // Show success message
      toast.success(`Recipe "${scrapeData.recipe.title || 'imported'}" added successfully!`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "An error occurred");
      toast.error(err instanceof Error ? err.message : "Failed to import recipe");
    } finally {
      setIsLoading(false);
    }
  };

  const toggleTag = (tagId: string) => {
    const current = selectedTags();
    if (current.includes(tagId)) {
      setSelectedTags(current.filter(id => id !== tagId));
    } else {
      setSelectedTags([...current, tagId]);
    }
  };

  const formatTime = (minutes?: number) => {
    if (!minutes) return "";
    const hours = Math.floor(minutes / 60);
    const mins = minutes % 60;
    if (hours > 0) {
      return `${hours}h ${mins > 0 ? `${mins}m` : ""}`.trim();
    }
    return `${mins}m`;
  };

  const headerActions = () => (
    <div class="flex flex-col sm:flex-row gap-2">
      <select
        aria-label="Sort recipes by"
        value={sortBy()}
        onChange={(e) => setSortBy(e.currentTarget.value)}
        class="px-4 py-2 border border-gray-300 dark:border-stone-600 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-500 bg-white dark:bg-stone-700 text-gray-900 dark:text-stone-100"
      >
        <option value="createdAt">Sort by Date</option>
        <option value="title">Sort by Title</option>
        <option value="cookTime">Sort by Cook Time</option>
      </select>
      
      <select
        aria-label="Sort direction"
        value={sortOrder()}
        onChange={(e) => setSortOrder(e.currentTarget.value)}
        class="px-4 py-2 border border-gray-300 dark:border-stone-600 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-500 bg-white dark:bg-stone-700 text-gray-900 dark:text-stone-100"
      >
        <option value="desc">Descending</option>
        <option value="asc">Ascending</option>
      </select>
      
      {/* Desktop Add Recipe Button */}
      <button
        onClick={() => setShowAddRecipe(true)}
        class="hidden lg:flex px-6 py-2 bg-emerald-600 text-white rounded-lg hover:bg-emerald-700 focus:outline-none focus:ring-2 focus:ring-emerald-500 whitespace-nowrap"
      >
        Add Recipe
      </button>
    </div>
  );

  return (
    <>
      <Title>Dashboard - Recipe Curator</Title>
      {/* Show skeleton while auth is loading or not mounted */}
      {authLoading() || !user() || !mounted() ? (
        <main class="app-page min-h-screen pt-16">
          <div class="max-w-7xl mx-auto px-4 py-8">
            <SkeletonDashboard />
          </div>
        </main>
      ) : (
        <PageLayout
          title="Your recipe collection"
          subtitle="A little inspiration for whatever’s cooking next."
          headerActions={headerActions()}
        >
          {/* Search and Filters */}
          <SearchAndFilters 
            searchQuery={searchQuery}
            setSearchQuery={setSearchQuery}
            selectedTags={selectedTags}
            toggleTag={toggleTag}
            resultCount={() => filteredRecipes().length}
          />

          {/* Main Recipes Grid */}
          <RecipesGrid 
            loading={recipesStore.loading()}
            error={recipesStore.error()}
            retry={() => recipesStore.refetch()}
            hasFilters={!!searchQuery().trim() || selectedTags().length > 0}
            clearFilters={() => { setSearchQuery(""); setSelectedTags([]); }}
            filteredRecipes={filteredRecipes}
            formatTime={formatTime}
            showAddRecipe={showAddRecipe}
            setShowAddRecipe={setShowAddRecipe}
            compact={!!searchQuery().trim()}
          />

          <div class={searchQuery().trim() ? "hidden" : ""}>
            {/* Recent Grocery Lists */}
            <RecentGroceryLists />

            {/* Recent Cookbooks */}
            <RecentCookbooks />
          </div>
        </PageLayout>
      )}

      {/* Add Recipe Modal */}
      <Show when={showAddRecipe()}>
        <div class="fixed inset-0 bg-black/50 dark:bg-black/70 flex items-center justify-center z-50 p-4">
           <div class="bg-white dark:bg-stone-800 rounded-2xl shadow-xl max-w-xl w-full p-5 sm:p-6 max-h-[90dvh] overflow-y-auto">
              <h2 class="text-2xl font-bold text-gray-900 dark:text-stone-100 mb-1">Add Recipe</h2>
              <p class="text-sm text-gray-500 dark:text-stone-400 mb-4">Import it from the web, paste the recipe, or start from scratch.</p>

              <div class="grid grid-cols-2 rounded-xl bg-gray-100 dark:bg-stone-700 p-1 mb-4" role="tablist" aria-label="Import method">
                <button
                  type="button"
                  role="tab"
                  aria-selected={importMode() === "url"}
                  onClick={() => { setImportMode("url"); setError(""); }}
                  class={`rounded-lg px-3 py-2 text-sm font-medium ${importMode() === "url" ? "bg-white dark:bg-stone-800 shadow-sm text-emerald-700 dark:text-emerald-300" : "text-gray-600 dark:text-stone-300"}`}
                >
                  From a link
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={importMode() === "text"}
                  onClick={() => { setImportMode("text"); setError(""); }}
                  class={`rounded-lg px-3 py-2 text-sm font-medium ${importMode() === "text" ? "bg-white dark:bg-stone-800 shadow-sm text-emerald-700 dark:text-emerald-300" : "text-gray-600 dark:text-stone-300"}`}
                >
                  Paste text
                </button>
              </div>

            <div class="space-y-4">
              <Show when={importMode() === "url"} fallback={
                <div>
                  <label for="recipe-text" class="block text-sm font-medium text-gray-700 dark:text-stone-300 mb-2">
                    Recipe text
                  </label>
                  <textarea
                    id="recipe-text"
                    placeholder={"Grandma's Tomato Soup\n\nIngredients\n2 tbsp olive oil\n1 onion, diced\n...\n\nInstructions\n1. Heat the oil...\n2. Add the onion..."}
                    value={recipeText()}
                    onInput={(e) => setRecipeText(e.currentTarget.value)}
                    rows="10"
                    class="w-full px-4 py-3 border border-gray-300 dark:border-stone-600 rounded-xl focus:outline-none focus:ring-2 focus:ring-emerald-500 bg-white dark:bg-stone-700 text-gray-900 dark:text-stone-100 placeholder:text-gray-400 dark:placeholder:text-stone-500 resize-y"
                  />
                  <p class="text-xs text-gray-500 dark:text-stone-400 mt-1">
                    Headings like Ingredients and Instructions help, but aren’t required. You can review and edit the result afterward.
                  </p>
                </div>
              }>
                <div>
                 <label class="block text-sm font-medium text-gray-700 dark:text-stone-300 mb-2">
                   Recipe URL
                 </label>
                <input
                  type="url"
                  placeholder="https://example.com/recipe"
                  value={scrapeUrl()}
                  onInput={(e) => setScrapeUrl(e.currentTarget.value)}
                  class="w-full px-4 py-2 border border-gray-300 dark:border-stone-600 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-500 bg-white dark:bg-stone-700 text-gray-900 dark:text-stone-100 placeholder:text-gray-500 dark:placeholder:text-stone-400"
                />
                <p class="text-xs text-gray-500 dark:text-stone-400 mt-1">
                  Paste a URL from a recipe website to automatically extract the recipe
                </p>
              </div>
              </Show>

               <Show when={error()}>
                 <div class="text-red-600 dark:text-red-400 text-sm bg-red-50 dark:bg-red-900/20 p-3 rounded-lg">
                   {error()}
                 </div>
               </Show>

              <div class="flex flex-col sm:flex-row gap-3 pt-4">
                <button
                  onClick={handleScrapeRecipe}
                  disabled={(importMode() === "url" ? !scrapeUrl().trim() : !recipeText().trim()) || isLoading()}
                  class="flex-1 px-4 py-2 bg-emerald-600 text-white rounded-lg hover:bg-emerald-700 focus:outline-none focus:ring-2 focus:ring-emerald-500 disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  {isLoading() ? "Organizing recipe…" : importMode() === "text" ? "Import pasted recipe" : "Import recipe"}
                </button>
                
                <button
                  onClick={() => navigate("/recipe/new")}
                  class="flex-1 px-4 py-2 bg-gray-600 text-white rounded-lg hover:bg-gray-700 focus:outline-none focus:ring-2 focus:ring-gray-500"
                >
                  Create Manual
                </button>
                
                <button
                  onClick={() => {
                    setShowAddRecipe(false);
                    setScrapeUrl("");
                    setRecipeText("");
                    setError("");
                  }}
                  class="px-4 py-2 bg-white dark:bg-stone-700 border border-gray-300 dark:border-stone-600 text-gray-700 dark:text-stone-100 rounded-lg hover:bg-gray-50 dark:hover:bg-stone-600 focus:outline-none focus:ring-2 focus:ring-gray-500 dark:focus:ring-stone-400"
                >
                  Cancel
                </button>
              </div>
            </div>
          </div>
        </div>
      </Show>

      {/* Mobile Floating Action Button */}
      <button
        onClick={() => setShowAddRecipe(true)}
        class="lg:hidden fixed bottom-6 right-6 w-14 h-14 bg-emerald-600 text-white rounded-full shadow-lg hover:bg-emerald-700 focus:outline-none focus:ring-2 focus:ring-emerald-500 z-40 flex items-center justify-center transition-all duration-200 hover:scale-105"
        aria-label="Add Recipe"
      >
        <svg class="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 4v16m8-8H4" />
        </svg>
      </button>
    </>
  );
}
