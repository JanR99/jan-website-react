import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { AuthProvider, useAuth } from "./AuthContext.tsx";
import AuthDialog from "./AuthDialog.tsx";
import { saveSession } from "./sessionStore.ts";
import { apiClient } from "../../controller/APIClient.ts";
import UserController from "../../controller/UserController.ts";

// Tell React 19 this test environment supports act()
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const STORAGE_KEY = "jan-website-session";
const HOUR = 60 * 60;
const DAY = 24 * HOUR;
const user: UserDTO = { id: 1, email: "anna@example.com", firstname: "Anna", lastname: "Berg" };

function makeToken(claims: { issuedAgo?: number; expiresIn?: number; remember?: boolean }): string {
    const nowSec = Math.floor(Date.now() / 1000);
    const payload = {
        sub: user.email,
        remember: claims.remember,
        iat: nowSec - (claims.issuedAgo ?? 0),
        exp: nowSec + (claims.expiresIn ?? 2 * HOUR),
    };
    const encoded = btoa(JSON.stringify(payload)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
    return `header.${encoded}.signature`;
}

let container: HTMLDivElement;
let root: Root;

function setVisibility(state: DocumentVisibilityState) {
    Object.defineProperty(document, "visibilityState", { configurable: true, value: state });
    document.dispatchEvent(new Event("visibilitychange"));
}

beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-10-07T12:00:00Z"));
    sessionStorage.clear();
    localStorage.clear();
    apiClient.setToken(null);
    vi.spyOn(UserController, "getPermissions").mockResolvedValue([]);
    container = document.createElement("div");
    document.body.appendChild(container);
    root = createRoot(container);
});

afterEach(() => {
    act(() => root.unmount());
    container.remove();
    vi.restoreAllMocks();
    vi.useRealTimers();
    apiClient.setToken(null);
    sessionStorage.clear();
    localStorage.clear();
});

describe("AuthProvider session hygiene", () => {
    it("logs out globally when any request reports 401 for the active token", async () => {
        const token = makeToken({ remember: true, expiresIn: 30 * DAY });
        saveSession({ token, user });
        let auth!: ReturnType<typeof useAuth>;

        function Probe() {
            auth = useAuth();
            return null;
        }

        await act(async () => {
            root.render(<AuthProvider><Probe /></AuthProvider>);
        });
        expect(auth.isAuthenticated).toBe(true);

        await act(async () => {
            apiClient.notifyUnauthorized(token);
        });

        expect(auth.isAuthenticated).toBe(false);
        expect(apiClient.getToken()).toBeNull();
        expect(localStorage.getItem(STORAGE_KEY)).toBeNull();
    });

    it("syncs logout and updated sessions from another tab via storage events", async () => {
        const token1 = makeToken({ remember: true, expiresIn: 30 * DAY });
        saveSession({ token: token1, user });
        let auth!: ReturnType<typeof useAuth>;

        function Probe() {
            auth = useAuth();
            return null;
        }

        await act(async () => {
            root.render(<AuthProvider><Probe /></AuthProvider>);
        });
        expect(auth.user?.firstname).toBe("Anna");

        // Another tab updates the remembered session (e.g. password change or profile edit)
        const token2 = makeToken({ remember: true, expiresIn: 29 * DAY });
        localStorage.setItem(STORAGE_KEY, JSON.stringify({ token: token2, user: { ...user, firstname: "Lina" } }));
        await act(async () => {
            window.dispatchEvent(new StorageEvent("storage", { key: STORAGE_KEY, storageArea: localStorage }));
        });
        expect(auth.user?.firstname).toBe("Lina");
        expect(apiClient.getToken()).toBe(token2);

        // Another tab logs out
        localStorage.removeItem(STORAGE_KEY);
        await act(async () => {
            window.dispatchEvent(new StorageEvent("storage", { key: STORAGE_KEY, storageArea: localStorage }));
        });
        expect(auth.isAuthenticated).toBe(false);
        expect(apiClient.getToken()).toBeNull();
    });

    it("checks expiry warning, logout, and renewal when a sleeping tab becomes visible again", async () => {
        const shortToken = makeToken({ remember: false, expiresIn: 2 * HOUR });
        saveSession({ token: shortToken, user });
        let auth!: ReturnType<typeof useAuth>;

        function Probe() {
            auth = useAuth();
            return null;
        }

        await act(async () => {
            root.render(<AuthProvider><Probe /></AuthProvider>);
        });
        expect(auth.sessionEndsAt).toBeNull();

        // Jump system clock into the 5-minute warning window without firing paused timers
        vi.setSystemTime(new Date("2026-10-07T13:57:00Z"));
        await act(async () => {
            setVisibility("visible");
        });
        expect(auth.sessionEndsAt).not.toBeNull();
        expect(auth.isAuthenticated).toBe(true);

        // Jump past expiry without firing timers: becoming visible logs out immediately
        vi.setSystemTime(new Date("2026-10-07T14:05:00Z"));
        await act(async () => {
            setVisibility("visible");
        });
        expect(auth.isAuthenticated).toBe(false);
    });

    it("renews a remembered token when a long-open tab becomes visible after a day", async () => {
        const oldToken = makeToken({ remember: true, expiresIn: 30 * DAY });
        saveSession({ token: oldToken, user });
        let freshToken = "";
        const renewSpy = vi.spyOn(UserController, "renewToken").mockImplementation(async () => {
            freshToken = makeToken({ remember: true, expiresIn: 30 * DAY });
            return { token: freshToken, user };
        });

        await act(async () => {
            root.render(<AuthProvider><div /></AuthProvider>);
        });
        expect(renewSpy).not.toHaveBeenCalled();

        // Advance wall clock by 2 days (simulating a suspended PWA tab)
        vi.setSystemTime(new Date("2026-10-09T12:00:00Z"));
        await act(async () => {
            setVisibility("visible");
        });

        expect(renewSpy).toHaveBeenCalledTimes(1);
        expect(apiClient.getToken()).toBe(freshToken);
    });
});

describe("AuthDialog credential cleanup", () => {
    it("clears entered email and password when the dialog is closed", async () => {
        let auth!: ReturnType<typeof useAuth>;

        function Harness() {
            auth = useAuth();
            return <AuthDialog />;
        }

        await act(async () => {
            root.render(<AuthProvider><Harness /></AuthProvider>);
        });

        await act(async () => {
            auth.openAuthDialog("login");
        });

        const emailInput = document.body.querySelector<HTMLInputElement>('input[type="email"]');
        const passwordInput = document.body.querySelector<HTMLInputElement>('input[type="password"]');
        expect(emailInput).not.toBeNull();
        expect(passwordInput).not.toBeNull();

        const setValue = (input: HTMLInputElement, value: string) => {
            const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")?.set;
            setter?.call(input, value);
            input.dispatchEvent(new Event("input", { bubbles: true }));
        };

        await act(async () => {
            setValue(emailInput!, "anna@example.com");
            setValue(passwordInput!, "super-secret-pw");
        });
        expect(emailInput!.value).toBe("anna@example.com");
        expect(passwordInput!.value).toBe("super-secret-pw");

        await act(async () => {
            auth.closeAuthDialog();
        });
        await act(async () => {
            auth.openAuthDialog("login");
        });

        expect(document.body.querySelector<HTMLInputElement>('input[type="email"]')?.value).toBe("");
        expect(document.body.querySelector<HTMLInputElement>('input[type="password"]')?.value).toBe("");
    });
});
