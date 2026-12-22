import { useCallback, useEffect, useMemo, useState } from "react";
import type { SubmitEvent } from "react";
import { useAuth } from "../auth/AuthContext";
import PermissionGate from "./PermissionGate";
import RoleController from "../../controller/RoleController";
import UserController from "../../controller/UserController";
import { handleApiError } from "../../controller/util/ErrorHandler";
import { ALL_PERMISSIONS, PERMISSIONS } from "../../config/labels";
import Avatar from "../ui/Avatar";
import ConfirmDeleteDialog from "../ui/ConfirmDeleteDialog";
import FormError from "../ui/FormError";
import Dialog from "../ui/Dialog";
import LoadError from "../ui/LoadError";
import { Pencil, Plus, Search, Trash2, UserCog } from "lucide-react";
import Spinner from "../ui/Spinner";

type RoleEdit = { role: RoleDTO | null } | null;

export default function UsersRolesSection() {
    return <PermissionGate permission="MANAGE_USERS"><UsersRoles /></PermissionGate>;
}

function UsersRoles() {
    const { user } = useAuth();

    const [roles, setRoles] = useState<RoleDTO[] | null>(null);
    const [users, setUsers] = useState<UserAdminDTO[] | null>(null);
    const [error, setError] = useState<string | null>(null);
    const [notice, setNotice] = useState<string | null>(null);

    const [roleEdit, setRoleEdit] = useState<RoleEdit>(null);
    const [roleToDelete, setRoleToDelete] = useState<RoleDTO | null>(null);
    const [userToEdit, setUserToEdit] = useState<UserAdminDTO | null>(null);
    const [userToDelete, setUserToDelete] = useState<UserAdminDTO | null>(null);
    const [search, setSearch] = useState("");

    const load = useCallback(() => {
        Promise.all([RoleController.listRoles(), UserController.listUsers()])
            .then(([loadedRoles, loadedUsers]) => {
                setRoles(loadedRoles);
                setUsers(loadedUsers);
                setError(null);
            })
            .catch((err) => {
                setError(handleApiError(err));
            });
    }, []);

    useEffect(() => {
        load();
    }, [load]);

    const roleById = useMemo(() => new Map((roles ?? []).map((role) => [role.id, role])), [roles]);

    const filteredUsers = useMemo(() => {
        const term = search.trim().toLowerCase();
        if (!users || !term) return users ?? [];
        return users.filter((u) =>
            [u.email, u.firstname, u.lastname].some((value) => value?.toLowerCase().includes(term))
        );
    }, [users, search]);

    function retry() {
        setError(null);
        load();
    }

    function done(message: string) {
        setError(null);
        setNotice(message);
        load();
    }

    if (error && (roles === null || users === null)) {
        return <LoadError message={`Rollen und Nutzer konnten nicht geladen werden. ${error}`} onRetry={retry} />;
    }
    if (roles === null || users === null) {
        return <Spinner />;
    }

    const callerIsAdmin = users
        .find((u) => u.email === user?.email)
        ?.roleIds.some((id) => roleById.get(id)?.system) ?? false;

    return (
        <div className="account-stack">
            {notice && <p className="form-message form-message--success" role="status">{notice}</p>}
            <FormError message={error} />

            {/* Rollen */}
            <div className="card card-pad">
                <div className="account-card-head">
                    <h2 className="account-card-title">Rollen</h2>
                    {!roleEdit && (
                        <button type="button" className="btn btn-secondary btn-sm" onClick={() => setRoleEdit({ role: null })}>
                            <Plus size={16} />
                            Neue Rolle
                        </button>
                    )}
                </div>

                {roleEdit && (
                    <RoleForm
                        key={roleEdit.role?.id ?? "new"}
                        role={roleEdit.role}
                        onCancel={() => setRoleEdit(null)}
                        onSaved={(saved) => {
                            setRoleEdit(null);
                            done(`Rolle „${saved.name}“ wurde gespeichert.`);
                        }}
                    />
                )}

                <ul className="role-list">
                    {roles.map((role) => (
                        <li key={role.id} className="recipe-admin-row">
                            <div className="recipe-admin-row-text">
                                <strong>
                                    {role.name}
                                    {role.system && <span className="badge admin-self-badge">System</span>}
                                </strong>
                                <span className="muted">
                                    {role.permissions.length > 0
                                        ? role.permissions.map((p) => PERMISSIONS[p]).join(" · ")
                                        : "Keine Rechte"}
                                </span>
                            </div>
                            <div className="recipe-admin-row-actions">
                                <button
                                    type="button"
                                    className="icon-btn"
                                    onClick={() => setRoleEdit({ role })}
                                    disabled={role.system}
                                    aria-label={`Rolle ${role.name} bearbeiten`}
                                    title={role.system ? "Die Systemrolle kann nicht geändert werden" : "Bearbeiten"}
                                >
                                    <Pencil size={18} />
                                </button>
                                <button
                                    type="button"
                                    className="icon-btn recipe-admin-delete"
                                    onClick={() => setRoleToDelete(role)}
                                    disabled={role.system}
                                    aria-label={`Rolle ${role.name} löschen`}
                                    title={role.system ? "Die Systemrolle kann nicht gelöscht werden" : "Löschen"}
                                >
                                    <Trash2 size={18} />
                                </button>
                            </div>
                        </li>
                    ))}
                </ul>
            </div>

            {/* Nutzer */}
            <div className="card card-pad">
                <div className="account-card-head">
                    <h2 className="account-card-title">Nutzer</h2>
                </div>
                <label className="input-with-icon users-search">
                    <Search size={18} />
                    <input
                        className="input"
                        type="search"
                        placeholder="Nach Name oder E-Mail suchen …"
                        value={search}
                        onChange={(e) => setSearch(e.target.value)}
                        aria-label="Nutzer suchen"
                    />
                </label>

                {filteredUsers.length === 0 ? (
                    <p className="muted recipe-admin-empty">Keine Nutzer gefunden.</p>
                ) : (
                    <ul className="role-list">
                        {filteredUsers.map((u) => {
                            const isSelf = u.email === user?.email;
                            const isAdmin = u.roleIds.some((id) => roleById.get(id)?.system);
                            return (
                                <li key={u.id} className="recipe-admin-row">
                                    <Avatar user={u} size={40} />
                                    <div className="recipe-admin-row-text">
                                        <strong>
                                            {[u.firstname, u.lastname].filter(Boolean).join(" ") || u.email}
                                            {isSelf && <span className="badge admin-self-badge">Du</span>}
                                        </strong>
                                        <span className="muted">{u.email}</span>
                                        {u.roleIds.length > 0 && (
                                            <span className="user-role-badges">
                                                {u.roleIds.map((id) => (
                                                    <span key={id} className="badge">{roleById.get(id)?.name ?? `Rolle ${id}`}</span>
                                                ))}
                                            </span>
                                        )}
                                    </div>
                                    <div className="recipe-admin-row-actions">
                                        <button
                                            type="button"
                                            className="icon-btn"
                                            onClick={() => setUserToEdit(u)}
                                            disabled={isAdmin && !callerIsAdmin}
                                            aria-label={`Rollen von ${u.email} bearbeiten`}
                                            title={isAdmin && !callerIsAdmin
                                                ? "Admin-Konten können nur von Admins geändert werden"
                                                : "Rollen bearbeiten"}
                                        >
                                            <UserCog size={18} />
                                        </button>
                                        <button
                                            type="button"
                                            className="icon-btn recipe-admin-delete"
                                            onClick={() => setUserToDelete(u)}
                                            disabled={isSelf || isAdmin}
                                            aria-label={`Nutzer ${u.email} löschen`}
                                            title={isSelf
                                                ? "Dein eigenes Konto kannst du im Profil löschen"
                                                : isAdmin ? "Admin-Konten können nicht gelöscht werden" : "Löschen"}
                                        >
                                            <Trash2 size={18} />
                                        </button>
                                    </div>
                                </li>
                            );
                        })}
                    </ul>
                )}
            </div>

            <DeleteRoleDialog
                role={roleToDelete}
                onClose={() => setRoleToDelete(null)}
                onDeleted={(role) => {
                    setRoleToDelete(null);
                    setRoleEdit((current) => (current?.role?.id === role.id ? null : current));
                    done(`Rolle „${role.name}“ wurde gelöscht.`);
                }}
            />

            <DeleteUserDialog
                user={userToDelete}
                onClose={() => setUserToDelete(null)}
                onDeleted={(deleted) => {
                    setUserToDelete(null);
                    done(`Das Konto von ${deleted.email} wurde gelöscht.`);
                }}
            />

            {/* the key starts the dialog from scratch for every user: their roles, no old error */}
            <UserRolesDialog
                key={userToEdit?.id ?? "closed"}
                user={userToEdit}
                roles={roles}
                isSelf={userToEdit !== null && userToEdit.email === user?.email}
                callerIsAdmin={callerIsAdmin}
                onClose={() => setUserToEdit(null)}
                onSaved={(saved) => {
                    setUserToEdit(null);
                    done(`Die Rollen von ${saved.email} wurden gespeichert.`);
                }}
            />
        </div>
    );
}

