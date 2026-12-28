"use client";

import { type ReactNode, useEffect, useRef } from "react";

/** Opens an app link on load, and stays as a link in case that is blocked. */
export default function AutoClicker({
    href,
    preserveQueryParams,
    children,
}: {
    href: string;
    preserveQueryParams?: boolean;
    children: ReactNode;
}) {
    const link = useRef<HTMLAnchorElement>(null);
    useEffect(() => {
        const anchor = link.current!;
        anchor.href =
            href + (preserveQueryParams ? window.location.search : "");
        const timer = setTimeout(() => anchor.click(), 200);
        return () => clearTimeout(timer);
    }, [href, preserveQueryParams]);
    return (
        <a ref={link} href={href}>
            {children}
        </a>
    );
}
