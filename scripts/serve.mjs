import { readFileSync } from "node:fs";
import { createServer } from "node:http";
import handler from "serve-handler";

const port = Number(process.env.PORT || 3000);
const redirects = new Map(
    readFileSync("out/_redirects", "utf8")
        .split("\n")
        .filter(Boolean)
        .map((rule) => rule.split(" ")),
);
createServer((req, res) => {
    const target = redirects.get(req.url.split("?")[0]);
    if (target) {
        res.writeHead(301, { Location: target });
        return res.end();
    }
    return handler(req, res, { public: "out", trailingSlash: true });
}).listen(port, "127.0.0.1", () => console.log(`http://127.0.0.1:${port}`));
