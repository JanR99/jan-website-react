import { apiClient } from "./APIClient.ts";

export default class FeedbackController {

    /** Needs a login. */
    static submit(req: FeedbackRequest): Promise<FeedbackDTO> {
        return apiClient.post<FeedbackDTO>("/api/feedback/submit", { body: req });
    }

    /** The open ones first, the newest first within both groups. */
    static async list(): Promise<FeedbackDTO[]> {
        return (await apiClient.get<FeedbackDTO[]>("/api/feedback/list")) ?? [];
    }

    /** How many are not marked as done yet. */
    static async openCount(): Promise<number> {
        return (await apiClient.get<number>("/api/feedback/openCount")) ?? 0;
    }

    static setDone(id: number, done: boolean): Promise<FeedbackDTO> {
        return apiClient.post<FeedbackDTO>("/api/feedback/setDone", { params: { id, done } });
    }

    static delete(id: number): Promise<void> {
        return apiClient.post<void>("/api/feedback/delete", { params: { id } });
    }
}
