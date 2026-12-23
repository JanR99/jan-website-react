import { afterEach, describe, expect, it, vi } from "vitest";
import { apiClient, apiUrl, buildPath, buildUrl, storedApi } from "./APIClient";
import RecipeController from "./RecipeController";
import { handleApiError, isBadRequest, isUnauthenticated } from "./util/ErrorHandler";

/** Stands in for the browser's cache storage, holding what the service worker has stored. */
function storeInCache(stored: Record<string, unknown>) {
    const byUrl = new Map(Object.entries(stored).map(([path, body]) => [apiUrl(path), body]));
    vi.stubGlobal("caches", {
        match: async (url: string) => (byUrl.has(url) ? new Response(JSON.stringify(byUrl.get(url))) : undefined),
    });
}

describe("storedApi", () => {
    afterEach(() => vi.unstubAllGlobals());

    it("answers a controller with what is stored in Cache Storage", async () => {
        storeInCache({ "/api/recipes/list": [{ id: 1, title: "Ramen" }] });

        expect(await RecipeController.listRecipes(storedApi)).toEqual([{ id: 1, title: "Ramen" }]);
    });

    it("fails instead of answering with an empty list when the answer is not stored", async () => {
        storeInCache({});

        await expect(RecipeController.listRecipes(storedApi)).rejects.toThrow("Nothing stored");
    });

    it("fails in a browser without cache storage", async () => {
        await expect(RecipeController.listRecipes(storedApi)).rejects.toThrow();
    });
});

describe("buildPath", () => {
    it("puts a parameter with a placeholder into the path", () => {
        expect(buildPath("/api/travel/photos/{id}", { id: 12 })).toBe("/api/travel/photos/12");
    });

    it("puts the other parameters into the query", () => {
        expect(buildPath("/api/travel/photos/{id}", { id: 12, preview: true })).toBe("/api/travel/photos/12?preview=true");
    });

    it("leaves out parameters that are undefined or null", () => {
        expect(buildPath("/api/travel/photos/{id}", { id: 12, preview: undefined, extra: null })).toBe("/api/travel/photos/12");
    });

    it("encodes special characters", () => {
        expect(buildPath("/api/images/{id}", { id: "Char Koay Teow.jpg" })).toBe("/api/images/Char%20Koay%20Teow.jpg");
        expect(buildPath("/api/x", { q: "a&b" })).toBe("/api/x?q=a%26b");
    });

    it("gives the path itself without parameters", () => {
        expect(buildPath("/api/backup/export")).toBe("/api/backup/export");
    });
});

describe("buildUrl", () => {
    it("is the absolute URL of the path", () => {
        expect(buildUrl("/api/travel/photos/{id}", { id: 12 })).toBe(apiUrl("/api/travel/photos/12"));
    });
});

describe("apiClient requests", () => {
    afterEach(() => {
        apiClient.setToken(null);
        vi.unstubAllGlobals();
    });

    it("sends Authorization header when logged in and parses JSON responses", async () => {
        const fetchMock = vi.fn().mockResolvedValue(new Response(JSON.stringify({ id: 1 }), { status: 200 }));
        vi.stubGlobal("fetch", fetchMock);
        apiClient.setToken("jwt-token");

        const result = await apiClient.post<{ id: number }>("/api/recipes/update", {
            params: { id: 7 },
            body: { title: "Ramen" },
        });

        expect(result).toEqual({ id: 1 });
        expect(fetchMock).toHaveBeenCalledWith(apiUrl("/api/recipes/update?id=7"), {
            method: "POST",
            headers: { "Content-Type": "application/json", Authorization: "Bearer jwt-token" },
            body: JSON.stringify({ title: "Ramen" }),
        });
    });

    it("handles 204 No Content and empty bodies without JSON parse errors", async () => {
        vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response(null, { status: 204 })));

        await expect(apiClient.post<void>("/api/stats/visit", { body: { page: "/", newVisit: true } })).resolves.toBeUndefined();
    });

    it("throws errors compatible with ErrorHandler and triggers unauthorized listeners on 401", async () => {
        const listener = vi.fn();
        const unsubscribe = apiClient.onUnauthorized(listener);
        apiClient.setToken("expired-token");
        vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response("Token expired", { status: 401 })));

        const error = await apiClient.get("/api/users/permissions").catch((e) => e);

        expect(isUnauthenticated(error)).toBe(true);
        expect(handleApiError(error)).toBe("Token expired");
        expect(listener).toHaveBeenCalledTimes(1);
        unsubscribe();
    });

    it("preserves 400 validation messages for ErrorHandler", async () => {
        vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response("Invalid password", { status: 400 })));

        const error = await apiClient.post("/api/users/login", { body: {} }).catch((e) => e);

        expect(isBadRequest(error)).toBe(true);
        expect(handleApiError(error)).toBe("Invalid password");
    });

    it("notifies listeners only for the currently active token", () => {
        const listener = vi.fn();
        const unsubscribe = apiClient.onUnauthorized(listener);

        apiClient.setToken("token-1");
        apiClient.notifyUnauthorized("token-1");
        expect(listener).toHaveBeenCalledTimes(1);

        // Stale 401 from an older token must not log out the newer session
        apiClient.setToken("token-2");
        apiClient.notifyUnauthorized("token-1");
        apiClient.notifyUnauthorized(null);
        expect(listener).toHaveBeenCalledTimes(1);

        unsubscribe();
        apiClient.notifyUnauthorized("token-2");
        expect(listener).toHaveBeenCalledTimes(1);
    });
});
