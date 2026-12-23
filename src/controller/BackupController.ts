import { apiClient } from "./APIClient.ts";

export default class BackupController {

    /**
     * The backup of the recipes and the travel diary as a ZIP file.
     */
    static async exportBackup(): Promise<Blob> {
        const response = await apiClient.fetchRaw("GET", "/api/backup/export");
        return response.blob();
    }

    /**
     * Replaces all recipes and travel folders by the ones of a backup file. The backend only does that
     * on a local machine.
     */
    static async restoreBackup(file: Blob): Promise<RestoreResult> {
        const response = await apiClient.fetchRaw("POST", "/api/backup/restore", {
            headers: { "Content-Type": "application/zip" },
            body: file,
        });
        return (await response.json()) as RestoreResult;
    }
}
