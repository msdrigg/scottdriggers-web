import { existsSync } from "node:fs";
import { resolve } from "node:path";

export const downloaded = resolve(".roam");

const hasPages = (docs) => existsSync(resolve(docs, "pages/en/index.md"));

/**
 * Roam's docs on this machine, if there are any. A checkout of msdrigg/roam
 * beside this one wins, so edits there show up here at once.
 *
 * ROAM_DOCS overrides that with another docs directory, or with "remote" to
 * build what Cloudflare builds.
 */
export function localDocs() {
    const choice = process.env.ROAM_DOCS;
    if (choice === "remote") return;
    if (choice) {
        if (!hasPages(choice)) throw Error("No Roam docs in " + choice);
        return resolve(choice);
    }
    const sibling = resolve("../roam/docs");
    if (hasPages(sibling)) return sibling;
}

export const docsDir = () => localDocs() ?? resolve(downloaded, "docs");
