import { useEffect, useRef } from "react";
import { createPortal } from "react-dom";
import { adjustIngredient, renderIngredients, renderStepText } from "./helper/RecipeHelper";
import { recipeImage } from "../utils/recipe";
import { bringImportUrl, bringPageUrl } from "../utils/bring";
import DietBadge from "./DietBadge";
import { QRCodeSVG } from "qrcode.react";

interface RecipePrintSheetProps {
    recipe: Recipe;
    portions: number;
}

const MIN_SCALE = 0.35;
const SCALE_STEP = 0.02;

/** Candidate scales from MIN_SCALE up to 1 in steps of SCALE_STEP. */
const SCALES: number[] = (() => {
    const values: number[] = [];
    for (let s = 1; s > MIN_SCALE; s = Math.round((s - SCALE_STEP) * 100) / 100) {
        values.push(s);
    }
    values.push(MIN_SCALE);
    return values.reverse();
})();

/**
 * Finds the largest scale in SCALES for which the content fits on one A4 page.
 * Binary search keeps forced layout reads to at most 7 (1 when the recipe already fits at scale 1).
 */
export function findPrintScale(fits: (scale: number) => boolean): number {
    if (fits(1)) return 1;
    let lo = 0;
    let hi = SCALES.length - 2;
    let best = 0;
    while (lo <= hi) {
        const mid = (lo + hi) >> 1;
        if (fits(SCALES[mid])) {
            best = mid;
            lo = mid + 1;
        } else {
            hi = mid - 1;
        }
    }
    return SCALES[best];
}

/**
 * Print view of a recipe: exactly one A4 page that is only visible when printing (styles in Recipe.css).
 * The scale is only computed right before printing (beforeprint / print media query), so opening a recipe
 * or changing portions does not trigger off-screen layout reflows.
 */
export default function RecipePrintSheet({ recipe, portions }: RecipePrintSheetProps) {
    const sheetRef = useRef<HTMLDivElement>(null);
    const contentRef = useRef<HTMLDivElement>(null);

    useEffect(() => {
        const fit = () => {
            const sheet = sheetRef.current;
            const content = contentRef.current;
            if (!sheet || !content) return;

            const style = getComputedStyle(sheet);
            const available = sheet.clientHeight - parseFloat(style.paddingTop) - parseFloat(style.paddingBottom);
            if (available <= 0) return;

            // a smaller scale also makes the content wider (see .recipe-print-content), so measure at each candidate
            const scale = findPrintScale((candidate) => {
                content.style.setProperty("--print-scale", String(candidate));
                return content.offsetHeight * candidate <= available;
            });
            content.style.setProperty("--print-scale", String(scale));
        };

        const printMedia = typeof window.matchMedia === "function" ? window.matchMedia("print") : null;
        const onMediaChange = (event: MediaQueryListEvent) => {
            if (event.matches) fit();
        };

        window.addEventListener("beforeprint", fit);
        printMedia?.addEventListener?.("change", onMediaChange);
        return () => {
            window.removeEventListener("beforeprint", fit);
            printMedia?.removeEventListener?.("change", onMediaChange);
        };
    }, []);

    const steps = recipe.preparation ?? [];

    return createPortal(
        <div className="recipe-print" ref={sheetRef} aria-hidden="true">
            {/* no page margin: the sheet brings its own, and browsers then leave out their header and footer
                (URL, date, page number). Lives here and not in the CSS file so it only applies to recipes. */}
            <style>{"@page { size: A4; margin: 0; }"}</style>

            <div className="recipe-print-content" ref={contentRef}>
                <header className="recipe-print-head">
                    <img className="recipe-print-image" src={recipeImage(recipe)} alt="" />
                    <div className="recipe-print-info">
                        {recipe.cuisine && <span className="eyebrow">{recipe.cuisine}e Küche</span>}
                        <h1>{recipe.title}</h1>
                        <div className="recipe-hero-badges">
                            <DietBadge recipe={recipe} />
                            <span className="badge">{portions} {portions === 1 ? "Portion" : "Portionen"}</span>
                            <span className="badge">{steps.length} Schritte</span>
                        </div>
                    </div>
                    {/* the same link as the Bring! button on the recipe page, for scanning the printed recipe */}
                    <figure className="recipe-print-bring">
                        <QRCodeSVG
                            value={bringImportUrl(bringPageUrl(recipe.id), recipe.defaultPortions ?? 2, portions)}
                            size={104}
                            marginSize={0}
                        />
                        <figcaption>Scannen für die Bring!-Liste</figcaption>
                    </figure>
                </header>

                <div className="recipe-print-body">
                    <section className="recipe-print-ingredients card">
                        <h2>Zutaten</h2>
                        <ul className="ingredients-list">
                            {renderIngredients(recipe, (ingredient, index) => (
                                <li key={index} className="recipe-print-ingredient">
                                    <span className="ingredient-check" />
                                    <span>{adjustIngredient(ingredient, portions, recipe.defaultPortions)}</span>
                                </li>
                            ))}
                        </ul>
                    </section>

                    <section>
                        <h2>Zubereitung</h2>
                        <ol className="steps">
                            {steps.map((step, index) => (
                                <li key={index}>
                                    <span className="step-number">{index + 1}</span>
                                    <p>{renderStepText(step)}</p>
                                </li>
                            ))}
                        </ol>
                    </section>
                </div>
            </div>
        </div>,
        document.body
    );
}
