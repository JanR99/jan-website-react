export const GITHUB_LATEST_RELEASE_URL =
    "https://api.github.com/repos/JanR99/jan-website-react/releases/latest";
export const GITHUB_RELEASES_PAGE_URL =
    "https://github.com/JanR99/jan-website-react/releases";
export const APK_VERSION_STORAGE_KEY = "jan-website-apk-version";
export const APK_CHECK_CACHE_KEY = "jan-website-apk-update-cache";
export const APK_DISMISSED_KEY = "jan-website-apk-update-dismissed";

const VERSION_PATTERN = /^\d+(?:\.\d+)*(?:-[0-9A-Za-z.-]+)?$/;
const CHECK_TTL_MS = 30 * 60 * 1000;

export interface ApkReleaseInfo {
    version: string;
    downloadUrl: string;
    releaseUrl: string;
}

export interface ApkUpdateInfo {
    installedVersion: string;
    latestVersion: string;
    downloadUrl: string;
    releaseUrl: string;
}

interface CachedCheck {
    checkedAt: number;
    installedVersion: string;
    update: ApkUpdateInfo | null;
}

/** Strips a leading "v" and returns null when the string is not a valid version number. */
export function normalizeVersion(raw: string | null | undefined): string | null {
    if (!raw) return null;
    const cleaned = raw.trim().replace(/^v/i, "");
    return VERSION_PATTERN.test(cleaned) ? cleaned : null;
}

/**
 * Compares two version strings numerically (e.g. "1.10.0" > "1.2.0", "1.2.0" > "1.2.0-rc.1").
 * Returns > 0 if a > b, < 0 if a < b, 0 if equal.
 */
export function compareVersions(a: string, b: string): number {
    const normA = normalizeVersion(a);
    const normB = normalizeVersion(b);
    if (!normA || !normB) return 0;

    const [coreA, preA] = normA.split("-", 2);
    const [coreB, preB] = normB.split("-", 2);
    const partsA = coreA.split(".").map((n) => Number.parseInt(n, 10));
    const partsB = coreB.split(".").map((n) => Number.parseInt(n, 10));
    const maxLen = Math.max(partsA.length, partsB.length);

    for (let i = 0; i < maxLen; i++) {
        const numA = partsA[i] ?? 0;
        const numB = partsB[i] ?? 0;
        if (numA !== numB) return numA > numB ? 1 : -1;
    }

    if (!preA && preB) return 1;
    if (preA && !preB) return -1;
    if (preA && preB && preA !== preB) return preA > preB ? 1 : -1;
    return 0;
}

/**
 * Detects whether the website was launched by the Android TWA APK (`/?apkVersion=...`).
 * Stores the version in sessionStorage for the current app session and strips the query
 * parameter from the address bar. Returns null in normal browsers.
 */
export function detectInstalledApkVersion(): string | null {
    try {
        const params = new URLSearchParams(window.location.search);
        const fromQuery = normalizeVersion(params.get("apkVersion"));
        if (fromQuery) {
            sessionStorage.setItem(APK_VERSION_STORAGE_KEY, fromQuery);
            params.delete("apkVersion");
            const remaining = params.toString();
            const cleanUrl = `${window.location.pathname}${remaining ? `?${remaining}` : ""}${window.location.hash}`;
            window.history.replaceState(window.history.state, "", cleanUrl);
            return fromQuery;
        }
        return normalizeVersion(sessionStorage.getItem(APK_VERSION_STORAGE_KEY));
    } catch {
        return null;
    }
}

