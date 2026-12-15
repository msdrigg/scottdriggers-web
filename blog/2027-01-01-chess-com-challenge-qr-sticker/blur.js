// Pillow approximates GaussianBlur with three extended box filters per axis.
// Its intermediate samples are bytes, and the weights use 24 fractional bits.
// Preserve both rounding steps so thresholding picks the same boundary pixels.
export function blur(mask, width, height, radius) {
    const f = Math.fround;
    const variance = f((radius * radius) / 3);
    const r = Math.floor((Math.sqrt(12 * variance + 1) - 1) / 2);
    const fraction = f(
        f((2 * r + 1) * f(r * (r + 1) - f(3 * variance))) /
            f(6 * f(variance - (r + 1) ** 2)),
    );
    const unit = 1 << 24;
    const weight = Math.floor(f(unit / f(2 * f(r + fraction) + 1)));
    const fringe = Math.floor((unit - (2 * r + 1) * weight) / 2);

    // Reuse a padded scanline for every pass. The two edge pixels extend
    // beyond the image, so the inner loop needs no bounds checks.
    const line = new Uint8Array(Math.max(width, height) + 2 * r + 2);
    function pass(start, length, stride) {
        for (let i = 0, p = start; i < length; i++, p += stride) {
            line[r + 1 + i] = mask[p];
        }
        line.fill(line[r + 1], 0, r + 1);
        line.fill(line[r + length], r + length + 1, length + 2 * r + 2);
        let sum = 0;
        for (let i = 1; i <= 2 * r + 1; i++) sum += line[i];
        for (let i = 0, p = start; i < length; i++, p += stride) {
            const next = line[i + 2 * r + 2];
            mask[p] =
                (sum * weight + (line[i] + next) * fringe + (1 << 23)) >>> 24;
            sum += next - line[i + 1];
        }
    }
    for (let y = 0; y < height; y++)
        for (let n = 0; n < 3; n++) pass(y * width, width, 1);
    for (let x = 0; x < width; x++)
        for (let n = 0; n < 3; n++) pass(x, height, width);
    return mask;
}
