import { readFileSync, readdirSync, writeFileSync } from "node:fs";
import { createHash } from "node:crypto";

export default {
  plugins: [
    {
      name: "offline-shell",
      apply: "build",
      closeBundle() {
        const assets = [
          "/",
          ...readdirSync("dist/assets").map((file) => "/assets/" + file),
        ];
        const version = createHash("sha256")
          .update(JSON.stringify(assets))
          .digest("hex")
          .slice(0, 16);
        const worker = readFileSync("offline.js", "utf8")
          .replace("BUILD_ID", version)
          .replace("SHELL_FILES", JSON.stringify(assets));
        writeFileSync("dist/offline.js", worker);
      },
    },
  ],
};
