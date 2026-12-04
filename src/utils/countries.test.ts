import { describe, expect, it } from "vitest";
import { inCountry, visitedCountries, type CountryFeature } from "./countries";

/** a square from 0 to 10 with a hole from 4 to 6 */
const square: CountryFeature = {
    type: "Feature",
    geometry: {
        type: "Polygon",
        coordinates: [
            [[0, 0], [10, 0], [10, 10], [0, 10], [0, 0]],
            [[4, 4], [6, 4], [6, 6], [4, 6], [4, 4]],
        ],
    },
};

/** two islands */
const islands: CountryFeature = {
    type: "Feature",
    geometry: {
        type: "MultiPolygon",
        coordinates: [
            [[[20, 20], [22, 20], [22, 22], [20, 22], [20, 20]]],
            [[[30, 30], [32, 30], [32, 32], [30, 32], [30, 30]]],
        ],
    },
};

const at = (longitude: number, latitude: number) => ({ latitude, longitude });

describe("inCountry", () => {
    it("takes points inside the outline, but not in a hole or outside", () => {
        expect(inCountry(at(2, 2), square)).toBe(true);
        expect(inCountry(at(5, 5), square)).toBe(false);
        expect(inCountry(at(12, 2), square)).toBe(false);
    });

    it("looks at every part of a country", () => {
        expect(inCountry(at(31, 31), islands)).toBe(true);
        expect(inCountry(at(25, 25), islands)).toBe(false);
    });
});

describe("visitedCountries", () => {
    it("returns the countries with a place in them", () => {
        expect(visitedCountries([square, islands], [at(21, 21), at(50, 50)])).toEqual([islands]);
        expect(visitedCountries([square, islands], [])).toEqual([]);
    });
});
