import { useSyncExternalStore } from "react";
import { apiClient, quickApi, type Apis } from "../controller/APIClient";

let apis: Apis | null = null;
let loading = false;
const listeners = new Set<() => void>();

function setApis(loaded: Apis) {
    if (apis === loaded) return;
    apis = loaded;
    listeners.forEach((listener) => listener());
}

// if any controller loads the API description later (e.g. after "Erneut versuchen"), share it right away
apiClient.onLoaded(setApis);

function load() {
    if (apis || loading) return;
    loading = true;
    Promise.resolve(quickApi)
        .then(setApis)
        // without an API description the next retry, mount or online event tries again
        .catch(() => undefined)
        .finally(() => {
            loading = false;
        });
}

if (typeof window !== "undefined") {
    window.addEventListener("online", () => {
        if (!apis && listeners.size > 0) load();
    });
}

/** Tries to load the API description again when an earlier attempt failed. */
export function reloadApi(): void {
    load();
}

function subscribe(listener: () => void) {
    listeners.add(listener);
    load();
    return () => {
        listeners.delete(listener);
    };
}

/**
 * The operations of the API, for URLs that are needed while rendering (pictures, links); null until they are known.
 * Loaded once for the whole page, from the stored API description if there is one, see quickApi.
 */
export function useApi(): Apis | null {
    return useSyncExternalStore(subscribe, () => apis);
}
