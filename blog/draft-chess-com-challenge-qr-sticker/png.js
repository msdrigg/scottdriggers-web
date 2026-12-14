import { Zlib } from "fflate";

// Stream groups of scanlines so the worker never allocates an 8192² RGBA
// canvas or a second 256 MiB copy of the uncompressed PNG.
function chunk(type, bytes) {
    const block = new Uint8Array(bytes.length + 12);
    const view = new DataView(block.buffer);
    view.setUint32(0, bytes.length);
    block.set(new TextEncoder().encode(type), 4);
    block.set(bytes, 8);
    let crc = -1;
    for (let i = 4; i < block.length - 4; i++) {
        crc ^= block[i];
        for (let bit = 0; bit < 8; bit++)
            crc = (crc >>> 1) ^ (crc & 1 ? 0xedb88320 : 0);
    }
    view.setUint32(block.length - 4, ~crc);
    return block;
}

export function encodeSquare(size, renderRow) {
    const header = new Uint8Array(13);
    const view = new DataView(header.buffer);
    view.setUint32(0, size);
    view.setUint32(4, size);
    header.set([8, 6], 8); // 8-bit RGBA
    const parts = [
        new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10]),
        chunk("IHDR", header),
    ];
    const compressor = new Zlib({ level: 3 }, (data) =>
        parts.push(chunk("IDAT", data)),
    );
    const stride = 1 + size * 4;
    const batch = new Uint8Array(32 * stride);
    for (let y = 0; y < size; y++) {
        const offset = (y % 32) * stride;
        const row = batch.subarray(offset + 1, offset + stride);
        row.fill(0);
        renderRow(y, row);
        if (y % 32 === 31 || y === size - 1)
            compressor.push(batch.subarray(0, offset + stride), y === size - 1);
    }
    parts.push(chunk("IEND", new Uint8Array()));
    return new Blob(parts, { type: "image/png" });
}
