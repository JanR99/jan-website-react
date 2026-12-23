import { apiClient } from "./APIClient.ts";

export default class StatsController {

    /** Counts a page that was opened; with newVisit also the visit it starts. No login needed. */
    static recordVisit(req: VisitRequest): Promise<void> {
        return apiClient.post<void>("/api/stats/visit", { body: req });
    }

    /** Needs VIEW_STATS: the visits of the last 30 days and the most opened pages. */
    static getStats(): Promise<StatsResponse> {
        return apiClient.get<StatsResponse>("/api/stats");
    }
}