function RoleForm({ role, onCancel, onSaved }: {
    role: RoleDTO | null;
    onCancel: () => void;
    onSaved: (role: RoleDTO) => void;
}) {
    const [name, setName] = useState(role?.name ?? "");
    const [selected, setSelected] = useState<Permission[]>(role?.permissions ?? []);
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState<string | null>(null);

    function toggle(permission: Permission) {
        setSelected((prev) => (prev.includes(permission) ? prev.filter((p) => p !== permission) : [...prev, permission]));
    }

    async function handleSubmit(event: SubmitEvent) {
        event.preventDefault();
        if (!name.trim()) {
            setError("Der Name darf nicht leer sein.");
            return;
        }
        setBusy(true);
        setError(null);
        const request = { name: name.trim(), permissions: ALL_PERMISSIONS.filter((p) => selected.includes(p)) };
        try {
            const saved = role
                ? await RoleController.updateRole(role.id, request)
                : await RoleController.createRole(request);
            onSaved(saved);
        } catch (err) {
            setError(handleApiError(err));
            setBusy(false);
        }
    }

    return (
        <form className="profile-form role-form" onSubmit={handleSubmit}>
            <label className="field">
                Name
                <input className="input" value={name} onChange={(e) => setName(e.target.value)} maxLength={50} autoFocus required />
            </label>
            <fieldset className="field role-permissions">
                <legend>Rechte</legend>
                {ALL_PERMISSIONS.map((permission) => (
                    <label key={permission} className="checkbox-row">
                        <input type="checkbox" checked={selected.includes(permission)} onChange={() => toggle(permission)} />
                        {PERMISSIONS[permission]}
                    </label>
                ))}
            </fieldset>
            <FormError message={error} />
            <div className="profile-form-actions">
                <button type="button" className="btn btn-ghost" onClick={onCancel} disabled={busy}>Abbrechen</button>
                <button type="submit" className="btn" disabled={busy}>
                    {busy ? "Speichern …" : role ? "Änderungen speichern" : "Rolle anlegen"}
                </button>
            </div>
        </form>
    );
}