/** Extracts version and .apk asset URL from a GitHub Releases API response, or null if no APK is attached. */
export function extractApkRelease(payload: unknown): ApkReleaseInfo | null {
    if (!payload || typeof payload !== "object") return null;
    const data = payload as Record<string, unknown>;
    if (data.draft === true || data.prerelease === true) return null;

    const version = normalizeVersion(typeof data.tag_name === "string" ? data.tag_name : null);
    if (!version) return null;

    const assets = Array.isArray(data.assets) ? data.assets : [];
    const apkAsset = assets.find((entry): entry is Record<string, unknown> => {
        if (!entry || typeof entry !== "object") return false;
        const asset = entry as Record<string, unknown>;
        return (
            typeof asset.name === "string" &&
            asset.name.toLowerCase().endsWith(".apk") &&
            typeof asset.browser_download_url === "string" &&
            asset.browser_download_url.startsWith("https://github.com/")
        );
    });
    if (!apkAsset) return null;

    const downloadUrl = apkAsset.browser_download_url as string;
    const releaseUrl =
        typeof data.html_url === "string" && data.html_url.startsWith("https://github.com/")
            ? data.html_url
            : downloadUrl;

    return { version, downloadUrl, releaseUrl };
}

function readCachedCheck(installedVersion: string, now: number): CachedCheck | null {
    try {
        const raw = sessionStorage.getItem(APK_CHECK_CACHE_KEY);
        if (!raw) return null;
        const parsed = JSON.parse(raw) as Partial<CachedCheck>;
        if (
            typeof parsed.checkedAt !== "number" ||
            parsed.installedVersion !== installedVersion ||
            now - parsed.checkedAt > CHECK_TTL_MS
        ) {
            return null;
        }
        return {
            checkedAt: parsed.checkedAt,
            installedVersion,
            update: parsed.update ?? null,
        };
    } catch {
        return null;
    }
}

function writeCachedCheck(entry: CachedCheck): void {
    try {
        sessionStorage.setItem(APK_CHECK_CACHE_KEY, JSON.stringify(entry));
    } catch {
        // ignore storage errors
    }
}

export function isApkUpdateDismissed(version: string): boolean {
    try {
        return sessionStorage.getItem(APK_DISMISSED_KEY) === version;
    } catch {
        return false;
    }
}

export function dismissApkUpdate(version: string): void {
    try {
        sessionStorage.setItem(APK_DISMISSED_KEY, version);
    } catch {
        // ignore storage errors
    }
}

/** Fetches the latest published GitHub release that has an attached .apk asset. */
export async function fetchLatestApkRelease(fetchImpl: typeof fetch = fetch): Promise<ApkReleaseInfo | null> {
    try {
        const response = await fetchImpl(GITHUB_LATEST_RELEASE_URL, {
            headers: { Accept: "application/vnd.github+json" },
        });
        if (!response.ok) return null;
        return extractApkRelease(await response.json());
    } catch {
        return null;
    }
}

/**
 * Queries GitHub's latest release for a newer APK than `installedVersion`.
 * Results are cached in sessionStorage for 30 minutes; network or rate-limit errors fail silently.
 */
export async function checkForApkUpdate(
    installedVersion: string,
    fetchImpl: typeof fetch = fetch,
    now: number = Date.now(),
): Promise<ApkUpdateInfo | null> {
    const normalizedInstalled = normalizeVersion(installedVersion);
    if (!normalizedInstalled) return null;

    const cached = readCachedCheck(normalizedInstalled, now);
    if (cached) return cached.update;

    try {
        const response = await fetchImpl(GITHUB_LATEST_RELEASE_URL, {
            headers: { Accept: "application/vnd.github+json" },
        });
        if (!response.ok) return null;

        const release = extractApkRelease(await response.json());
        const update: ApkUpdateInfo | null =
            release && compareVersions(release.version, normalizedInstalled) > 0
                ? {
                      installedVersion: normalizedInstalled,
                      latestVersion: release.version,
                      downloadUrl: release.downloadUrl,
                      releaseUrl: release.releaseUrl,
                  }
                : null;

        writeCachedCheck({ checkedAt: now, installedVersion: normalizedInstalled, update });
        return update;
    } catch {
        return null;
    }
}
