import { useEffect, useRef } from "react";
import type { ReactNode } from "react";
import { createPortal } from "react-dom";
import { X } from "lucide-react";
import { useBodyScrollLock } from "../../hooks/useBodyScrollLock";

interface DialogProps {
    open: boolean;
    onClose: () => void;
    labelledBy: string;
    className?: string;
    children: ReactNode;
}

const INITIAL_FOCUS =
    "input:not(:disabled), textarea:not(:disabled), select:not(:disabled), button:not(.dialog-close):not(:disabled)";

export default function Dialog({ open, onClose, labelledBy, className = "", children }: DialogProps) {
    const panelRef = useRef<HTMLDivElement>(null);
    const onCloseRef = useRef(onClose);
    useBodyScrollLock(open);

    useEffect(() => {
        onCloseRef.current = onClose;
    }, [onClose]);

    useEffect(() => {
        if (!open) return;
        const previouslyFocused = document.activeElement as HTMLElement | null;
        const onKey = (event: KeyboardEvent) => {
            if (event.key === "Escape") onCloseRef.current();
        };
        document.addEventListener("keydown", onKey);

        const frame = requestAnimationFrame(() => {
            const target =
                panelRef.current?.querySelector<HTMLElement>(INITIAL_FOCUS) ??
                panelRef.current?.querySelector<HTMLElement>(".dialog-close");
            target?.focus();
        });

        return () => {
            cancelAnimationFrame(frame);
            document.removeEventListener("keydown", onKey);
            previouslyFocused?.focus?.();
        };
    }, [open]);

    if (!open) return null;

    return createPortal(
        <div className="dialog-backdrop" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
            <div
                ref={panelRef}
                className={`dialog ${className}`}
                role="dialog"
                aria-modal="true"
                aria-labelledby={labelledBy}
            >
                <button type="button" className="icon-btn dialog-close" onClick={onClose} aria-label="Schließen">
                    <X size={20} />
                </button>
                {children}
            </div>
        </div>,
        document.body
    );
}
