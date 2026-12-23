import { describe, expect, it, vi } from "vitest";
import { findPrintScale } from "./RecipePrintSheet";

describe("findPrintScale", () => {
    it("returns 1 in a single probe when the recipe already fits", () => {
        const fits = vi.fn(() => true);

        expect(findPrintScale(fits)).toBe(1);
        expect(fits).toHaveBeenCalledTimes(1);
        expect(fits).toHaveBeenCalledWith(1);
    });

    it("finds the largest fitting scale using binary search", () => {
        const fits = vi.fn((scale: number) => scale <= 0.78);

        expect(findPrintScale(fits)).toBe(0.78);
        expect(fits.mock.calls.length).toBeLessThanOrEqual(7);
    });

    it("falls back to MIN_SCALE (0.35) when even the smallest scale does not fit", () => {
        const fits = vi.fn(() => false);

        expect(findPrintScale(fits)).toBe(0.35);
        expect(fits.mock.calls.length).toBeLessThanOrEqual(7);
    });

    it("handles boundary scales near 1 and near 0.35", () => {
        expect(findPrintScale((scale) => scale <= 0.98)).toBe(0.98);
        expect(findPrintScale((scale) => scale <= 0.36)).toBe(0.36);
        expect(findPrintScale((scale) => scale <= 0.35)).toBe(0.35);
    });
});
