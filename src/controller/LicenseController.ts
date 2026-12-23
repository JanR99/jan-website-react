import { apiClient } from "./APIClient.ts";

export default class LicenseController {

    /** The open source libraries of the backend with their licenses; empty when the backend wasn't built with Maven. */
    static async listBackendLicenses(): Promise<LicenseResponse[]> {
        return (await apiClient.get<LicenseResponse[]>("/api/licenses/backend")) ?? [];
    }
}
