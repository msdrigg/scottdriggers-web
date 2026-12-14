// Zed can kill the MCP process without giving it a chance to run stop().
// Its private pipe closes even then. Let the Next CLI shut down its worker.
process.stdin.on("end", () => process.kill(process.pid, "SIGTERM"));
process.stdin.resume();
process.argv[1] = require.resolve("next/dist/bin/next");
require("next/dist/bin/next");
