"use client";

import { useEffect, useState } from "react";

export function AuthorLinks({ folder }: { folder?: string }) {
    const [enabled, setEnabled] = useState(false);
    useEffect(() => {
        const author = new URLSearchParams(location.search).get("author");
        if (author === "1" || author === "0")
            localStorage.setItem("blog-author", author);
        setEnabled(localStorage.getItem("blog-author") === "1");
    }, []);
    if (!enabled) return null;
    const editor = "https://edit.scottdriggers.com/";
    return folder ? (
        <a href={editor + "?post=" + encodeURIComponent(folder)}>Edit</a>
    ) : (
        <div className="more">
            <a href={editor + "?new"}>+ New post</a>
            <a href={editor}>All drafts</a>
            <button
                onClick={() => {
                    localStorage.removeItem("blog-author");
                    history.replaceState(null, "", location.pathname);
                    setEnabled(false);
                }}
            >
                Hide controls
            </button>
        </div>
    );
}
