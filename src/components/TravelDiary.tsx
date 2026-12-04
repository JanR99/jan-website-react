import { lazy, Suspense, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { FolderPlus, Images, LayoutGrid, ListTree } from "lucide-react";
import { useAuth } from "./auth/AuthContext";
import { useOnline } from "../hooks/useOnline";
import { usePageTitle } from "../hooks/usePageTitle";
import { reloadTravelFolders, useTravelFolders } from "../hooks/useTravelFolders";
import { folderStops, travelFolderPath } from "../utils/travel";
import PageHeader from "./layout/PageHeader";
import TravelFolderCard from "./travel/TravelFolderCard";
import TravelFolderDialog from "./travel/TravelFolderDialog";
import TravelTimeline from "./travel/TravelTimeline";
import LoadError from "./ui/LoadError";
import FormError from "./ui/FormError";
import Spinner from "./ui/Spinner";
import "../styles/Travel.css";

const TravelMap = lazy(() => import("./travel/TravelMap"));

type View = "tiles" | "timeline";
/** the view the visitor chose last, kept in the browser */
const VIEW_KEY = "travel-view";

function storedView(): View {
    try {
        return localStorage.getItem(VIEW_KEY) === "timeline" ? "timeline" : "tiles";
    } catch {
        return "tiles";
    }
}

/** The travel diary: a map and all folders, one per trip. Admins can add folders here. */
export default function TravelDiary() {
    const { folders, loading, error } = useTravelFolders();
    const { hasPermission } = useAuth();
    const canManage = hasPermission("MANAGE_TRAVEL");
    const navigate = useNavigate();
    const [creating, setCreating] = useState(false);
    const [view, setView] = useState<View>(storedView);
    // the map tiles come from OpenStreetMap and are not stored for offline use, so no map without network
    const online = useOnline();
    usePageTitle("Reisetagebuch");
    const onMap = useMemo(() => folders.filter((folder) => folderStops(folder).length > 0), [folders]);

    const chooseView = (next: View) => {
        setView(next);
        try {
            localStorage.setItem(VIEW_KEY, next);
        } catch {
            // the choice then only lasts until the page is left
        }
    };

    return (
        <div className="container">
            <PageHeader
                eyebrow="Unterwegs"
                title="Reisetagebuch"
                lead="Eindrücke von meinen Reisen – ein Ordner pro Reise."
            >
                {canManage && (
                    <div className="travel-toolbar">
                        <button type="button" className="btn" onClick={() => setCreating(true)}>
                            <FolderPlus size={18} />
                            Neuer Ordner
                        </button>
                    </div>
                )}
                {canManage && folders.length > 0 && onMap.length === 0 && (
                    <p className="muted travel-map-missing">
                        Die Karte erscheint, sobald ein Ordner einen Ort hat – im Ordner unter „Ordner bearbeiten“.
                    </p>
                )}
            </PageHeader>

            {/* a failed reload while the folders are shown; without folders the card below says it */}
            {folders.length > 0 && <FormError message={error} />}

            {online && onMap.length > 0 && (
                <Suspense fallback={<div className="travel-map" aria-hidden="true" />}>
                    <TravelMap folders={onMap} />
                </Suspense>
            )}

            {loading ? (
                <Spinner />
            ) : folders.length > 0 ? (
                <>
                    <div className="segmented travel-view" role="group" aria-label="Ansicht">
                        <button type="button" aria-pressed={view === "tiles"} onClick={() => chooseView("tiles")}>
                            <LayoutGrid size={16} /> Kacheln
                        </button>
                        <button type="button" aria-pressed={view === "timeline"} onClick={() => chooseView("timeline")}>
                            <ListTree size={16} /> Zeitstrahl
                        </button>
                    </div>
                    {view === "timeline" ? (
                        <TravelTimeline folders={folders} />
                    ) : (
                        <div className="destination-grid">
                            {folders.map((folder) => <TravelFolderCard key={folder.id} folder={folder} />)}
                        </div>
                    )}
                </>
            ) : error ? (
                <LoadError message={error} onRetry={() => void reloadTravelFolders()} />
            ) : (
                <div className="card empty-state">
                    <span className="empty-state-icon"><Images size={26} /></span>
                    <h3>Noch keine Reisen</h3>
                    <p>{canManage ? "Lege den ersten Ordner an und lade Fotos hoch." : "Hier erscheinen bald die ersten Fotos."}</p>
                </div>
            )}

            <TravelFolderDialog
                open={creating}
                folder={null}
                onClose={() => setCreating(false)}
                onSaved={(folder) => {
                    setCreating(false);
                    // straight into the new folder, where the photos are added
                    navigate(travelFolderPath(folder));
                }}
            />
        </div>
    );
}
