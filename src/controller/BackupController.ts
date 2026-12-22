import { apiClient, operationUrl } from "./APIClient.ts";

/** The same shape as the errors of the API client, so handleApiError finds the message. */
async function apiError(response: Response, what: string): Promise<Error> {
    const text = await response.text();
    return Object.assign(new Error(`${what} failed with status ${response.status}`), {
        status: response.status,
        response: { status: response.status, text },
    });
}

function authorization(token: string | null): Record<string, string> {
    return token ? { Authorization: `Bearer ${token}` } : {};
}

export default class BackupController {

    /**
     * The backup of the recipes and the travel diary as a ZIP file.
     * Loaded with fetch and not through the API client, because the answer is a file and not JSON.
     */
    static async exportBackup(): Promise<Blob> {
        const apis = await apiClient;
        const token = apiClient.getToken();
        const response = await fetch(operationUrl(apis.backup.exportBackup), { headers: authorization(token) });
        if (!response.ok) {
            if (response.status === 401) apiClient.notifyUnauthorized(token);
            throw await apiError(response, "Backup export");
        }
        return response.blob();
    }

    /**
     * Replaces all recipes and travel folders by the ones of a backup file. The backend only does that
     * on a local machine. Sent with fetch and not through the API client, because the request is a file.
     */
    static async restoreBackup(file: Blob): Promise<RestoreResult> {
        const apis = await apiClient;
        const token = apiClient.getToken();
        const response = await fetch(operationUrl(apis.backup.restoreBackup), {
            method: "POST",
            headers: { ...authorization(token), "Content-Type": "application/zip" },
            body: file,
        });
        if (!response.ok) {
            if (response.status === 401) apiClient.notifyUnauthorized(token);
            throw await apiError(response, "Backup restore");
        }
        return response.json();
    }
}
