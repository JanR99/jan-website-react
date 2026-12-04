import { useEffect, useState } from "react";
import { useAuth } from "../components/auth/AuthContext";
import RecipeController from "../controller/RecipeController";
import { storedApi } from "../controller/APIClient";
import { createListStore } from "./createListStore";

const store = createListStore<Recipe>({
    readStored: () => RecipeController.listRecipes(storedApi),
    loadFresh: () => RecipeController.listRecipes(),
    name: "recipes",
    errorMessage: "Die Rezepte konnten nicht geladen werden.",
});

/** Loads the recipes again, e.g. after an admin changed one. */
export function reloadRecipes(): Promise<void> {
    return store.reload();
}

function setCookedCount(recipeId: number, count: number): void {
    store.update((recipes) => recipes.map((recipe) => (recipe.id === recipeId ? { ...recipe, cookedCount: count } : recipe)));
}

export function useRecipes() {
    const { items, loading, error } = store.useList();
    return { recipes: items, loading, error };
}

export function useCooked(recipe: Pick<Recipe, "id" | "cookedCount">) {
    const { user, isAuthenticated, openAuthDialog } = useAuth();
    const email = user?.email ?? null;
    const [cookedBy, setCookedBy] = useState<string | null>(null);

    useEffect(() => {
        if (!email) return;
        let active = true;
        RecipeController.getCookedRecipes().then(
            (ids) => active && setCookedBy(ids.includes(recipe.id) ? email : null),
            () => {},
        );
        return () => {
            active = false;
        };
    }, [email, recipe.id]);

    // the mark of a previous login doesn't carry over to the next one
    const cooked = email !== null && cookedBy === email;

    const toggle = () => {
        if (!isAuthenticated || !email) {
            openAuthDialog("login");
            return;
        }
        const before = recipe.cookedCount;
        setCookedBy(cooked ? null : email);
        setCookedCount(recipe.id, before + (cooked ? -1 : 1));
        RecipeController.setCooked(recipe.id, !cooked).then(
            (count) => setCookedCount(recipe.id, count),
            () => {
                setCookedBy(cooked ? email : null);
                setCookedCount(recipe.id, before);
            },
        );
    };

    return { cooked, toggle };
}
