"use client";
import { useEffect, useId, useState } from "react";

export default function Diagram({ source }: { source: string }) {
    const id = useId().replace(/[^a-z0-9]/gi, "");
    const [svg, setSvg] = useState("");
    useEffect(() => {
        let active = true;
        async function render() {
            const { default: mermaid } = await import("mermaid");
            if (!active) return;
            mermaid.initialize({
                startOnLoad: false,
                theme: "dark",
            });
            const result = await mermaid.render("diagram" + id, source);
            if (active) setSvg(result.svg);
        }
        render().catch(console.error);
        return () => {
            active = false;
        };
    }, [id, source]);
    return svg ? (
        <div dangerouslySetInnerHTML={{ __html: svg }} />
    ) : (
        <pre>{source}</pre>
    );
}
