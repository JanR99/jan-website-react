import { apiClient } from "./APIClient.ts";

export default class FavoritesController {

    static async getFavorites(): Promise<number[]> {
        return (await apiClient.get<number[]>("/api/favorites/list")) ?? [];
    }

    static async addFavorite(recipeId: number): Promise<number[]> {
        return (await apiClient.post<number[]>("/api/favorites/add", { body: { recipeId } })) ?? [];
    }

    static async removeFavorite(recipeId: number): Promise<number[]> {
        return (await apiClient.post<number[]>("/api/favorites/remove", { body: { recipeId } })) ?? [];
    }
}