function DeleteRoleDialog({ role, onClose, onDeleted }: {
    role: RoleDTO | null;
    onClose: () => void;
    onDeleted: (role: RoleDTO) => void;
}) {
    async function confirm() {
        if (!role) return;
        await RoleController.deleteRole(role.id);
        onDeleted(role);
    }

    return (
        <ConfirmDeleteDialog open={role !== null} title="Rolle löschen?" onClose={onClose} onConfirm={confirm}>
            <p className="muted">„{role?.name}“ wird gelöscht und allen Nutzern entzogen, die sie haben.</p>
        </ConfirmDeleteDialog>
    );
}

function DeleteUserDialog({ user, onClose, onDeleted }: {
    user: UserAdminDTO | null;
    onClose: () => void;
    onDeleted: (user: UserAdminDTO) => void;
}) {
    async function confirm() {
        if (!user) return;
        await UserController.deleteUser(user.id);
        onDeleted(user);
    }

    return (
        <ConfirmDeleteDialog open={user !== null} title="Nutzer löschen?" onClose={onClose} onConfirm={confirm}>
            <p className="muted">
                Das Konto von {user?.email} wird mit Favoriten und Spielstatistik gelöscht. Geschicktes Feedback bleibt erhalten.
            </p>
        </ConfirmDeleteDialog>
    );
}

