export const thumbnailWidths = [128, 256, 384];
export const headerWidths = [384, 768, 1200, 1600];
export const formats = ["avif", "webp", "jpg"] as const;

export function coverPath(
    folder: string,
    width: number,
    format: (typeof formats)[number],
    kind: "cover" | "thumbnail" = "cover",
) {
    return `/media/${folder}/${kind}-${width}.${format}`;
}
