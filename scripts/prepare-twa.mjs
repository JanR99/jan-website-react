import fs from "node:fs";
import path from "node:path";

/**
 * Normalizes a release tag like "v1.4.2" into "1.4.2".
 */
export function normalizeReleaseVersion(raw) {
    const cleaned = String(raw ?? "").trim().replace(/^v/i, "");
    return cleaned || "1.0.0";
}

/**
 * Computes a monotonically increasing Android versionCode (positive 32-bit int) from a version string.
 * Supports SemVer (e.g. "1.4.2" -> 10402) and date tags (e.g. "2027.01.02" -> 20270102),
 * falling back to the provided runNumber when the tag has no numeric parts.
 */
export function computeVersionCode(version, fallbackRunNumber = 1) {
    const core = normalizeReleaseVersion(version).split("-")[0];
    const parts = core.split(".").map((p) => Number.parseInt(p, 10));
    if (parts.length > 0 && parts.every((n) => Number.isInteger(n) && n >= 0)) {
        if (parts[0] >= 2000 && parts.length >= 3) {
            // Date-style version like 2027.01.02 -> 20270102
            const code = parts[0] * 10000 + Math.min(parts[1], 99) * 100 + Math.min(parts[2], 99);
            return Math.max(1, code);
        }
        const major = parts[0] ?? 0;
        const minor = Math.min(parts[1] ?? 0, 99);
        const patch = Math.min(parts[2] ?? 0, 99);
        const code = major * 10000 + minor * 100 + patch;
        if (code > 0) return code;
    }
    const run = Number.parseInt(String(fallbackRunNumber), 10);
    return Number.isInteger(run) && run > 0 ? run : 1;
}

/**
 * Builds the Android Digital Asset Links JSON so Chrome opens the TWA in true fullscreen
 * without showing an address bar.
 */
export function buildAssetLinks(packageId, sha256Fingerprints) {
    const cleaned = sha256Fingerprints
        .map((fp) => fp.trim().toUpperCase())
        .filter((fp) => /^[0-9A-F]{2}(:[0-9A-F]{2}){31}$/.test(fp));
    if (cleaned.length === 0) {
        throw new Error("Expected at least one valid colon-separated SHA-256 certificate fingerprint.");
    }
    return [
        {
            relation: ["delegate_permission/common.handle_all_urls"],
            target: {
                namespace: "android_app",
                package_name: packageId,
                sha256_cert_fingerprints: cleaned,
            },
        },
    ];
}

/**
 * Prepares twa-manifest.json for a specific release version, domain, and signing key.
 */
export function prepareTwaManifest(baseManifest, { version, versionCode, host, keystorePath, keyAlias }) {
    const normalizedVersion = normalizeReleaseVersion(version);
    const resolvedHost = (host || baseManifest.host || "jan-website.de").trim();
    const resolvedOrigin = `https://${resolvedHost}`;
    const resolvedCode = versionCode ?? computeVersionCode(normalizedVersion);

    return {
        ...baseManifest,
        host: resolvedHost,
        startUrl: `/?apkVersion=${encodeURIComponent(normalizedVersion)}`,
        iconUrl: `${resolvedOrigin}/icon-512.png`,
        maskableIconUrl: `${resolvedOrigin}/icon-maskable-512.png`,
        webManifestUrl: `${resolvedOrigin}/manifest.json`,
        fullScopeUrl: `${resolvedOrigin}/`,
        shortcuts: (baseManifest.shortcuts ?? []).map((s) => ({
            ...s,
            url: s.url.replace(/^https:\/\/[^/]+/, resolvedOrigin),
            chosenIconUrl: s.chosenIconUrl?.replace(/^https:\/\/[^/]+/, resolvedOrigin),
        })),
        signingKey: {
            path: keystorePath || baseManifest.signingKey?.path || "./android.keystore",
            alias: keyAlias || baseManifest.signingKey?.alias || "jan-website",
        },
        appVersion: normalizedVersion,
        appVersionName: normalizedVersion,
        appVersionCode: resolvedCode,
    };
}

function parseArgs(argv) {
    const args = {};
    for (let i = 0; i < argv.length; i++) {
        const token = argv[i];
        if (token.startsWith("--")) {
            const key = token.slice(2);
            const next = argv[i + 1];
            if (next !== undefined && !next.startsWith("--")) {
                args[key] = next;
                i++;
            } else {
                args[key] = true;
            }
        }
    }
    return args;
}

function main() {
    const args = parseArgs(process.argv.slice(2));
    const manifestIn = args.manifest || path.resolve("android/twa-manifest.json");
    const baseManifest = JSON.parse(fs.readFileSync(manifestIn, "utf8"));

    if (args.assetlinks) {
        const fingerprints = String(args.assetlinks).split(",");
        const assetLinks = buildAssetLinks(baseManifest.packageId, fingerprints);
        const outPath = args.out || path.resolve("dist/.well-known/assetlinks.json");
        fs.mkdirSync(path.dirname(outPath), { recursive: true });
        fs.writeFileSync(outPath, `${JSON.stringify(assetLinks, null, 2)}\n`, "utf8");
        console.log(`Wrote ${outPath} for ${baseManifest.packageId}`);
        return;
    }

    const cnamePath = path.resolve("public/CNAME");
    const cnameHost = fs.existsSync(cnamePath) ? fs.readFileSync(cnamePath, "utf8").trim() : undefined;
    const version = args.version || process.env.RELEASE_VERSION || baseManifest.appVersion;
    const fallbackRun = args["run-number"] || process.env.GITHUB_RUN_NUMBER || 1;
    const versionCode = args["version-code"]
        ? Number.parseInt(String(args["version-code"]), 10)
        : computeVersionCode(version, fallbackRun);

    const prepared = prepareTwaManifest(baseManifest, {
        version,
        versionCode,
        host: args.host || cnameHost,
        keystorePath: args.keystore,
        keyAlias: args.alias,
    });

    const outPath = args.out || manifestIn;
    fs.mkdirSync(path.dirname(outPath), { recursive: true });
    fs.writeFileSync(outPath, `${JSON.stringify(prepared, null, 2)}\n`, "utf8");
    console.log(`Prepared ${outPath} (v${prepared.appVersion}, code ${prepared.appVersionCode})`);
}

const isEntrypoint = process.argv[1] && path.resolve(process.argv[1]) === path.resolve(new URL(import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, "$1"));
if (isEntrypoint) {
    main();
}
