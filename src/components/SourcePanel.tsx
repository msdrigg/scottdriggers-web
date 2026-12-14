"use client";
import { useState, useRef, useEffect } from "react";
import styles from "./SourcePanel.module.css";

type SourceFile = { name: string; html: string };

export default function SourcePanel({ slug }: { slug: string }) {
    const [open, setOpen] = useState(false);
    const [files, setFiles] = useState<SourceFile[]>([]);
    const [index, setIndex] = useState(0);
    const [failed, setFailed] = useState(false);
    const [feedback, setFeedback] = useState("");
    const panel = useRef<HTMLElement>(null);
    const code = useRef<HTMLDivElement>(null);
    const file = files[index];

    useEffect(() => {
        if (!open || file) return;
        const controller = new AbortController();
        async function load() {
            const res = await fetch(`/source/${slug}/files.json`, {
                signal: controller.signal,
            });
            if (!res.ok) throw Error("Source unavailable");
            const data = await res.json();
            if (!controller.signal.aborted) setFiles(data);
        }
        load().catch(() => {
            if (!controller.signal.aborted) setFailed(true);
        });
        return () => controller.abort();
    }, [open, file, slug]);
    useEffect(() => {
        if (!feedback) return;
        const timeout = setTimeout(() => setFeedback(""), 2000);
        return () => clearTimeout(timeout);
    }, [feedback]);

    function returnToHeader() {
        if (panel.current && panel.current.getBoundingClientRect().top < 0)
            panel.current.scrollIntoView({ block: "start" });
    }
    async function copy() {
        const element = code.current?.querySelector("code");
        if (!element) return;
        try {
            await navigator.clipboard.writeText(element.textContent);
            setFeedback("Copied");
        } catch {
            const selection = window.getSelection();
            selection?.selectAllChildren(element);
            setFeedback("Selected");
        }
    }
    return (
        <section
            id="source-code"
            ref={panel}
            className={styles.panel}
            aria-label="Source code"
        >
            <div className={styles.header}>
                <button
                    type="button"
                    aria-expanded={open}
                    aria-controls="demo-source"
                    onClick={() => {
                        if (open) returnToHeader();
                        setOpen(!open);
                        setFailed(false);
                        setFeedback("");
                    }}
                >
                    <svg
                        viewBox="0 0 16 16"
                        width="16"
                        height="16"
                        aria-hidden="true"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="1.6"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                    >
                        <path d={open ? "M3 10l5-5 5 5" : "M3 6l5 5 5-5"} />
                    </svg>
                    {open ? "Collapse" : "View source"}
                </button>
                {open && file && (
                    <>
                        <select
                            value={index}
                            aria-label="Source file"
                            onChange={(e) => {
                                returnToHeader();
                                setIndex(Number(e.target.value));
                                setFeedback("");
                            }}
                        >
                            {files.map((f, i) => (
                                <option key={f.name} value={i}>
                                    {f.name}
                                </option>
                            ))}
                        </select>
                        <button type="button" aria-live="polite" onClick={copy}>
                            {feedback || "Copy"}
                        </button>
                    </>
                )}
            </div>
            <div id="demo-source" hidden={!open}>
                {open &&
                    (file ? (
                        <div
                            key={file.name}
                            ref={code}
                            className={styles.code}
                            dangerouslySetInnerHTML={{ __html: file.html }}
                        />
                    ) : (
                        <p role="status">
                            {failed
                                ? "Couldn’t load the source. Close and reopen to retry."
                                : "Loading source…"}
                        </p>
                    ))}
            </div>
        </section>
    );
}
