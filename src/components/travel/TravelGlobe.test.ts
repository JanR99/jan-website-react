import { describe, expect, it, vi } from "vitest";
import * as THREE from "three";
import { globeArc } from "./TravelGlobe";
import { observeThemeChange } from "../../hooks/useTheme";

describe("globeArc", () => {
    it("connects two points along a great-circle arc rising above the sphere", () => {
        const from = new THREE.Vector3(1, 0, 0);
        const to = new THREE.Vector3(0, 1, 0);
        const points = globeArc(from, to);

        expect(points).toHaveLength(33);
        expect(points[0].distanceTo(from)).toBeLessThan(1e-6);
        expect(points[points.length - 1].distanceTo(to)).toBeLessThan(1e-6);
        // Midpoint rises cleanly above the unit sphere
        expect(points[16].length()).toBeGreaterThan(1.2);
        for (const p of points) {
            expect(Number.isFinite(p.x) && Number.isFinite(p.y) && Number.isFinite(p.z)).toBe(true);
            expect(p.length()).toBeGreaterThanOrEqual(1 - 1e-6);
        }
    });

    it("handles exact antipodal points without collapsing through the center", () => {
        for (const [from, to] of [
            [new THREE.Vector3(1, 0, 0), new THREE.Vector3(-1, 0, 0)],
            [new THREE.Vector3(0, 1, 0), new THREE.Vector3(0, -1, 0)],
        ]) {
            const points = globeArc(from, to);
            expect(points).toHaveLength(33);
            expect(points[0].distanceTo(from)).toBeLessThan(1e-6);
            expect(points[points.length - 1].distanceTo(to)).toBeLessThan(1e-6);
            // Every single point must stay strictly on or outside the unit sphere
            for (const p of points) {
                expect(p.length()).toBeGreaterThanOrEqual(1 - 1e-6);
            }
            expect(points[16].length()).toBeCloseTo(1 + 0.06 + Math.PI * 0.12, 4);
        }
    });

    it("handles identical endpoints without NaN", () => {
        const point = new THREE.Vector3(0, 0, 1);
        const points = globeArc(point, point);

        expect(points).toHaveLength(2);
        expect(points[0].distanceTo(point)).toBeLessThan(1e-6);
    });
});

describe("observeThemeChange", () => {
    it("notifies when data-theme changes and stops after cleanup", async () => {
        const listener = vi.fn();
        const stop = observeThemeChange(listener);

        document.documentElement.dataset.theme = "dark";
        await Promise.resolve();
        expect(listener).toHaveBeenCalledTimes(1);

        stop();
        document.documentElement.dataset.theme = "light";
        await Promise.resolve();
        expect(listener).toHaveBeenCalledTimes(1);
    });
});
