import { execFileSync } from "node:child_process";
import { existsSync, renameSync, rmSync } from "node:fs";
import { join } from "node:path";
import { downloaded, localDocs } from "../src/lib/roam/docs-dir.mjs";

const repo = "https://github.com/msdrigg/roam.git";
const ref = process.env.ROAM_REF || "main";
const paths = ["/docs/pages/", "/docs/img/", "/docs/labels.json"];

const local = localDocs();
if (local) {
    console.error("Roam docs: using", local);
} else {
    // Clone beside the old copy and swap, so a failed download leaves it intact.
    const next = downloaded + ".next";
    const git = (...args) =>
        execFileSync("git", args, {
            stdio: "inherit",
            env: { ...process.env, GIT_TERMINAL_PROMPT: "0" },
        });
    rmSync(next, { recursive: true, force: true });
    try {
        git(
            "clone",
            "--quiet",
            "--depth=1",
            "--filter=blob:none",
            "--no-checkout",
            "--branch",
            ref,
            repo,
            next,
        );
        git("-C", next, "sparse-checkout", "set", "--no-cone", ...paths);
        git("-C", next, "checkout", "--quiet");
        rmSync(downloaded, { recursive: true, force: true });
        renameSync(next, downloaded);
    } catch (error) {
        rmSync(next, { recursive: true, force: true });
        if (process.env.CI || !existsSync(join(downloaded, "docs")))
            throw error;
        console.warn("Roam docs: download failed, using the previous copy");
    }
    const commit = execFileSync("git", [
        "-C",
        downloaded,
        "rev-parse",
        "--short",
        "HEAD",
    ]);
    console.error(
        "Roam docs: using",
        `${repo} at ${String(commit).trim()}`,
    );
}
