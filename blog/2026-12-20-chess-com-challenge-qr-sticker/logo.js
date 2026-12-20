import { convertIndexedToRgb, decode } from "fast-png";
import { blur } from "./blur.js";

// Pillow resamples premultiplied RGBA in two passes, rounding to 8 bits
// between passes. Its Lanczos kernel uses 22 fractional bits per weight.
const unit = 1 << 22;
function sinc(x) {
    return x === 0 ? 1 : Math.sin(Math.PI * x) / (Math.PI * x);
}

function kernel(input, output) {
    const scale = input / output;
    const step = 1 / Math.max(1, scale);
    const radius = 3 * Math.max(1, scale);
    return Array.from({ length: output }, (_, i) => {
        const center = (i + 0.5) * scale;
        const start = Math.max(0, Math.floor(center - radius + 0.5));
        const end = Math.min(input, Math.floor(center + radius + 0.5));
        const weights = [];
        let sum = 0;
        for (let j = start; j < end; j++) {
            const x = (j - center + 0.5) * step;
            const w = x >= -3 && x < 3 ? sinc(x) * sinc(x / 3) : 0;
            weights.push(w);
            sum += w;
        }
        return {
            start,
            weights: weights.map(
                (w) => Math.sign(w) * Math.round(Math.abs(w / sum) * unit),
            ),
        };
    });
}

function byte(sum) {
    return Math.max(0, Math.min(255, sum >> 22));
}

// Transpose as we write, so both passes can sample contiguous rows.
function resizeRows(pixels, width, height, target) {
    const result = new Uint8Array(target * height * 4);
    const filters = kernel(width, target);
    for (let y = 0; y < height; y++) {
        for (let x = 0; x < target; x++) {
            const { start, weights } = filters[x];
            let offset = (y * width + start) * 4;
            let r = unit / 2,
                g = unit / 2,
                b = unit / 2,
                a = unit / 2;
            for (let j = 0; j < weights.length; j++, offset += 4) {
                const k = weights[j];
                r += k * pixels[offset];
                g += k * pixels[offset + 1];
                b += k * pixels[offset + 2];
                a += k * pixels[offset + 3];
            }
            const out = (x * height + y) * 4;
            result[out] = byte(r);
            result[out + 1] = byte(g);
            result[out + 2] = byte(b);
            result[out + 3] = byte(a);
        }
    }
    return result;
}

function resize(png, width, height) {
    const rgba = png.palette ? convertIndexedToRgb(png) : png.data;
    if (
        rgba.length !== png.width * png.height * 4 ||
        rgba.BYTES_PER_ELEMENT !== 1
    ) {
        throw new Error("Expected an 8-bit logo with transparency.");
    }
    if (png.width === width && png.height === height) return rgba;

    for (let i = 0; i < rgba.length; i += 4) {
        const alpha = rgba[i + 3];
        for (let c = i; c < i + 3; c++) {
            rgba[c] = Math.round((rgba[c] * alpha) / 255);
        }
    }
    const rows = resizeRows(rgba, png.width, png.height, width);
    const result = resizeRows(rows, png.height, width, height);
    for (let i = 0; i < result.length; i += 4) {
        const alpha = result[i + 3];
        if (alpha === 0 || alpha === 255) continue;
        for (let c = i; c < i + 3; c++) {
            result[c] = Math.min(255, Math.floor((result[c] * 255) / alpha));
        }
    }
    return result;
}

export function makeLogo(pngBytes, actualSize) {
    const png = decode(pngBytes);
    const w = Math.floor(actualSize * 0.47);
    const h = Math.floor((w * png.height) / png.width);
    const logo = resize(png, w, h);
    const border = Math.max(4, Math.floor(Math.max(w, h) * 0.025));
    const pad = border * 3;
    const width = w + 2 * pad;
    const height = h + 2 * pad;
    const data = new Uint8Array(width * height * 4);
    const mask = new Uint8Array(width * height);

    // Image.paste(source, position, source) multiplies *all* channels
    // by the mask, including alpha. The contour uses the resulting alpha.
    for (let y = 0; y < h; y++) {
        for (let x = 0; x < w; x++) {
            const src = (y * w + x) * 4;
            const dst = (y + pad) * width + x + pad;
            const alpha = logo[src + 3];
            for (let c = 0; c < 4; c++) {
                data[dst * 4 + c] = Math.round((logo[src + c] * alpha) / 255);
            }
            if (data[dst * 4 + 3] > 20) mask[dst] = 255;
        }
    }

    const contour = blur(mask, width, height, Math.floor(border * 1.2));
    const cream = [240, 238, 225, 255];
    for (let i = 0; i < contour.length; i++) {
        const offset = i * 4;
        const alpha = data[offset + 3];
        const background = contour[i] > 18 ? 255 - alpha : 0;
        for (let c = 0; c < 4; c++) {
            data[offset + c] = Math.round(
                (data[offset + c] * alpha + cream[c] * background) / 255,
            );
        }
    }
    return { width, height, data };
}
