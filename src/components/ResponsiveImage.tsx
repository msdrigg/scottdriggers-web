import type { ComponentProps } from "react";
import { imageFormats, responsiveImages } from "@/lib/responsive-images";

const articleSizes =
    "(max-width: 740px) calc(100vw - 44px), min(728px, 100vw - 64px)";

type Props = ComponentProps<"img"> & { src: string };

export default async function ResponsiveImage({
    src,
    sizes,
    loading = "lazy",
    ...props
}: Props) {
    const { images } = await responsiveImages();
    const local = src.startsWith("/media/") || src.startsWith("/img/");
    const info = local && images.get(decodeURIComponent(src.split("#")[0]));
    if (!info || props.srcSet)
        return <img src={src} sizes={sizes} loading={loading} {...props} />;

    const slot = sizes ?? articleSizes;

    return (
        <picture className="responsive">
            {imageFormats.map((format) => (
                <source
                    key={format}
                    type={`image/${format}`}
                    sizes={loading === "lazy" ? `auto, ${slot}` : slot}
                    srcSet={info.variants
                        .filter((v) => v.format === format)
                        .map((v) => `${v.url} ${v.width}w`)
                        .join(", ")}
                />
            ))}
            <img
                src={src}
                width={info.width}
                height={info.height}
                loading={loading}
                decoding="async"
                {...props}
            />
        </picture>
    );
}
