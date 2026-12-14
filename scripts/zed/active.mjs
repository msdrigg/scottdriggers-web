import { DatabaseSync } from "node:sqlite";
import { homedir } from "node:os";
import { join, relative } from "node:path";
import { readdirSync, readFileSync, statSync } from "node:fs";
import matter from "gray-matter";
import { postFolder } from "../../src/lib/post-folder.cjs";

// Zed doesn't publish active-editor events to extensions. Only read the
// selected editor's path for this local worktree. Never read stored buffers.
export function selectedFile(
    root,
    dbFile = join(
        homedir(),
        "Library/Application Support/Zed/db/0-stable/db.sqlite",
    ),
) {
    const db = new DatabaseSync(dbFile, { readOnly: true });
    const query =
        db.prepare(`SELECT CAST(e.path AS TEXT) AS path FROM workspaces w
 JOIN panes p USING(workspace_id)
 JOIN items i USING(workspace_id,pane_id)
 LEFT JOIN editors e USING(workspace_id,item_id)
 WHERE w.paths=? AND w.remote_connection_id IS NULL AND i.active=1
 ORDER BY p.active DESC LIMIT 1`);
    return () => query.get(root)?.path;
}

function postRoute(folder, file) {
    const { data } = matter(readFileSync(file, "utf8"));
    const { slug } = postFolder(folder, data);
    return /^[a-z0-9][a-z0-9-]*$/.test(slug) ? "/blog/" + slug + "/" : "/";
}

function sourceFile(root, route) {
    if (!/^\/blog\/[a-z0-9][a-z0-9-]*\/$/.test(route)) return;
    const blog = join(root, "blog");
    // Resolve from disk on navigation so new drafts and slug edits work immediately.
    for (const folder of readdirSync(blog, { withFileTypes: true })) {
        if (!folder.isDirectory()) continue;
        const dir = join(blog, folder.name);
        try {
            const entries = readdirSync(dir, { withFileTypes: true });
            const name = ["index.md", "index.mdx"].find((name) =>
                entries.some((entry) => entry.isFile() && entry.name === name),
            );
            if (!name) continue;
            const file = join(dir, name);
            if (postRoute(folder.name, file) === route) return file;
        } catch {
            // A different post may be mid-save or have incomplete frontmatter.
        }
    }
}

export function syncPreview(root, show, open) {
    // Both sides report changes caused by the other. Ignore those echoes.
    let route, pendingEditor;
    return {
        get route() {
            return route ?? "/";
        },
        editor(path) {
            // Zed may report the opened tab after WebKit has already gone back.
            const echo = pendingEditor === path;
            pendingEditor = undefined;
            if (echo || route === path) return;
            route = path;
            show(path);
        },
        browser(path) {
            const next = path.endsWith("/") ? path : path + "/";
            if (route === next) return;
            route = next;
            const file = sourceFile(root, next);
            if (file) {
                pendingEditor = next;
                open(file);
            }
        },
    };
}

export function follow(root, selected, show) {
    let lastFile, lastChange, lastRoute;
    return () => {
        try {
            const file = selected();
            const match =
                file &&
                relative(root, file).match(/^blog\/([^/]+)\/index\.mdx?$/);
            const changed = match ? statSync(file).mtimeMs : 0;
            if (lastRoute && file === lastFile && changed === lastChange)
                return;
            const route = match ? postRoute(match[1], file) : "/";
            // Don't reset navigation or scroll position while writing or browsing.
            if (route !== lastRoute) show(route);
            lastFile = file;
            lastChange = changed;
            lastRoute = route;
        } catch {
            // Retry after a transient SQLite lock, partial frontmatter or atomic save.
        }
    };
}
