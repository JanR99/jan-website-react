import { useEffect } from "react";

let lockCount = 0;
let previousOverflow = "";

/**
 * Keeps the page behind an overlay (dialog, cook mode, photo view) from scrolling while `locked` is true,
 * and gives it back the scrolling it had before once the last overlay closes.
 */
export function useBodyScrollLock(locked = true): void {
    useEffect(() => {
        if (!locked) return;
        if (lockCount === 0) {
            previousOverflow = document.body.style.overflow;
            document.body.style.overflow = "hidden";
        }
        lockCount++;
        return () => {
            lockCount = Math.max(0, lockCount - 1);
            if (lockCount === 0) {
                document.body.style.overflow = previousOverflow;
            }
        };
    }, [locked]);
}