function UserRolesDialog({ user, roles, isSelf, callerIsAdmin, onClose, onSaved }: {
    user: UserAdminDTO | null;
    roles: RoleDTO[];
    isSelf: boolean;
    callerIsAdmin: boolean;
    onClose: () => void;
    onSaved: (user: UserAdminDTO) => void;
}) {
    const [selected, setSelected] = useState<number[]>(user?.roleIds ?? []);
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState<string | null>(null);

    const selectedRoles = roles.filter((role) => selected.includes(role.id));
    const keepsManageUsers = selectedRoles.some((role) => role.permissions.includes("MANAGE_USERS"));
    const wasAdmin = user !== null && roles.some((role) => role.system && user.roleIds.includes(role.id));
    const keepsAdmin = selectedRoles.some((role) => role.system);
    const selfLockout = isSelf && !keepsManageUsers;
    const selfDemotion = isSelf && wasAdmin && !keepsAdmin && !selfLockout;

    function close() {
        if (!busy) onClose();
    }

    function toggle(id: number) {
        setSelected((prev) => (prev.includes(id) ? prev.filter((r) => r !== id) : [...prev, id]));
    }

    async function handleSubmit(event: SubmitEvent) {
        event.preventDefault();
        if (!user || selfLockout) return;
        setBusy(true);
        setError(null);
        try {
            onSaved(await UserController.setRoles({ email: user.email, roleIds: selected }));
        } catch (err) {
            setError(handleApiError(err));
        } finally {
            setBusy(false);
        }
    }

    return (
        <Dialog open={user !== null} onClose={close} labelledBy="user-roles-title" className="confirm-dialog">
            <h2 id="user-roles-title">Rollen bearbeiten</h2>
            <p className="muted">{user?.email}</p>
            <form className="profile-form" onSubmit={handleSubmit}>
                <fieldset className="field role-permissions">
                    <legend>Rollen</legend>
                    {roles.length === 0 && <span className="muted">Es gibt noch keine Rollen.</span>}
                    {roles.map((role) => {
                        const locked = role.system && !callerIsAdmin;
                        return (
                            <label
                                key={role.id}
                                className="checkbox-row"
                                title={locked ? "Nur Admins können die Systemrolle vergeben" : undefined}
                            >
                                <input
                                    type="checkbox"
                                    checked={selected.includes(role.id)}
                                    disabled={locked}
                                    onChange={() => toggle(role.id)}
                                />
                                <span>
                                    {role.name}
                                    <span className="muted checkbox-hint">
                                        {role.permissions.map((p) => PERMISSIONS[p]).join(" · ") || "Keine Rechte"}
                                    </span>
                                </span>
                            </label>
                        );
                    })}
                </fieldset>
                {selfLockout && (
                    <FormError message="Du kannst dir dein eigenes Recht zur Nutzerverwaltung nicht entziehen." />
                )}
                {selfDemotion && (
                    <FormError message="Achtung: Du entfernst deine eigene System-Admin-Rolle." />
                )}
                <FormError message={error} />
                <div className="profile-form-actions">
                    <button type="button" className="btn btn-ghost" onClick={close} disabled={busy}>Abbrechen</button>
                    <button type="submit" className="btn" disabled={busy || selfLockout}>{busy ? "Speichern …" : "Speichern"}</button>
                </div>
            </form>
        </Dialog>
    );
}
