// Strip EXIF, IPTC and XMP even if the image binding retains copyright tags.
export async function cleanPhoto(response, png) {
  if (!response.ok) throw Error("Invalid image");
  const data = new Uint8Array(await response.arrayBuffer());
  if (png)
    return new Response(data, { headers: { "Content-Type": "image/png" } });
  if (data[0] !== 255 || data[1] !== 216) throw Error("Expected JPEG");
  const chunks = [data.subarray(0, 2)];
  let offset = 2;
  while (data[offset] === 255) {
    const marker = data[offset + 1];
    if (marker === 218) {
      chunks.push(data.subarray(offset));
      return new Response(new Blob(chunks, { type: "image/jpeg" }));
    }
    const size = data[offset + 2] * 256 + data[offset + 3];
    if (size < 2 || offset + size + 2 > data.length) break;
    if (![225, 237, 254].includes(marker))
      chunks.push(data.subarray(offset, offset + 2 + size));
    offset += size + 2;
  }
  throw Error("Incomplete image");
}
