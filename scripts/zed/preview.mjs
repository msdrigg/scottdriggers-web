import { spawn, execFile, execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, statSync } from "node:fs";
import { createInterface } from "node:readline";
import { fileURLToPath } from "node:url";
import "../fetch-roam.mjs";

const root = fileURLToPath(new URL("../../", import.meta.url)).replace(
    /\/$/,
    "",
);
process.chdir(root);
const channel =
    "com.scottdriggers.preview." +
    createHash("sha256").update(root).digest("hex").slice(0, 12);
const executable = "node_modules/.cache/site-preview";
const source = "scripts/zed/Preview.swift";
const port = 3137;
const base = "http://127.0.0.1:" + port;
let server, window, preview, timer;

function compile() {
    if (
        !existsSync(executable) ||
        statSync(source).mtimeMs > statSync(executable).mtimeMs
    ) {
        mkdirSync("node_modules/.cache", { recursive: true });
        execFileSync("swiftc", [source, "-o", executable], {
            stdio: "inherit",
        });
    }
}

function stop(code = 0) {
    clearInterval(timer);
    window?.stdin.end();
    if (server?.pid && server.exitCode === null) {
        try {
            process.kill(-server.pid, "SIGTERM");
        } catch {}
    }
    process.exit(code);
}
for (const signal of ["SIGINT", "SIGTERM", "SIGHUP"])
    process.on(signal, () => stop());

async function start() {
    if (server) return;
    server = spawn(
        process.execPath,
        [
            "scripts/zed/next.cjs",
            "dev",
            "--webpack",
            "--hostname",
            "127.0.0.1",
            "--port",
            String(port),
        ],
        {
            detached: true,
            stdio: ["pipe", 2, 2],
        },
    );
    server.on("exit", (code) => stop(code ?? 1));
    compile();
    for (let attempt = 0; attempt < 120; attempt++) {
        try {
            const response = await fetch(base + "/", {
                signal: AbortSignal.timeout(3000),
            });
            await response.body?.cancel();
            if (response.ok) break;
        } catch {}
        if (attempt === 119) throw Error("Preview server did not start");
        await new Promise((resolve) => setTimeout(resolve, 250));
    }
    window = spawn(executable, [channel, base], { stdio: ["pipe", "pipe", 2] });
    window.on("exit", () => stop());
    window.stdin.on("error", () => stop(1));
    // Keep SQLite and frontmatter loading out of the MCP handshake.
    const { follow, selectedFile, syncPreview } = await import("./active.mjs");
    const cli = "/Applications/Zed.app/Contents/MacOS/cli";
    preview = syncPreview(
        root,
        (path) => window.stdin.write(path + "\n"),
        (file) => {
            execFile(
                existsSync(cli) ? cli : "zed",
                ["--existing", file],
                (error) => {
                    if (error)
                        console.error("Could not open post in Zed", error);
                },
            );
        },
    );
    createInterface({ input: window.stdout }).on("line", (path) => {
        try {
            preview.browser(path);
        } catch (error) {
            console.error("Could not resolve preview post", error);
        }
    });
    try {
        const tick = follow(root, selectedFile(root), preview.editor);
        tick();
        timer = setInterval(tick, 550);
    } catch (error) {
        console.error("Zed editor tracking unavailable", error);
        preview.editor("/");
    }
}

// Project context servers communicate via JSON-RPC over stdio. Keep logs on
// stderr and stop the processes we launched when the project closes its pipe.
function serve() {
    const lines = createInterface({ input: process.stdin });
    lines.on("close", () => stop());
    lines.on("line", (line) => {
        let msg;
        try {
            msg = JSON.parse(line);
        } catch {
            return;
        }
        const { method, id, params } = msg;
        if (method === "notifications/initialized") {
            start().catch(fail);
            return;
        }
        if (id == null) return;
        let result, error;
        if (method === "initialize")
            result = {
                protocolVersion: params.protocolVersion,
                capabilities: { tools: {} },
                serverInfo: { name: "site-preview", version: "1.0.0" },
            };
        else if (method === "ping") result = {};
        else if (method === "tools/list")
            result = {
                tools: [
                    {
                        name: "site_preview_url",
                        description:
                            "Local preview URL for the selected blog post or homepage.",
                        inputSchema: {
                            type: "object",
                            properties: {},
                            additionalProperties: false,
                        },
                    },
                ],
            };
        else if (method === "tools/call" && params.name === "site_preview_url")
            result = {
                content: [
                    { type: "text", text: base + (preview?.route ?? "/") },
                ],
            };
        else error = { code: -32601, message: "Method not found" };
        console.log(JSON.stringify({ jsonrpc: "2.0", id, result, error }));
    });
}
function fail(error) {
    console.error(error);
    stop(1);
}
if (process.platform !== "darwin") process.exit(0);
switch (process.argv[2]) {
    case "toggle":
        compile();
        execFileSync(executable, [channel, "toggle"]);
        break;
    case "mcp":
        serve();
        break;
    default:
        start().catch(fail);
}
