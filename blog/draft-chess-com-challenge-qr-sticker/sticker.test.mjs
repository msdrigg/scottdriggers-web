import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import test from "node:test";
import { decode } from "fast-png";
import { sticker } from "./sticker.js";

const logo = readFileSync(new URL("./chess-com-logo.png", import.meta.url));

// Hash the decoded RGBA bytes of the scan-verified reference stickers.
// This allows PNG encoders to change compression without changing the artwork.
for (const [link, expected] of [
    [
        "https://www.chess.com/member/thecasualwaffle",
        "97c85819ef4b24e63b6a4926b1aa267666f8ad80a65bd1715ea38b801380ff63",
    ],
    [
        "https://link.chess.com/play/HKogb8",
        "1046a048f08757e6eb7443ecc9ca841d4370b58c6df3628ff26fccc102ded5c6",
    ],
]) {
    test(`sticker pixels for ${link}`, async () => {
        const image = decode(await sticker(link, logo).bytes());
        assert.deepEqual([image.width, image.height, image.channels], [8192, 8192, 4]);
        assert.equal(createHash("sha256").update(image.data).digest("hex"), expected);
    });
}
