"use client";

import { type ReactNode, useEffect, useRef } from "react";

/** A details element that closes on Escape or a press outside it. */
export default function Dropdown({
    className,
    children,
}: {
    className?: string;
    children: ReactNode;
}) {
    const details = useRef<HTMLDetailsElement>(null);
    useEffect(() => {
        const menu = details.current!;
        const onPointerDown = (event: PointerEvent) => {
            if (!menu.contains(event.target as Node)) menu.open = false;
        };
        const onKeyDown = (event: KeyboardEvent) => {
            if (event.key !== "Escape" || !menu.open) return;
            // Closing hides a focused link, which would drop keyboard focus.
            if (menu.contains(document.activeElement))
                menu.querySelector("summary")?.focus();
            menu.open = false;
        };
        document.addEventListener("pointerdown", onPointerDown);
        document.addEventListener("keydown", onKeyDown);
        return () => {
            document.removeEventListener("pointerdown", onPointerDown);
            document.removeEventListener("keydown", onKeyDown);
        };
    }, []);
    return (
        <details ref={details} className={className}>
            {children}
        </details>
    );
}
