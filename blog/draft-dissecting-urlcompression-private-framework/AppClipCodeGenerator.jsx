"use client";

import { useEffect, useRef, useState } from "react";
import { createEncoder, PRESETS } from "./appclipcode/encoder.js";
import styles from "./generator.module.css";

// The frequency tries are ~1.7 MB together, so they load on demand.
const DATA = {
    h: new URL("./appclipcode/h.data", import.meta.url),
    spq: new URL("./appclipcode/spq.data", import.meta.url),
    cpq: new URL("./appclipcode/cpq.data", import.meta.url),
};
let encoder;
const getEncoder = () =>
    (encoder ??= createEncoder(async (name) => {
        const response = await fetch(DATA[name]);
        if (!response.ok) throw new Error(`Couldn’t load ${name}.data`);
        return new Uint8Array(await response.arrayBuffer());
    }));

function save(blob, name) {
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = name;
    anchor.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
}

async function savePNG(svg, name) {
    // The SVG only has a viewBox (900 × 1100 with the badge, 900 × 900 without), so
    // give it an explicit size before rasterizing.
    const [, , w, h] = svg
        .match(/viewBox="([^"]+)"/)[1]
        .split(" ")
        .map(Number);
    const width = 2048,
        height = Math.round((h / w) * width);
    const sized = svg.replace(
        "<svg ",
        `<svg width="${width}" height="${height}" `,
    );
    const url = URL.createObjectURL(
        new Blob([sized], { type: "image/svg+xml" }),
    );
    try {
        const image = new Image();
        image.src = url;
        await image.decode();
        const canvas = document.createElement("canvas");
        canvas.width = width;
        canvas.height = height;
        canvas.getContext("2d").drawImage(image, 0, 0, width, height);
        canvas.toBlob((blob) => blob && save(blob, name), "image/png");
    } finally {
        URL.revokeObjectURL(url);
    }
}

export default function AppClipCodeGenerator() {
    const [url, setURL] = useState(
        "https://appclip.apple.com/id?p=com.example.clip",
    );
    const [preset, setPreset] = useState(1);
    const [logo, setLogo] = useState("cam");
    const [badge, setBadge] = useState(true);
    const [result, setResult] = useState(null);
    const [error, setError] = useState("");
    const request = useRef(0);

    useEffect(() => {
        const id = ++request.current;
        const timer = setTimeout(async () => {
            try {
                const enc = getEncoder();
                const options = {
                    preset,
                    logo,
                    badge: badge ? "badge" : "none",
                };
                const [code, svg] = await Promise.all([
                    enc.encode(url.trim()),
                    enc.svg(url.trim(), options),
                ]);
                if (id !== request.current) return;
                setResult({ code, svg });
                setError("");
            } catch (e) {
                if (id !== request.current) return;
                setError(e.message);
            }
        }, 150);
        return () => clearTimeout(timer);
    }, [url, preset, logo, badge]);

    const preview = result && (
        <div
            className={styles.preview}
            style={error ? { opacity: 0.3 } : undefined}
            dangerouslySetInnerHTML={{
                __html: result.svg.replace(/^<\?xml[^>]*>\s*/, ""),
            }}
        />
    );
    const filename = "app-clip-code";

    return (
        <div className={styles.generator}>
            <label htmlFor="appclip-url">App Clip URL</label>
            <input
                id="appclip-url"
                className={styles.url}
                inputMode="url"
                autoComplete="off"
                spellCheck={false}
                value={url}
                onChange={(e) => setURL(e.target.value)}
                aria-describedby="appclip-status"
            />
            <div className={styles.options}>
                <fieldset className={styles.swatches}>
                    <legend>Colors</legend>
                    {PRESETS.map(([fg, bg, third], i) => (
                        <button
                            key={i}
                            type="button"
                            aria-label={`Color preset ${i}`}
                            aria-pressed={preset === i}
                            onClick={() => setPreset(i)}
                            style={{
                                background: `conic-gradient(${fg} 0 50%, ${third} 0 75%, ${fg} 0)`,
                                borderColor: bg,
                                boxShadow: `0 0 0 ${preset === i ? 3 : 1}px ${preset === i ? "var(--blue)" : "var(--line)"}`,
                            }}
                        />
                    ))}
                </fieldset>
                <label>
                    Center{" "}
                    <select
                        value={logo}
                        onChange={(e) => setLogo(e.target.value)}
                    >
                        <option value="cam">Camera</option>
                        <option value="nfc">NFC</option>
                    </select>
                </label>
                <label>
                    <input
                        type="checkbox"
                        checked={badge}
                        onChange={(e) => setBadge(e.target.checked)}
                    />{" "}
                    App Clip badge
                </label>
            </div>
            <div
                id="appclip-status"
                role="status"
                className={error ? styles.error : styles.status}
            >
                {error ||
                    (result
                        ? `${result.code.bits.length} of 128 bits · ${result.code.url}`
                        : "Loading URLCompression’s frequency tables…")}
            </div>
            {preview}
            <div className={styles.actions}>
                <button
                    type="button"
                    disabled={!result || !!error}
                    onClick={() =>
                        save(
                            new Blob([result.svg], { type: "image/svg+xml" }),
                            `${filename}.svg`,
                        )
                    }
                >
                    Download SVG
                </button>
                <button
                    type="button"
                    disabled={!result || !!error}
                    onClick={() => savePNG(result.svg, `${filename}.png`)}
                >
                    Download PNG
                </button>
            </div>
        </div>
    );
}
