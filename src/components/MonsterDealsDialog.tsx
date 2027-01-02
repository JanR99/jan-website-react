import { useCallback, useEffect, useRef, useState } from "react";
import type { SubmitEvent } from "react";
import { Calendar, ExternalLink, MapPin, RefreshCw, Search, Snowflake, Zap } from "lucide-react";
import DealsController from "../controller/DealsController";
import { handleApiError } from "../controller/util/ErrorHandler";
import {
    formatDiscountPercent,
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
import MonsterClawIcon from "./MonsterClawIcon";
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
            <div className="monster-can-rim" aria-hidden="true" />

            <header className="monster-deals-banner">
                <div className="monster-deals-emblem" aria-hidden="true">
                    <MonsterClawIcon size={26} />
                </div>
                <div className="monster-deals-heading">
                    <span className="monster-deals-eyebrow monster-only-light">
                        <Snowflake size={12} aria-hidden="true" />
                        ULTRA WHITE · DEAL RADAR
                    </span>
                    <span className="monster-deals-eyebrow monster-only-dark">
                        <Zap size={12} aria-hidden="true" />
                        ZERO SUGAR · DEAL RADAR
                    </span>
                    <h2 id="monster-deals-title">Monster Energy Angebote</h2>
                </div>
            </header>

            <div className="monster-deals-body">
                <p className="monster-deals-lead">
                    Gib deine Postleitzahl ein – zeigt dir direkt, wo die eiskalten Dosen gerade im Angebot sind.
                </p>

                <form className="monster-deals-form" onSubmit={handleSubmit} noValidate>
                    <div className="input-with-icon">
                        <MapPin size={18} aria-hidden="true" />
                        <input
                            type="text"
                            inputMode="numeric"
                            autoComplete="postal-code"
                            className="input monster-deals-input"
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
                    <button type="submit" className="btn monster-deals-submit" disabled={loading}>
                        <Search size={16} />
                        Suchen
                    </button>
                </form>

                <FormError message={validationError} />

                {loading && (
                    <div className="monster-deals-status" role="status">
                        <div className="spinner monster-deals-spinner" aria-hidden="true" />
                        <p className="monster-deals-muted">Suche Angebote für PLZ {searchedZip} …</p>
                    </div>
                )}

                {!loading && error && (
                    <div className="monster-deals-error">
                        <FormError message={error} />
                        <div className="monster-deals-error-actions">
                            {searchedZip && (
                                <button
                                    type="button"
                                    className="btn monster-deals-btn-silver btn-sm"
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
                                className="btn monster-deals-btn-silver btn-sm"
                            >
                                Auf kaufDA suchen <ExternalLink size={14} />
                            </a>
                        </div>
                    </div>
                )}

                {!loading && !error && deals !== null && deals.length === 0 && (
                    <div className="monster-deals-status">
                        <p className="monster-deals-muted">
                            Für PLZ <strong>{searchedZip}</strong> wurden gerade keine Monster-Energy-Angebote gefunden.
                        </p>
                        <a
                            href={KAUFDA_MONSTER_URL}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="btn monster-deals-btn-silver btn-sm"
                        >
                            Auf kaufDA nachsehen <ExternalLink size={14} />
                        </a>
                    </div>
                )}

                {!loading && !error && deals !== null && deals.length > 0 && (
                    <>
                        <div className="monster-deals-summary">
                            <span>
                                {deals.length === 1
                                    ? `1 Angebot für PLZ ${searchedZip}`
                                    : `${deals.length} Angebote für PLZ ${searchedZip}`}
                            </span>
                            <span className="monster-deals-summary-hint">nach Dosenpreis sortiert</span>
                        </div>
                        <ul className="monster-deals-list">
                            {deals.map((deal, index) => {
                                const upcoming = isUpcomingDeal(deal);
                                const isBest = index === 0 && !upcoming;
                                const perCanNote = formatPerCanNote(deal);
                                const discount = formatDiscountPercent(deal);
                                return (
                                    <li
                                        key={`${deal.id}-${deal.retailer}`}
                                        className={`monster-deal-card${isBest ? " is-best" : ""}`}
                                    >
                                        <div className="monster-deal-top">
                                            <div className="monster-deal-retailer-wrap">
                                                <span className="monster-deal-retailer">{deal.retailer}</span>
                                                {isBest && (
                                                    <span className="monster-pill monster-pill--best">
                                                        <Snowflake size={11} className="monster-only-light" aria-hidden="true" />
                                                        <Zap size={11} className="monster-only-dark" aria-hidden="true" />
                                                        Bestpreis
                                                    </span>
                                                )}
                                                {upcoming && (
                                                    <span className="monster-pill monster-pill--silver">Bald</span>
                                                )}
                                                {deal.requiresLoyalty && (
                                                    <span className="monster-pill monster-pill--silver">Mit App</span>
                                                )}
                                            </div>
                                            <div className="monster-deal-price-wrap">
                                                {discount && (
                                                    <span className="monster-pill monster-pill--discount">
                                                        {discount}
                                                    </span>
                                                )}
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
                                            {perCanNote && (
                                                <span className="monster-pill monster-pill--silver">{perCanNote}</span>
                                            )}
                                        </div>

                                        {deal.description && (
                                            <p className="monster-deal-description">{deal.description}</p>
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

                <div className="monster-deals-footnote">
                    <span>Quelle: marktguru.de</span>
                    <a href={MARKTGURU_MONSTER_URL} target="_blank" rel="noopener noreferrer">
                        Alle auf Marktguru
                    </a>
                </div>
            </div>
        </Dialog>
    );
}
