import { create } from "qrcode/lib/core/qrcode.js";
import {
    applyMask,
    getPenaltyN1,
    getPenaltyN2,
    getPenaltyN3,
} from "qrcode/lib/core/mask-pattern.js";

// Split out runs of at least 20 compact characters. The numeric pass
// runs first, then it looks for alphanumeric runs in the remaining text.
function segmentsFor(text) {
    if (new TextEncoder().encode(text).length <= 20) return [text];
    const segments = [];
    text.split(/(\d{20,})/).forEach((part, index) => {
        if (index % 2) {
            segments.push({ data: part, mode: "numeric" });
            return;
        }
        part.split(/([A-Z0-9 $%*+./:-]{20,})/).forEach((data, i) => {
            if (data)
                segments.push({ data, mode: i % 2 ? "alphanumeric" : "byte" });
        });
    });
    return segments;
}

// Evaluate masks with the format, version and fixed dark module
// left blank. Keep timing modules (row/column 6) in the score.
function bestMask({ modules, version }) {
    const n = modules.size;
    function clearPair(row, column) {
        modules.set(row, column, false);
        modules.set(column, row, false);
    }
    for (let i = 0; i <= 8; i++) {
        if (i !== 6) clearPair(8, i);
    }
    for (let i = n - 8; i < n; i++) clearPair(8, i);
    if (version >= 7) {
        for (let i = 0; i < 6; i++) {
            for (let j = n - 11; j < n - 8; j++) clearPair(i, j);
        }
    }

    let best = 0;
    let lowest = Infinity;
    applyMask(0, modules); // Undo the initial XOR mask.
    for (let mask = 0; mask < 8; mask++) {
        applyMask(mask, modules);
        const dark = modules.data.reduce((sum, bit) => sum + bit, 0);
        // Round the absolute deviation down.
        const balance = Math.floor(Math.abs((dark / (n * n)) * 100 - 50) / 5);
        const score =
            getPenaltyN1(modules) +
            getPenaltyN2(modules) +
            getPenaltyN3(modules) +
            10 * balance;
        if (score < lowest) {
            lowest = score;
            best = mask;
        }
        applyMask(mask, modules);
    }
    return best;
}

export function matrixFor(text) {
    const segments = segmentsFor(text);
    const encode = (maskPattern) =>
        create(segments, { errorCorrectionLevel: "H", maskPattern });
    const { modules } = encode(bestMask(encode(0)));
    const border = 4;
    const size = modules.size + 2 * border;
    return Array.from({ length: size }, (_, row) => {
        const line = Array(size).fill(false);
        if (row >= border && row < size - border) {
            for (let col = 0; col < modules.size; col++) {
                line[col + border] = !!modules.get(row - border, col);
            }
        }
        return line;
    });
}
