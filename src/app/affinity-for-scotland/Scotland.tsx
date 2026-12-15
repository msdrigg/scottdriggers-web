"use client";

import Link from "next/link";
import dynamic from "next/dynamic";
import { notFound } from "next/navigation";
import { useEffect, useState } from "react";

const Content = dynamic(() => import("./content.md"));

// Every domain serves the same static export. Wait for the browser's hostname.
function useIsMrScot() {
    const [isMrScot, setIsMrScot] = useState<boolean | null>(null);
    useEffect(() => {
        setIsMrScot(window.location.hostname === "mr.scot");
    }, []);
    return isMrScot;
}

export function ScotlandLink() {
    return useIsMrScot() ? (
        <Link href="/affinity-for-scotland/">Affinity for Scotland →</Link>
    ) : null;
}

export function ScotlandArticle() {
    const isMrScot = useIsMrScot();
    if (isMrScot === null) return null;
    if (!isMrScot) notFound();

    return (
        <article className="prose">
            <title>Affinity for Scotland · Scott Driggers</title>
            <Content />
        </article>
    );
}
