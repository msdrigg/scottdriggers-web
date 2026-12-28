import path from "node:path";

export default {
    output: "export",
    pageExtensions: ["ts", "tsx", "js", "jsx", "md", "mdx"],
    trailingSlash: true,
    images: { unoptimized: true },
    devIndicators: false,
    agentRules: false,
    experimental: { agentUpgrade: false, globalNotFound: true },
    webpack(config, { isServer, webpack, dev, defaultLoaders }) {
        config.module.rules.push({
            test: /\.mdx?$/,
            exclude: /node_modules/,
            use: [defaultLoaders.babel, path.resolve("scripts/markdown.cjs")],
        });
        if (dev)
            config.module.rules.push({
                test: /lib\/posts\.ts$/,
                loader: path.resolve("scripts/watch-posts.cjs"),
            });
        if (!isServer) {
            // sql.js and the binary plist readers in the iMessage demo.
            config.resolve.fallback = {
                ...config.resolve.fallback,
                fs: false,
                path: false,
                crypto: false,
                buffer: "buffer/",
            };
            config.plugins.push(
                new webpack.ProvidePlugin({ Buffer: ["buffer/", "Buffer"] }),
                // bplist-parser 0.9 imports "node:fs"; map it to the
                // fallbacks above, which only match bare module names.
                new webpack.NormalModuleReplacementPlugin(
                    /^node:/,
                    (resource) => {
                        resource.request = resource.request.slice(5);
                    },
                ),
            );
        }
        return config;
    },
};
