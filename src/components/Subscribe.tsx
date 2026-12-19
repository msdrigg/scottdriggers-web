"use client";

import { useState, type FormEvent } from "react";

// Posts to the scottdriggers-newsletter Worker (newsletter/), which is routed
// at scottdriggers.com/newsletter/*. Without JS the form posts directly and
// the Worker answers with a page.
const endpoint =
    process.env.NODE_ENV === "development"
        ? "https://scottdriggers.com/newsletter/subscribe"
        : "/newsletter/subscribe";

type State =
    | { kind: "idle" }
    | { kind: "sending" }
    | { kind: "done" | "error"; message: string };

export default function Subscribe() {
    const [state, setState] = useState<State>({ kind: "idle" });

    async function submit(event: FormEvent<HTMLFormElement>) {
        event.preventDefault();
        setState({ kind: "sending" });
        try {
            const response = await fetch(endpoint, {
                method: "POST",
                headers: { Accept: "application/json" },
                body: new FormData(event.currentTarget),
            });
            const data = (await response.json()) as { ok: boolean; message: string };
            setState({ kind: data.ok ? "done" : "error", message: data.message });
        } catch {
            setState({ kind: "error", message: "Couldn't reach the server. Please try again." });
        }
    }

    return (
        <section className="subscribe">
            <h2>Subscribe to get new posts.</h2>
            {state.kind === "done" ? (
                <p role="status">{state.message}</p>
            ) : (
                <form method="post" action={endpoint} onSubmit={submit}>
                    <input
                        type="email"
                        name="email"
                        required
                        autoComplete="email"
                        placeholder="you@example.com"
                        aria-label="Email address"
                    />
                    {/* Honeypot for bots; hidden from people and screen readers. */}
                    <input
                        type="text"
                        name="website"
                        tabIndex={-1}
                        autoComplete="off"
                        aria-hidden="true"
                        className="subscribeTrap"
                    />
                    <button type="submit" disabled={state.kind === "sending"}>
                        {state.kind === "sending" ? "Subscribing…" : "Subscribe"}
                    </button>
                </form>
            )}
            {state.kind === "error" && <p role="alert">{state.message}</p>}
            <small>
                No spam, just new posts. Unsubscribe anytime. Prefer feeds?{" "}
                <a href="/blog/rss.xml">RSS</a>
            </small>
        </section>
    );
}
