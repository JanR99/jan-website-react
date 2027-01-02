import { useEffect, useState } from "react";
import { Download, ExternalLink, X } from "lucide-react";
import {
    checkForApkUpdate,
    detectInstalledApkVersion,
    dismissApkUpdate,
    isApkUpdateDismissed,
    type ApkUpdateInfo,
} from "../utils/apkUpdate";
import "../styles/ApkUpdateNotice.css";

/**
 * Shown only when the site runs inside the Android TWA APK AND GitHub has a newer release
 * with an attached .apk file. Stays completely hidden in normal browsers or when up to date.
 */
export default function ApkUpdateNotice() {
    const [installedVersion] = useState<string | null>(() => detectInstalledApkVersion());
    const [update, setUpdate] = useState<ApkUpdateInfo | null>(null);
    const [dismissed, setDismissed] = useState(false);

    useEffect(() => {
        if (!installedVersion) return;
        let active = true;

        const runCheck = () => {
            void checkForApkUpdate(installedVersion).then((found) => {
                if (!active) return;
                if (found && !isApkUpdateDismissed(found.latestVersion)) {
                    setUpdate(found);
                    setDismissed(false);
                } else {
                    setUpdate(null);
                }
            });
        };

        runCheck();
        const onVisible = () => {
            if (document.visibilityState === "visible") runCheck();
        };
        document.addEventListener("visibilitychange", onVisible);

        return () => {
            active = false;
            document.removeEventListener("visibilitychange", onVisible);
        };
    }, [installedVersion]);

    if (!update || dismissed) return null;

    const handleDismiss = () => {
        dismissApkUpdate(update.latestVersion);
        setDismissed(true);
    };

    return (
        <aside className="apk-update-notice" role="status" aria-label="App-Update verfügbar">
            <div className="apk-update-notice-head">
                <span className="apk-update-notice-icon" aria-hidden="true">
                    <Download size={18} />
                </span>
                <div>
                    <p className="apk-update-notice-title">App-Update verfügbar</p>
                    <p className="apk-update-notice-sub">
                        Version v{update.latestVersion} (installiert: v{update.installedVersion})
                    </p>
                </div>
            </div>

            <div className="apk-update-notice-actions">
                <a
                    href={update.downloadUrl}
                    className="btn btn-sm"
                    rel="noopener noreferrer"
                >
                    <Download size={15} aria-hidden="true" />
                    Update laden
                </a>
                {update.releaseUrl !== update.downloadUrl && (
                    <a
                        href={update.releaseUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="btn btn-ghost btn-sm"
                    >
                        Details <ExternalLink size={14} aria-hidden="true" />
                    </a>
                )}
            </div>

            <button
                type="button"
                className="icon-btn apk-update-notice-close"
                onClick={handleDismiss}
                aria-label="Update-Hinweis schließen"
            >
                <X size={18} />
            </button>
        </aside>
    );
}
