import { useCallback, useEffect, useRef, useState } from "react";
import type { SubmitEvent } from "react";
import { Calendar, ExternalLink, MapPin, RefreshCw, Search, Zap } from "lucide-react";
import DealsController from "../controller/DealsController";
import { handleApiError } from "../controller/util/ErrorHandler";
import {
    formatEuro,
    formatPerCanNote,
    formatValidity,
    isUpcomingDeal,
    isValidGermanZip,
    KAUFDA_MONSTER_URL,
    loadSavedZip,
    MARKTGURU_MONSTER_URL,
    normalizeZipInput,
    saveZip,
} from "../utils/monsterDeals";
import Dialog from "./ui/Dialog";
import FormError from "./ui/FormError";
import "../styles/MonsterDeals.css";

interface MonsterDealsDialogProps {
    open: boolean;
    onClose: () => void;
}

/** Shows current Monster Energy supermarket and discounter offers for a German postal code (PLZ). */
export default function MonsterDealsDialog({ open, onClose }: MonsterDealsDialogProps) {
    return open ? <OpenMonsterDealsDialog onClose={onClose} /> : null;
}

function OpenMonsterDealsDialog({ onClose }: { onClose: () => void }) {
    const [initialZip] = useState(() => loadSavedZip());
    const [zipInput, setZipInput] = useState(initialZip);
    const [searchedZip, setSearchedZip] = useState<string | null>(initialZip || null);
    const [deals, setDeals] = useState<MonsterDeal[] | null>(null);
    const [loading, setLoading] = useState(Boolean(initialZip));
    const [error, setError] = useState<string | null>(null);
    const [validationError, setValidationError] = useState<string | null>(null);

    const requestIdRef = useRef(0);

    const fetchDeals = useCallback(async (zip: string) => {
        const requestId = ++requestIdRef.current;
        setSearchedZip(zip);
        setLoading(true);
        setError(null);
        setValidationError(null);
        try {
            const response = await DealsController.findMonsterDeals(zip);
            if (requestId !== requestIdRef.current) return;
            saveZip(response.zip);
            setSearchedZip(response.zip);
            setDeals(response.deals);
        } catch (err) {
            if (requestId !== requestIdRef.current) return;
            setDeals(null);
            setError(handleApiError(err));
        } finally {
            if (requestId === requestIdRef.current) {
                setLoading(false);
            }
        }
    }, []);

    useEffect(() => {
        if (!initialZip) return;
        const requestId = ++requestIdRef.current;
        DealsController.findMonsterDeals(initialZip)
            .then((response) => {
                if (requestId !== requestIdRef.current) return;
                saveZip(response.zip);
                setSearchedZip(response.zip);
                setDeals(response.deals);
            })
            .catch((err) => {
                if (requestId !== requestIdRef.current) return;
                setDeals(null);
                setError(handleApiError(err));
            })
            .finally(() => {
                if (requestId === requestIdRef.current) {
                    setLoading(false);
                }
            });
        return () => {
            requestIdRef.current += 1;
        };
    }, [initialZip]);

    function handleSubmit(event: SubmitEvent) {
        event.preventDefault();
        const trimmed = zipInput.trim();
        if (!isValidGermanZip(trimmed)) {
            setValidationError("Bitte gib eine 5-stellige Postleitzahl ein.");
            return;
        }
        void fetchDeals(trimmed);
    }

    return (
        <Dialog open onClose={onClose} labelledBy="monster-deals-title" className="monster-deals-dialog">
            <div className="monster-deals-head">
                <span className="monster-deals-head-icon" aria-hidden="true">
                    <Zap size={18} />
                </span>
                <h2 id="monster-deals-title">Monster Energy Angebote</h2>
            </div>

            <p className="muted monster-deals-lead">
                Gib deine Postleitzahl ein, um aktuelle Angebote in Supermärkten und Discountern zu finden.
            </p>

            <form className="monster-deals-form" onSubmit={handleSubmit} noValidate>
                <div className="input-with-icon">
                    <MapPin size={18} aria-hidden="true" />
                    <input
                        type="text"
                        inputMode="numeric"
                        autoComplete="postal-code"
                        className="input"
                        value={zipInput}
                        onChange={(e) => {
                            setZipInput(normalizeZipInput(e.target.value));
                            if (validationError) setValidationError(null);
                        }}
                        maxLength={5}
                        placeholder="PLZ, z. B. 10115"
                        aria-label="Postleitzahl"
                    />
                </div>
                <button type="submit" className="btn" disabled={loading}>
                    <Search size={16} />
                    Suchen
                </button>
            </form>

            <FormError message={validationError} />

            {loading && (
                <div className="monster-deals-status" role="status">
                    <div className="spinner" aria-hidden="true" />
                    <p className="muted">Suche Angebote für PLZ {searchedZip} …</p>
                </div>
            )}

            {!loading && error && (
                <div className="monster-deals-error">
                    <FormError message={error} />
                    <div className="monster-deals-error-actions">
                        {searchedZip && (
                            <button
                                type="button"
                                className="btn btn-secondary btn-sm"
                                onClick={() => void fetchDeals(searchedZip)}
                            >
                                <RefreshCw size={15} />
                                Erneut versuchen
                            </button>
                        )}
                        <a
                            href={KAUFDA_MONSTER_URL}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="btn btn-ghost btn-sm"
                        >
                            Auf kaufDA suchen <ExternalLink size={14} />
                        </a>
                    </div>
                </div>
            )}

            {!loading && !error && deals !== null && deals.length === 0 && (
                <div className="monster-deals-status">
                    <p className="muted">
                        Für PLZ <strong>{searchedZip}</strong> wurden gerade keine Monster-Energy-Angebote gefunden.
                    </p>
                    <a
                        href={KAUFDA_MONSTER_URL}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="btn btn-secondary btn-sm"
                    >
                        Auf kaufDA nachsehen <ExternalLink size={14} />
                    </a>
                </div>
            )}

            {!loading && !error && deals !== null && deals.length > 0 && (
                <>
                    <p className="muted monster-deals-summary">
                        {deals.length === 1
                            ? `1 Angebot für PLZ ${searchedZip}`
                            : `${deals.length} Angebote für PLZ ${searchedZip}`}
                    </p>
                    <ul className="monster-deals-list">
                        {deals.map((deal) => {
                            const upcoming = isUpcomingDeal(deal);
                            const perCanNote = formatPerCanNote(deal);
                            return (
                                <li key={`${deal.id}-${deal.retailer}`} className="monster-deal-card">
                                    <div className="monster-deal-top">
                                        <div className="monster-deal-retailer-wrap">
                                            <span className="monster-deal-retailer">{deal.retailer}</span>
                                            {upcoming && <span className="badge">Bald</span>}
                                            {deal.requiresLoyalty && <span className="badge">Mit App</span>}
                                        </div>
                                        <div className="monster-deal-price-wrap">
                                            {deal.oldPrice !== null && deal.oldPrice > deal.price && (
                                                <span className="monster-deal-old-price">
                                                    {formatEuro(deal.oldPrice)}
                                                </span>
                                            )}
                                            <span className="monster-deal-price">{formatEuro(deal.price)}</span>
                                        </div>
                                    </div>

                                    <div className="monster-deal-meta">
                                        <span className="monster-deal-validity">
                                            <Calendar size={14} aria-hidden="true" />
                                            {formatValidity(deal)}
                                        </span>
                                        {perCanNote && <span>{perCanNote}</span>}
                                    </div>

                                    {deal.description && (
                                        <p className="muted monster-deal-description">{deal.description}</p>
                                    )}

                                    <div className="monster-deal-footer">
                                        <a
                                            href={deal.brochureUrl}
                                            target="_blank"
                                            rel="noopener noreferrer"
                                            className="monster-deal-brochure"
                                        >
                                            Zum Prospekt
                                            <ExternalLink size={14} aria-hidden="true" />
                                        </a>
                                    </div>
                                </li>
                            );
                        })}
                    </ul>
                </>
            )}

            <div className="monster-deals-footnote muted">
                <span>Quelle: marktguru.de</span>
                <a href={MARKTGURU_MONSTER_URL} target="_blank" rel="noopener noreferrer">
                    Alle auf Marktguru
                </a>
            </div>
        </Dialog>
    );
}
