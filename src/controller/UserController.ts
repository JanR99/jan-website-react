import { apiClient } from "./APIClient.ts";

export default class UserController {

    static register(req: RegisterRequest): Promise<UserDTO> {
        return apiClient.post<UserDTO>("/api/users/register", { body: req });
    }

    static login(req: LoginRequest): Promise<LoginResponse> {
        return apiClient.post<LoginResponse>("/api/users/login", { body: req });
    }

    /** A new token for the login, so its time starts again: 2 hours, or 30 days with "Angemeldet bleiben". */
    static renewToken(): Promise<LoginResponse> {
        return apiClient.post<LoginResponse>("/api/users/renewToken");
    }

    static requestPasswordReset(req: PasswordResetRequest): Promise<void> {
        return apiClient.post<void>("/api/users/requestPasswordReset", { body: req });
    }

    static resetPassword(req: ResetPasswordRequest): Promise<void> {
        return apiClient.post<void>("/api/users/resetPassword", { body: req });
    }

    static confirmEmail(req: ConfirmEmailRequest): Promise<void> {
        return apiClient.post<void>("/api/users/confirmEmail", { body: req });
    }

    static resendConfirmation(req: LoginRequest): Promise<void> {
        return apiClient.post<void>("/api/users/resendConfirmation", { body: req });
    }

    static updateProfile(req: UpdateProfileRequest): Promise<UserDTO> {
        return apiClient.post<UserDTO>("/api/users/updateProfile", { body: req });
    }

    /** Logs the account out everywhere; the token in the answer keeps this device logged in. */
    static changePassword(req: ChangePasswordRequest): Promise<LoginResponse> {
        return apiClient.post<LoginResponse>("/api/users/changePassword", { body: req });
    }

    static deleteAccount(req: DeleteAccountRequest): Promise<void> {
        return apiClient.post<void>("/api/users/deleteAccount", { body: req });
    }

    static async getPermissions(): Promise<Permission[]> {
        return (await apiClient.get<Permission[]>("/api/users/permissions")) ?? [];
    }

    static async listUsers(): Promise<UserAdminDTO[]> {
        return (await apiClient.get<UserAdminDTO[]>("/api/users/list")) ?? [];
    }

    static setRoles(req: SetRolesRequest): Promise<UserAdminDTO> {
        return apiClient.post<UserAdminDTO>("/api/users/setRoles", { body: req });
    }

    /** Deletes another user's account; not for admins and not for the own account. */
    static deleteUser(id: number): Promise<void> {
        return apiClient.post<void>("/api/users/delete", { params: { id } });
    }
}
