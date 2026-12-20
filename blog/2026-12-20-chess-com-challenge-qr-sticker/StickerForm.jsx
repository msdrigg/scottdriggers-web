"use client";

import { useEffect, useRef, useState } from "react";
import logo from "./chess-com-logo.png";
import styles from "./sticker.module.css";

function validLink(link) {
    try {
        const url = new URL(link);
        return (
            url.protocol === "https:" &&
            !url.username &&
            !url.password &&
            !url.port &&
            (url.hostname === "chess.com" ||
                url.hostname.endsWith(".chess.com")) &&
            url.pathname !== "/" &&
            new TextEncoder().encode(link).length <= 1200
        );
    } catch {
        return false;
    }
}

export default function StickerForm() {
    const input = useRef(null);
    const worker = useRef(null);
    const [busy, setBusy] = useState(false);
    const [message, setMessage] = useState("");
    const [download, setDownload] = useState("");
    useEffect(() => () => worker.current?.terminate(), []);
    useEffect(
        () => () => {
            if (download) URL.revokeObjectURL(download);
        },
        [download],
    );

    function reset() {
        setMessage("");
        setDownload("");
    }
    async function paste() {
        reset();
        try {
            input.current.value = (await navigator.clipboard.readText()).trim();
        } catch {
            setMessage("Paste your link directly into the field.");
        }
        input.current.focus();
    }
    function generate(event) {
        event.preventDefault();
        if (busy) return;
        reset();
        const link = input.current.value.trim();
        if (!validLink(link)) {
            setMessage("Enter an HTTPS Chess.com profile or challenge link.");
            input.current.focus();
            return;
        }
        function finish(blob) {
            worker.current?.terminate();
            worker.current = null;
            setBusy(false);
            if (!blob) {
                setMessage(
                    "Couldn’t generate the sticker. Check your connection and try again.",
                );
                return;
            }
            const url = URL.createObjectURL(blob);
            setDownload(url);
            const anchor = document.createElement("a");
            anchor.href = url;
            anchor.download = "chess-challenge.png";
            anchor.click();
        }
        setBusy(true);
        try {
            const engine = new Worker(
                new URL("./sticker.worker.js", import.meta.url),
            );
            worker.current = engine;
            engine.onmessage = (event) => finish(event.data);
            engine.onerror = () => finish(null);
            engine.postMessage({ link, logo: logo.src });
        } catch {
            finish(null);
        }
    }
    return (
        <form onSubmit={generate} className={styles.form}>
            <label htmlFor="chess-url">
                Chess.com profile or challenge link
            </label>
            <div className={styles.controls}>
                <div className={styles.field}>
                    <input
                        id="chess-url"
                        inputMode="url"
                        ref={input}
                        disabled={busy}
                        autoComplete="off"
                        spellCheck={false}
                        placeholder="https://www.chess.com/member/…"
                        onChange={reset}
                        aria-describedby="sticker-status"
                    />
                    <button type="button" onClick={paste} disabled={busy}>
                        Paste
                    </button>
                </div>
                <button className={styles.submit} disabled={busy}>
                    {busy ? "Rendering…" : "Download PNG"}
                </button>
            </div>
            <div id="sticker-status" role="status">
                {message ||
                    (busy ? (
                        "Drawing your sticker in this browser…"
                    ) : download ? (
                        <a href={download} download="chess-challenge.png">
                            Download again
                        </a>
                    ) : (
                        "8,192 × 8,192 pixels · Your link stays in this browser."
                    ))}
            </div>
        </form>
    );
}
