import { lazy, Suspense, useEffect, useRef, useState } from "react";
import type { KeyboardEvent } from "react";
import { Search, X } from "lucide-react";
import PlaceSearchController from "../../controller/PlaceSearchController";

const TravelLocationMap = lazy(() => import("./TravelLocationMap"));

interface TravelLocationPickerProps {
    position: TravelPosition | null;
    onChange: (position: TravelPosition | null) => void;
    /** searched for if the search field is empty, e.g. name and country of the folder */
    suggestion: string;
    /** above the search field */
    label?: string;
    /** called as well when a place of the search is chosen, e.g. to take over its name */
    onPlaceChosen?: (place: PlaceSearchResult) => void;
}

/** Chooses where a folder is shown on the map: search for a place, then move the pin if needed. */
export default function TravelLocationPicker({ position, onChange, suggestion, label = "Ort auf der Karte", onPlaceChosen }: TravelLocationPickerProps) {
    const [query, setQuery] = useState("");
    const [places, setPlaces] = useState<PlaceSearchResult[]>([]);
    const [searching, setSearching] = useState(false);
    const [message, setMessage] = useState<string | null>(null);
    const abortRef = useRef<AbortController | null>(null);
    const callbacksRef = useRef({ onChange, onPlaceChosen });

    useEffect(() => {
        callbacksRef.current = { onChange, onPlaceChosen };
    }, [onChange, onPlaceChosen]);

    // cancel an open search when switching to another stop or closing the dialog
    useEffect(() => () => {
        abortRef.current?.abort();
        abortRef.current = null;
    }, []);

    function choose(place: PlaceSearchResult) {
        callbacksRef.current.onChange({ latitude: place.latitude, longitude: place.longitude });
        callbacksRef.current.onPlaceChosen?.(place);
    }

    async function search() {
        const text = query.trim() || suggestion.trim();
        if (!text || searching) return;

        abortRef.current?.abort();
        const controller = new AbortController();
        abortRef.current = controller;

        setSearching(true);
        setMessage(null);
        setPlaces([]);
        try {
            const found = await PlaceSearchController.search(text, controller.signal);
            if (controller.signal.aborted) return;
            setPlaces(found);
            if (found.length > 0) {
                // the best hit right away; the others stay as a choice
                choose(found[0]);
            } else {
                setMessage(`Kein Ort für „${text}“ gefunden.`);
            }
        } catch (err) {
            if (controller.signal.aborted) return;
            console.error("Error searching for a place:", err);
            setMessage("Die Ortssuche ist gerade nicht erreichbar. Du kannst den Pin auch direkt auf der Karte setzen.");
        } finally {
            if (abortRef.current === controller) {
                abortRef.current = null;
                setSearching(false);
            }
        }
    }

    function searchOnEnter(event: KeyboardEvent<HTMLInputElement>) {
        if (event.key !== "Enter") return;
        // Enter would save the folder otherwise
        event.preventDefault();
        void search();
    }

    return (
        <div className="field travel-location">
            <span>{label}</span>

            <div className="travel-location-search">
                <input
                    className="input"
                    type="search"
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                    onKeyDown={searchOnEnter}
                    placeholder={suggestion.trim() || "Ort suchen"}
                    aria-label="Ort suchen"
                    maxLength={120}
                />
                <button type="button" className="btn btn-secondary" onClick={() => void search()} disabled={searching}>
                    <Search size={18} />
                    {searching ? "Sucht …" : "Suchen"}
                </button>
            </div>

            {places.length > 1 && (
                <ul className="travel-location-results" aria-label="Gefundene Orte">
                    {places.map((place) => {
                        const chosen = place.latitude === position?.latitude && place.longitude === position?.longitude;
                        return (
                            <li key={`${place.latitude},${place.longitude},${place.label}`}>
                                <button
                                    type="button"
                                    className={chosen ? "is-active" : undefined}
                                    aria-pressed={chosen}
                                    onClick={() => choose(place)}
                                >
                                    {place.label}
                                </button>
                            </li>
                        );
                    })}
                </ul>
            )}
            {message && <p className="muted travel-location-hint" role="status">{message}</p>}

            <Suspense fallback={<div className="travel-map travel-map--picker" aria-hidden="true" />}>
                <TravelLocationMap position={position} onChange={onChange} />
            </Suspense>

            <div className="travel-location-footer">
                <span className="muted travel-location-hint">
                    {position
                        ? "Zum Korrigieren den Pin ziehen oder auf die Karte klicken."
                        : "Suche einen Ort oder klicke auf die Karte, um den Pin zu setzen."}
                </span>
                {position && (
                    <button type="button" className="btn btn-ghost btn-sm" onClick={() => onChange(null)}>
                        <X size={16} />
                        Ort entfernen
                    </button>
                )}
            </div>
        </div>
    );
}
