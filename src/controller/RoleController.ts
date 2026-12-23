import { apiClient } from "./APIClient.ts";

export default class RoleController {

    static async listRoles(): Promise<RoleDTO[]> {
        return (await apiClient.get<RoleDTO[]>("/api/roles/list")) ?? [];
    }

    static createRole(req: RoleRequest): Promise<RoleDTO> {
        return apiClient.post<RoleDTO>("/api/roles/create", { body: req });
    }

    static updateRole(id: number, req: RoleRequest): Promise<RoleDTO> {
        return apiClient.post<RoleDTO>("/api/roles/update", { params: { id }, body: req });
    }

    static deleteRole(id: number): Promise<void> {
        return apiClient.post<void>("/api/roles/delete", { params: { id } });
    }
}
