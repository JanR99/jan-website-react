import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import MonsterDealsDialog from "./MonsterDealsDialog.tsx";
import DealsController from "../controller/DealsController.ts";
import { MONSTER_ZIP_STORAGE_KEY } from "../utils/monsterDeals.ts";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let container: HTMLDivElement;
let root: Root;

function setInputValue(input: HTMLInputElement, value: string) {
    const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")?.set;
    setter?.call(input, value);
    input.dispatchEvent(new Event("input", { bubbles: true }));
}

beforeEach(() => {
    localStorage.clear();
    container = document.createElement("div");
    document.body.appendChild(container);
    root = createRoot(container);
});

afterEach(() => {
    act(() => root.unmount());
    container.remove();
    vi.restoreAllMocks();
    localStorage.clear();
});

describe("MonsterDealsDialog", () => {
    it("validates PLZ and renders deals with brochure link", async () => {
        const spy = vi.spyOn(DealsController, "findMonsterDeals").mockResolvedValue({
            zip: "10115",
            deals: [
                {
                    id: 1,
                    retailer: "Netto Marken-Discount",
                    description: "versch. Sorten 0,5 l",
                    price: 0.77,
                    oldPrice: 1.49,
                    referencePrice: 1.54,
                    unit: "l",
                    volume: 0.5,
                    quantity: 1,
                    requiresLoyalty: false,
                    validFrom: "2026-12-28",
                    validTo: "2027-01-02",
                    brochureUrl: "https://www.marktguru.de/flights/307653",
                },
            ],
        });

        await act(async () => {
            root.render(<MonsterDealsDialog open onClose={() => {}} />);
        });

        const input = document.body.querySelector<HTMLInputElement>('input[aria-label="Postleitzahl"]')!;
        const form = document.body.querySelector<HTMLFormElement>(".monster-deals-form")!;

        await act(async () => {
            setInputValue(input, "123");
            form.dispatchEvent(new Event("submit", { bubbles: true, cancelable: true }));
        });
        expect(spy).not.toHaveBeenCalled();
        expect(document.body.textContent).toContain("5-stellige Postleitzahl");

        await act(async () => {
            setInputValue(input, "10115");
            form.dispatchEvent(new Event("submit", { bubbles: true, cancelable: true }));
        });

        expect(spy).toHaveBeenCalledWith("10115");
        expect(localStorage.getItem(MONSTER_ZIP_STORAGE_KEY)).toBe("10115");
        expect(document.body.textContent).toContain("Netto Marken-Discount");
        expect(document.body.textContent).toContain("Bestpreis");
        expect(document.body.textContent).toContain("-48 %");
        expect(document.body.textContent).toContain("0,77 €");
        expect(document.body.textContent).toContain("1,49 €");

        const brochureLink = document.body.querySelector<HTMLAnchorElement>(".monster-deal-brochure");
        expect(brochureLink?.href).toBe("https://www.marktguru.de/flights/307653");
    });

    it("loads saved PLZ automatically on open and shows error with retry on failure", async () => {
        localStorage.setItem(MONSTER_ZIP_STORAGE_KEY, "80331");
        const spy = vi.spyOn(DealsController, "findMonsterDeals")
            .mockRejectedValueOnce({ response: { status: 503, text: "Angebote konnten gerade nicht geladen werden." } })
            .mockResolvedValueOnce({ zip: "80331", deals: [] });

        await act(async () => {
            root.render(<MonsterDealsDialog open onClose={() => {}} />);
        });

        expect(spy).toHaveBeenCalledTimes(1);
        expect(spy).toHaveBeenCalledWith("80331");
        expect(document.body.textContent).toContain("Angebote konnten gerade nicht geladen werden.");

        const retryBtn = Array.from(document.body.querySelectorAll("button"))
            .find((b) => b.textContent?.includes("Erneut versuchen"))!;
        expect(retryBtn).toBeDefined();

        await act(async () => {
            retryBtn.click();
        });

        expect(spy).toHaveBeenCalledTimes(2);
        expect(document.body.textContent).toContain("keine Monster-Energy-Angebote gefunden");
    });
});
