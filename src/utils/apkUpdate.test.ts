import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
    APK_CHECK_CACHE_KEY,
    APK_VERSION_STORAGE_KEY,
    checkForApkUpdate,
    compareVersions,
    detectInstalledApkVersion,
    dismissApkUpdate,
    extractApkRelease,
    isApkUpdateDismissed,
    normalizeVersion,
} from "./apkUpdate.ts";

describe("apkUpdate utils", () => {
    beforeEach(() => {
        sessionStorage.clear();
        window.history.replaceState(null, "", "/");
    });

    afterEach(() => {
        vi.restoreAllMocks();
        sessionStorage.clear();
        window.history.replaceState(null, "", "/");
    });

    it("normalizes and compares version numbers accurately", () => {
        expect(normalizeVersion("v1.4.2")).toBe("1.4.2");
        expect(normalizeVersion(" 2027.01.02 ")).toBe("2027.01.02");
        expect(normalizeVersion("not-a-version")).toBeNull();
        expect(normalizeVersion("")).toBeNull();

        expect(compareVersions("1.10.0", "1.2.0")).toBeGreaterThan(0);
        expect(compareVersions("1.2.0", "1.2.0-rc.1")).toBeGreaterThan(0);
        expect(compareVersions("1.2.0", "1.2")).toBe(0);
        expect(compareVersions("1.1.9", "1.2.0")).toBeLessThan(0);
        expect(compareVersions("2027.01.02", "2026.12.31")).toBeGreaterThan(0);
    });

    it("detects apkVersion from query string, persists it in sessionStorage, and cleans the URL", () => {
        expect(detectInstalledApkVersion()).toBeNull();

        window.history.replaceState(null, "", "/?apkVersion=v1.2.0&foo=bar#/cookbook");
        expect(detectInstalledApkVersion()).toBe("1.2.0");
        expect(sessionStorage.getItem(APK_VERSION_STORAGE_KEY)).toBe("1.2.0");
        expect(window.location.search).toBe("?foo=bar");
        expect(window.location.hash).toBe("#/cookbook");

        // Still detected after query param was removed
        expect(detectInstalledApkVersion()).toBe("1.2.0");
    });

    it("extracts only published GitHub releases that actually have an .apk asset", () => {
        const validRelease = {
            tag_name: "v1.4.0",
            html_url: "https://github.com/JanR99/jan-website-react/releases/tag/v1.4.0",
            draft: false,
            prerelease: false,
            assets: [
                {
                    name: "notes.txt",
                    browser_download_url: "https://github.com/JanR99/jan-website-react/releases/download/v1.4.0/notes.txt",
                },
                {
                    name: "jans-website-v1.4.0.apk",
                    browser_download_url:
                        "https://github.com/JanR99/jan-website-react/releases/download/v1.4.0/jans-website-v1.4.0.apk",
                },
            ],
        };

        expect(extractApkRelease(validRelease)).toEqual({
            version: "1.4.0",
            downloadUrl:
                "https://github.com/JanR99/jan-website-react/releases/download/v1.4.0/jans-website-v1.4.0.apk",
            releaseUrl: "https://github.com/JanR99/jan-website-react/releases/tag/v1.4.0",
        });

        expect(extractApkRelease({ ...validRelease, draft: true })).toBeNull();
        expect(extractApkRelease({ ...validRelease, prerelease: true })).toBeNull();
        expect(extractApkRelease({ ...validRelease, assets: [] })).toBeNull();
        expect(
            extractApkRelease({
                ...validRelease,
                assets: [{ name: "app.apk", browser_download_url: "https://evil.example/app.apk" }],
            }),
        ).toBeNull();
    });

    it("returns an update only when latest APK is newer, caches checks, and fails silently", async () => {
        const releasePayload = {
            tag_name: "v1.5.0",
            html_url: "https://github.com/JanR99/jan-website-react/releases/tag/v1.5.0",
            draft: false,
            prerelease: false,
            assets: [
                {
                    name: "jans-website-v1.5.0.apk",
                    browser_download_url:
                        "https://github.com/JanR99/jan-website-react/releases/download/v1.5.0/jans-website-v1.5.0.apk",
                },
            ],
        };

        const fetchMock = vi.fn<typeof fetch>().mockResolvedValue(
            new Response(JSON.stringify(releasePayload), { status: 200 }),
        );

        const now = 1_700_000_000_000;
        const found = await checkForApkUpdate("1.4.0", fetchMock, now);
        expect(found).toEqual({
            installedVersion: "1.4.0",
            latestVersion: "1.5.0",
            downloadUrl:
                "https://github.com/JanR99/jan-website-react/releases/download/v1.5.0/jans-website-v1.5.0.apk",
            releaseUrl: "https://github.com/JanR99/jan-website-react/releases/tag/v1.5.0",
        });
        expect(fetchMock).toHaveBeenCalledTimes(1);

        // Second call within TTL uses cache
        const cached = await checkForApkUpdate("1.4.0", fetchMock, now + 60_000);
        expect(cached).toEqual(found);
        expect(fetchMock).toHaveBeenCalledTimes(1);

        // Already up to date -> null
        sessionStorage.removeItem(APK_CHECK_CACHE_KEY);
        fetchMock.mockResolvedValueOnce(new Response(JSON.stringify(releasePayload), { status: 200 }));
        expect(await checkForApkUpdate("1.5.0", fetchMock, now)).toBeNull();

        // Network/rate-limit failure -> silent null
        sessionStorage.removeItem(APK_CHECK_CACHE_KEY);
        fetchMock.mockResolvedValueOnce(new Response("rate limited", { status: 403 }));
        expect(await checkForApkUpdate("1.4.0", fetchMock, now)).toBeNull();

        // Dismiss tracking
        expect(isApkUpdateDismissed("1.5.0")).toBe(false);
        dismissApkUpdate("1.5.0");
        expect(isApkUpdateDismissed("1.5.0")).toBe(true);
        expect(isApkUpdateDismissed("1.6.0")).toBe(false);
    });
});
