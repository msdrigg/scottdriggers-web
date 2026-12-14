import { blur } from "./blur.js";
import { makeLogo } from "./logo.js";
import { matrixFor } from "./qr.js";
import { encodeSquare } from "./png.js";

const size = 8192;
const cream = [240, 238, 225],
    green = [118, 150, 86];

// For each scanline, follow the integer circle perimeter by taking the
// adjacent lattice point closest to x² + y² = r², as in Pillow's ellipse.
function cornerInsets(r) {
    const inset = new Uint16Array(r + 1).fill(r);
    let x = r,
        y = 0;
    const error = (x, y) => Math.abs(x * x + y * y - r * r);
    while (true) {
        inset[r - y] = Math.min(inset[r - y], r - x);
        if (y === r) break;
        const up = error(x, y + 1),
            diagonal = error(x - 1, y + 1),
            left = error(x - 1, y);
        if (up <= diagonal && up <= left) y++;
        else {
            x--;
            if (diagonal <= left) y++;
        }
    }
    return inset;
}
function square(mask, width, x, y, side, radius, value) {
    const inset = cornerInsets(radius);
    for (let i = 0; i <= side; i++) {
        const dx = inset[Math.min(i, side - i)] || 0;
        const start = (y + i) * width + x;
        mask.fill(value, start + dx, start + side + 1 - dx);
    }
}

function roundedMask(matrix, width, ms) {
    const mask = new Uint8Array(width * width);
    for (const [row, line] of matrix.entries()) {
        for (let col = 0; col < line.length; col++) {
            if (line[col]) square(mask, width, col * ms, row * ms, ms, 0, 255);
        }
    }
    blur(mask, width, width, Math.floor(ms * 0.18));
    const near = 4 * ms,
        far = width - 11 * ms;
    for (const [x, y] of [
        [near, near],
        [near, far],
        [far, near],
    ]) {
        square(mask, width, x, y, 7 * ms, 0, 0);
        square(mask, width, x, y, 7 * ms, Math.floor(ms * 0.75), 255);
        square(mask, width, x + ms, y + ms, 5 * ms, Math.floor(ms * 0.55), 0);
        square(
            mask,
            width,
            x + 2 * ms,
            y + 2 * ms,
            3 * ms,
            Math.floor(ms * 0.4),
            255,
        );
    }
    return mask;
}

export function sticker(text, pngBytes) {
    const matrix = matrixFor(text);
    const ms = Math.floor(size / matrix.length);
    const width = matrix.length * ms;
    const offset = Math.floor((size - width) / 2);
    const mask = roundedMask(matrix, width, ms);
    const logo = makeLogo(pngBytes, width);
    const left = Math.floor((width - logo.width) / 2),
        top = Math.floor((width - logo.height) / 2);
    const corners = cornerInsets(Math.floor(width * 0.04));
    return encodeSquare(size, (row, rgba) => {
        const y = row - offset;
        if (y < 0 || y >= width) return;
        const inset = corners[Math.min(y, width - y - 1)] || 0;
        for (let x = inset; x < width - inset; x++) {
            const color = mask[y * width + x] > 128 ? green : cream;
            const dst = (x + offset) * 4;
            rgba[dst] = color[0];
            rgba[dst + 1] = color[1];
            rgba[dst + 2] = color[2];
            rgba[dst + 3] = 255;
        }
        if (y < top || y >= top + logo.height) return;
        for (let x = 0; x < logo.width; x++) {
            const src = ((y - top) * logo.width + x) * 4;
            const alpha = logo.data[src + 3];
            if (!alpha) continue;
            const dst = (x + left + offset) * 4;
            for (let c = 0; c < 3; c++) {
                rgba[dst + c] = Math.round(
                    (logo.data[src + c] * alpha +
                        rgba[dst + c] * (255 - alpha)) /
                        255,
                );
            }
        }
    });
}
