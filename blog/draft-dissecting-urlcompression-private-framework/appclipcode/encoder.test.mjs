import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { createEncoder } from "./encoder.js";

// Apple's own AppClipCodeGenerator output, copied from swift-appclipcode's test fixtures.
const fixtures = new URL("./fixtures/", import.meta.url);
const encoder = createEncoder((name) =>
    readFileSync(new URL(`./${name}.data`, import.meta.url)),
);
const manifest = JSON.parse(readFileSync(new URL("manifest.json", fixtures)));

for (const { file, url, preset, type, logo } of manifest) {
    test(`${file}: ${url}`, async () => {
        const expected = readFileSync(new URL(file, fixtures), "utf8");
        assert.equal(
            await encoder.svg(url, { preset, logo: type, badge: logo }),
            expected,
        );
    });
}

test("rejects URLs Apple's generator refuses", async () => {
    for (const url of [
        "http://example.com",
        "https://user@example.com",
        "https://Example.com",
        "https://example.com:8080",
    ])
        await assert.rejects(
            encoder.svg(url),
            /AppClipCodeError|https|user|host|port/,
        );
    await assert.rejects(
        encoder.svg("https://example.com/" + "x".repeat(60)),
        /too large/,
    );
});
