import { beforeEach, describe, expect, it } from "vitest";
import {
    formatDiscountPercent,
    formatEuro,
    formatPerCanNote,
    formatValidity,
    isUpcomingDeal,
    isValidGermanZip,
    loadSavedZip,
    MONSTER_ZIP_STORAGE_KEY,
    normalizeZipInput,
    saveZip,
} from "./monsterDeals.ts";

function makeDeal(overrides: Partial<MonsterDeal> = {}): MonsterDeal {
    return {
        id: 1,
        retailer: "Netto",
        description: "0,5 l",
        price: 0.77,
        oldPrice: null,
        referencePrice: 1.54,
        unit: "l",
        volume: 0.5,
        quantity: 1,
        requiresLoyalty: false,
        validFrom: "2026-12-28",
        validTo: "2027-01-02",
        brochureUrl: "https://www.marktguru.de/flights/123",
        ...overrides,
    };
}

describe("monsterDeals utils", () => {
    beforeEach(() => {
        localStorage.clear();
    });

    it("validates and normalizes German 5-digit postal codes", () => {
        expect(isValidGermanZip("10115")).toBe(true);
        expect(isValidGermanZip(" 01067 ")).toBe(true);
        expect(isValidGermanZip("1234")).toBe(false);
        expect(isValidGermanZip("123456")).toBe(false);
        expect(isValidGermanZip("abcde")).toBe(false);

        expect(normalizeZipInput("10a 11-599")).toBe("10115");
    });

    it("saves and restores valid postal codes from localStorage", () => {
        expect(loadSavedZip()).toBe("");
        saveZip("invalid");
        expect(localStorage.getItem(MONSTER_ZIP_STORAGE_KEY)).toBeNull();

        saveZip("10115");
        expect(loadSavedZip()).toBe("10115");

        localStorage.setItem(MONSTER_ZIP_STORAGE_KEY, "bad");
        expect(loadSavedZip()).toBe("");
    });

    it("formats prices, discount badges, and multipack per-can notes", () => {
        expect(formatEuro(0.77)).toBe("0,77 €");
        expect(formatEuro(1.5)).toBe("1,50 €");

        expect(formatDiscountPercent(makeDeal({ price: 0.88, oldPrice: 1.49 }))).toBe("-41 %");
        expect(formatDiscountPercent(makeDeal({ price: 0.99, oldPrice: 1.01 }))).toBeNull();
        expect(formatDiscountPercent(makeDeal({ price: 0.99, oldPrice: null }))).toBeNull();

        expect(formatPerCanNote(makeDeal({ quantity: 1 }))).toBeNull();
        expect(formatPerCanNote(makeDeal({ price: 8.89, quantity: 10 }))).toBe("10er-Pack · 0,89 € / Dose");
    });

    it("formats active, upcoming, single-day, and open validity ranges", () => {
        const today = "2027-01-02";

        expect(isUpcomingDeal(makeDeal({ validFrom: "2026-12-28" }), today)).toBe(false);
        expect(isUpcomingDeal(makeDeal({ validFrom: "2027-01-07" }), today)).toBe(true);

        expect(formatValidity(makeDeal({ validFrom: "2026-12-28", validTo: "2027-01-02" }), today)).toBe("28.12. – 02.01.");
        expect(formatValidity(makeDeal({ validFrom: "2027-01-07", validTo: "2027-01-09" }), today)).toBe("Ab 07.01. bis 09.01.");
        expect(formatValidity(makeDeal({ validFrom: "2027-01-02", validTo: "2027-01-02" }), today)).toBe("Am 02.01.");
        expect(formatValidity(makeDeal({ validFrom: "2027-01-07", validTo: null }), today)).toBe("Ab 07.01.");
        expect(formatValidity(makeDeal({ validFrom: null, validTo: "2027-01-05" }), today)).toBe("Bis 05.01.");
        expect(formatValidity(makeDeal({ validFrom: null, validTo: null }), today)).toBe("Aktuell im Angebot");
    });
});
