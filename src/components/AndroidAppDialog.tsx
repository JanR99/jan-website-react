import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { Download, ExternalLink, Smartphone } from "lucide-react";
import {
    fetchLatestApkRelease,
    GITHUB_RELEASES_PAGE_URL,
    type ApkReleaseInfo,
} from "../utils/apkUpdate";
import Dialog from "./ui/Dialog";
import "../styles/AndroidAppDialog.css";

interface AndroidAppDialogProps {
    open: boolean;
    onClose: () => void;
}

/** Lets visitors download the signed Android TWA APK directly from the latest GitHub Release. */
export default function AndroidAppDialog({ open, onClose }: AndroidAppDialogProps) {
    return open ? <OpenAndroidAppDialog onClose={onClose} /> : null;
}

function OpenAndroidAppDialog({ onClose }: { onClose: () => void }) {
    const [loading, setLoading] = useState(true);
    const [release, setRelease] = useState<ApkReleaseInfo | null>(null);

    useEffect(() => {
        let active = true;
        fetchLatestApkRelease()
            .then((found) => {
                if (active) setRelease(found);
            })
            .finally(() => {
                if (active) setLoading(false);
            });
        return () => {
            active = false;
        };
    }, []);

    return (
        <Dialog open onClose={onClose} labelledBy="android-app-title" className="android-app-dialog">
            <div className="android-app-head">
                <span className="android-app-icon" aria-hidden="true">
                    <Smartphone size={22} />
                </span>
                <div>
                    <h2 id="android-app-title">Android-App laden</h2>
                    {release && <p className="muted android-app-version">Aktuelle Version: v{release.version}</p>}
                </div>
            </div>

            <p className="muted android-app-lead">
                Installiere Jans Website als Android-App im Vollbild – inklusive App-Icon, Kurzbefehlen und
                automatischem Update-Hinweis.
            </p>

            {loading ? (
                <div className="android-app-loading" role="status">
                    <div className="spinner" aria-hidden="true" />
                    <span className="muted">Suche aktuelle APK-Version auf GitHub …</span>
                </div>
            ) : release ? (
                <div className="android-app-actions">
                    <a href={release.downloadUrl} className="btn" rel="noopener noreferrer">
                        <Download size={17} aria-hidden="true" />
                        APK herunterladen (v{release.version})
                    </a>
                    <a
                        href={release.releaseUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="btn btn-secondary"
                    >
                        GitHub Release <ExternalLink size={15} aria-hidden="true" />
                    </a>
                </div>
            ) : (
                <div className="android-app-actions">
                    <a
                        href={GITHUB_RELEASES_PAGE_URL}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="btn"
                    >
                        Zu den GitHub Releases <ExternalLink size={15} aria-hidden="true" />
                    </a>
                </div>
            )}

            <ol className="android-app-steps">
                <li>APK-Datei auf deinem Android-Gerät herunterladen.</li>
                <li>Heruntergeladene Datei antippen und bei Nachfrage einmalig „Unbekannte Apps installieren“ erlauben.</li>
                <li>App starten – bei neuen Releases erscheint automatisch ein Update-Hinweis.</li>
            </ol>

            <p className="muted android-app-hint">
                Der Download erfolgt über GitHub (siehe{" "}
                <Link to="/datenschutz" onClick={onClose}>
                    Datenschutz
                </Link>
                ). Auf iOS oder am Desktop kannst du die Seite direkt über den Browser zum Startbildschirm hinzufügen.
            </p>
        </Dialog>
    );
}
