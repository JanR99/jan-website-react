export const MONSTER_ZIP_STORAGE_KEY = "monster-deals-zip";
export const KAUFDA_MONSTER_URL = "https://www.kaufda.de/Angebote/Monster-Energy";
export const MARKTGURU_MONSTER_URL = "https://www.marktguru.de/search/Monster%20Energy";

const GERMAN_ZIP = /^\d{5}$/;
const ISO_DATE = /^(\d{4})-(\d{2})-(\d{2})$/;

export function isValidGermanZip(zip: string): boolean {
    return GERMAN_ZIP.test(zip.trim());
}

export function normalizeZipInput(raw: string): string {
    return raw.replace(/\D/g, "").slice(0, 5);
}

export function loadSavedZip(): string {
    try {
        const stored = localStorage.getItem(MONSTER_ZIP_STORAGE_KEY) ?? "";
        return isValidGermanZip(stored) ? stored.trim() : "";
    } catch {
        return "";
    }
}

export function saveZip(zip: string): void {
    try {
        if (isValidGermanZip(zip)) {
            localStorage.setItem(MONSTER_ZIP_STORAGE_KEY, zip.trim());
        }
    } catch {
        // ignore storage errors in restricted browsing contexts
    }
}

export function todayIsoLocal(now: Date = new Date()): string {
    const year = now.getFullYear();
    const month = String(now.getMonth() + 1).padStart(2, "0");
    const day = String(now.getDate()).padStart(2, "0");
    return `${year}-${month}-${day}`;
}

export function formatEuro(amount: number): string {
    return `${amount.toFixed(2).replace(".", ",")} €`;
}

export function formatDiscountPercent(deal: MonsterDeal): string | null {
    if (deal.oldPrice == null || deal.oldPrice <= deal.price) {
        return null;
    }
    const percent = Math.round(((deal.oldPrice - deal.price) / deal.oldPrice) * 100);
    return percent >= 5 ? `-${percent} %` : null;
}

export function formatPerCanNote(deal: MonsterDeal): string | null {
    if (deal.quantity == null || deal.quantity <= 1) {
        return null;
    }
    const count = Number.isInteger(deal.quantity) ? String(deal.quantity) : String(deal.quantity).replace(".", ",");
    const perCan = deal.price / deal.quantity;
    return `${count}er-Pack · ${formatEuro(perCan)} / Dose`;
}

export function isUpcomingDeal(deal: MonsterDeal, today: string = todayIsoLocal()): boolean {
    return Boolean(deal.validFrom && ISO_DATE.test(deal.validFrom) && deal.validFrom > today);
}

function formatDayMonth(isoDate: string): string | null {
    const match = ISO_DATE.exec(isoDate);
    if (!match) return null;
    return `${match[3]}.${match[2]}.`;
}

export function formatValidity(deal: MonsterDeal, today: string = todayIsoLocal()): string {
    const from = deal.validFrom ? formatDayMonth(deal.validFrom) : null;
    const to = deal.validTo ? formatDayMonth(deal.validTo) : null;

    if (from && to) {
        if (deal.validFrom === deal.validTo) {
            return `Am ${from}`;
        }
        if (isUpcomingDeal(deal, today)) {
            return `Ab ${from} bis ${to}`;
        }
        return `${from} – ${to}`;
    }
    if (from) {
        return `Ab ${from}`;
    }
    if (to) {
        return `Bis ${to}`;
    }
    return "Aktuell im Angebot";
}
