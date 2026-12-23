import { apiClient, type ApiReader } from "./APIClient.ts";

export default class RecipeController {

    /** @param api storedApi for the list as it was stored on an earlier visit; that fails when there is none */
    static async listRecipes(api: ApiReader = apiClient): Promise<Recipe[]> {
        return (await api.get<Recipe[]>("/api/recipes/list")) ?? [];
    }

    static createRecipe(req: RecipeRequest): Promise<Recipe> {
        return apiClient.post<Recipe>("/api/recipes/create", { body: req });
    }

    static updateRecipe(id: number, req: RecipeRequest): Promise<Recipe> {
        return apiClient.post<Recipe>("/api/recipes/update", { params: { id }, body: req });
    }

    static deleteRecipe(id: number): Promise<void> {
        return apiClient.post<void>("/api/recipes/delete", { params: { id } });
    }

    static async getCookedRecipes(): Promise<number[]> {
        return (await apiClient.get<number[]>("/api/recipes/cooked")) ?? [];
    }

    static setCooked(id: number, cooked: boolean): Promise<number> {
        return apiClient.post<number>("/api/recipes/setCooked", { params: { id, cooked } });
    }
}
