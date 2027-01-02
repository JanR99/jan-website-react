import { apiClient } from "./APIClient.ts";

export default class DealsController {

    /** Current Monster Energy supermarket offers for a 5-digit German postal code. */
    static async findMonsterDeals(zip: string): Promise<MonsterDealsResponse> {
        return apiClient.get<MonsterDealsResponse>("/api/deals/monster", { zip });
    }
}
