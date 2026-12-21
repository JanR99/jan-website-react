import { useCallback, useEffect, useSyncExternalStore } from "react";
import { useAuth } from "../components/auth/AuthContext";
import FavoritesController from "../controller/FavoritesController";

const EMPTY: number[] = [];

interface FavoritesState {
    owner: string | null;
    items: number[];
    loading: boolean;
    error: boolean;
}

const INITIAL: FavoritesState = { owner: null, items: EMPTY, loading: false, error: false };

let state: FavoritesState = INITIAL;
const listeners = new Set<() => void>();

function emit(next: FavoritesState) {
    state = next;
    listeners.forEach((listener) => listener());
}

function subscribe(listener: () => void) {
    listeners.add(listener);
    return () => listeners.delete(listener);
}

function loadFor(email: string | null, force = false) {
    if (!force && state.owner === email && !state.error) return;
    if (!email) {
        if (state !== INITIAL) emit(INITIAL);
        return;
    }
    if (state.owner === email && state.loading) return;

    emit({ owner: email, items: state.owner === email ? state.items : EMPTY, loading: true, error: false });

    FavoritesController.getFavorites()
        .then((favorites) => {
            if (state.owner === email) emit({ owner: email, items: favorites, loading: false, error: false });
        })
        .catch(() => {
            if (state.owner === email) emit({ owner: email, items: state.items, loading: false, error: true });
        });
}

export function useFavorites() {
    const { user, isAuthenticated, openAuthDialog } = useAuth();
    const email = user?.email ?? null;

    useEffect(() => {
        loadFor(email);
    }, [email]);

    const current = useSyncExternalStore(subscribe, () => state);
    const matchesOwner = current.owner === email;
    const favorites = matchesOwner ? current.items : EMPTY;
    const loading = email !== null && (!matchesOwner || current.loading);
    const error = matchesOwner && current.error;

    const reload = useCallback(() => {
        loadFor(email, true);
    }, [email]);

    const isFavorite = useCallback((recipeId: number) => favorites.includes(recipeId), [favorites]);

    const toggleFavorite = useCallback((recipeId: number) => {
        if (!isAuthenticated || !email) {
            openAuthDialog("login");
            return;
        }

        const previous = state.owner === email ? state.items : EMPTY;
        const remove = previous.includes(recipeId);
        const optimistic = remove ? previous.filter((id) => id !== recipeId) : [...previous, recipeId];
        emit({ owner: email, items: optimistic, loading: false, error: false });

        const request = remove
            ? FavoritesController.removeFavorite(recipeId)
            : FavoritesController.addFavorite(recipeId);

        request
            .then((serverList) => {
                if (state.owner === email) emit({ owner: email, items: serverList, loading: false, error: false });
            })
            .catch(() => {
                if (state.owner === email) emit({ owner: email, items: previous, loading: false, error: false });
            });
    }, [isAuthenticated, email, openAuthDialog]);

    return { favorites, loading, error, reload, isFavorite, toggleFavorite };
}
