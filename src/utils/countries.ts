/** A ring of a country outline: [longitude, latitude] points, the last one like the first. */
type Ring = [number, number][];

/** A country of public/maps/countries.json (Natural Earth, 1:50m). */
export interface CountryFeature {
    type: "Feature";
    geometry: { type: "Polygon"; coordinates: Ring[] } | { type: "MultiPolygon"; coordinates: Ring[][] };
}

/** Whether the point is inside the ring (ray casting). */
function inRing(longitude: number, latitude: number, ring: Ring): boolean {
    let inside = false;
    for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
        const [xi, yi] = ring[i];
        const [xj, yj] = ring[j];
        if (yi > latitude !== yj > latitude && longitude < ((xj - xi) * (latitude - yi)) / (yj - yi) + xi) {
            inside = !inside;
        }
    }
    return inside;
}

/** Inside the outer ring and in none of the holes. */
function inPolygon(longitude: number, latitude: number, polygon: Ring[]): boolean {
    const [outer, ...holes] = polygon;
    return inRing(longitude, latitude, outer) && !holes.some((hole) => inRing(longitude, latitude, hole));
}

export function inCountry(position: TravelPosition, country: CountryFeature): boolean {
    const polygons = country.geometry.type === "Polygon" ? [country.geometry.coordinates] : country.geometry.coordinates;
    return polygons.some((polygon) => inPolygon(position.longitude, position.latitude, polygon));
}

/** The countries with at least one of the places in them. */
export function visitedCountries(countries: CountryFeature[], places: TravelPosition[]): CountryFeature[] {
    return countries.filter((country) => places.some((place) => inCountry(place, country)));
}

/** The outlines of the countries (Natural Earth, public domain), loaded once with the first map or globe. */
const COUNTRIES_URL = "/maps/countries.json";
let countries: Promise<CountryFeature[]> | null = null;

export function loadCountries(): Promise<CountryFeature[]> {
    countries ??= fetch(COUNTRIES_URL)
        .then((response) => {
            if (!response.ok) throw new Error(`HTTP ${response.status}`);
            return response.json() as Promise<{ features: CountryFeature[] }>;
        })
        .then((collection) => collection.features)
        .catch((error: unknown) => {
            countries = null;
            throw error;
        });
    return countries;
}
