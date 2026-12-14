# scottdriggers.com

This is a static Next.js App Router site. Use Node 26 and Bun 1.4.5. Run `bun install --frozen-lockfile` and `bun run dev` to work in a browser. The Zed companion below starts its own dev server, so use one at a time.

## Writing

Start with `blog/draft-my-post/index.md` for Markdown, or use `index.mdx` for JSX and local imports. To publish, rename the folder to `blog/YYYY-MM-DD-my-post/` using the publication date. Both names default to the same slug, `my-post`.

```markdown
---
title: My post
slug: my-post
tags: [projects]
---

An introduction.

<!-- truncate -->

## First section
```

Set `shortUrl: example` to reserve `/blog/example/`. Once published, the build adds a permanent redirect from that path (with or without the trailing slash) to the full post URL in `out/_redirects`. Short names follow the same rules as slugs and must be unique across posts and drafts.

Use `{/* truncate */}` in MDX. The opening paragraph supplies a default description. Set `description` or `image` in the frontmatter to override the social preview. Reference local images with `![Caption](./assets/example.png)`. For JSX in MDX, use a local default import and `<img src={image.src} alt="…"/>`. For a narrower layout, set `sizes` to match the display width. Links such as `<a href={image.src}>` still open the full original. Add `"use client"` at the top of interactive React modules.

Post images have rounded corners by default. For square corners, use `![Caption](./assets/example.png#square)` in Markdown or `className="rounded-none"` on an MDX `<img>`.

For an optional header and thumbnail, add a 2:1 image named `cover.svg`, `cover.png`, `cover.jpg` or `cover.webp` next to the post. For a raster image, aim for 1600 × 800. For a visualization, capture a representative frame with the controls hidden. Keep important details near the center since other ratios are cropped. The cover is decorative, so include any essential information in the post itself.

Set `cover: false` in frontmatter to keep the cover image as the thumbnail and social preview while hiding it above the article.

Without a cover, the first local Markdown image supplies the thumbnail and social preview. It stays in the body and does not repeat above the article. Set `cover: inline` to use that same image as a header too, for example when the original is inside collapsed instructions. To keep the first inline image as the thumbnail when adding a distinct header, set `thumbnail: inline` in frontmatter. Posts without images use a text-only entry.

The static build uses Sharp to generate AVIF, WebP and JPEG covers and thumbnails in `out/media/<post-folder>/`. The 1200px JPEG supplies the default social preview.

Local Markdown images and MDX image imports get AVIF and WebP variants in `out/media/responsive/`. They retain their aspect ratio and transparency, up to the original width or 1600px, whichever is smaller. SVGs, GIFs and animated images keep their original files. The browser selects a size using `<picture>`, `srcset` and `sizes`. Inline images load lazily by default. For a standalone photo, register its public URL and widths in `src/lib/responsive-images.ts` and use `ResponsiveImage` with the appropriate `sizes`. The homepage portrait allows up to 2048px for its CSS zoom.

Deploy the entire `out/` directory to Cloudflare with the rest of the site. No image service is required.

The blog index includes drafts in development. Each post has a collapsible frontmatter section there. Either a `draft-` folder prefix or `draft: true` in frontmatter keeps a post private. To publish, use a dated folder and remove any `draft: true` flag. Future dates alone do not hide a post. Production excludes drafts from routes, feeds, the sitemap, and exported post images.

## Local preview with Zed on macOS

Open this folder as a trusted, single-root Zed workspace. The project settings register a local context server using Node. When Zed initializes that server it starts Next on [loopback](http://127.0.0.1:3137/), compiles a small Swift WebKit window with the Xcode Command Line Tools, and opens it at the right side of the screen. The window remembers its position. Closing the window hides it. The server stops on context-server disconnect or normal termination.

- Use **task: spawn** and choose **Site preview · Toggle window** to hide or show it.
- With the preview focused, press **⌘R** to reload the current page or **⌘W** to hide the window. The server keeps running. Saved edits refresh automatically through Next Fast Refresh, which can reload the full page for some changes.
- If context servers are disabled or unavailable, use **Site preview · Start manually** or `bun run preview:zed`. Stop a manual session with Ctrl-C in its terminal.
- Select a blog index file to follow its URL. Select a non-post file to return to the homepage. Navigating to a post in the preview selects its existing Zed tab or opens its Markdown or MDX file in a new tab. This also works for drafts and back/forward navigation.
- Zed’s **markdown: open following preview** provides a native alternative for Markdown alone. The separate window renders the full website, including CSS and interactive React components.

The companion reads the active editor path for this workspace from Zed Stable's local SQLite database in read-only mode about twice per second. It reads posts from disk and never queries unsaved buffer contents. This relies on internal Zed storage and may need updating after a Zed upgrade. If tracking is unavailable, navigate from the homepage. The local MCP tool `site_preview_url` returns the selected preview URL when invoked. No global editor settings are changed. Remove the context server entry from `.zed/settings.json` to disable automatic startup.

## Publishing and checks

- `bun run build` generates **out/** and checks exported links, responsive image dimensions, publication state, sitemap and feeds.
- `bun run serve` previews the static export on localhost port 3000.
- `bun run typecheck`, `bun run lint` and `node --test scripts/post-folder.test.mjs scripts/zed/active.test.mjs` check the site and editor routing.

Publish **out/** with directory index support. Keep the `_next` folder and `.nojekyll`. There is no production Node server. The public feeds remain at `/blog/rss.xml` and `/blog/atom.xml`.

Cloudflare Pages uses Node 26 and Bun 1.4.5, installs dependencies automatically, and runs `bun run build` with build caching enabled. Sharp stores generated images under `.next/cache/site-media/` for reuse across builds. Changing the source bytes, resize or encoding options, or Sharp library versions creates a new entry. Only images requested by the current export are published. Run `node --test scripts/image-cache.test.mjs` to check reuse and invalidation.

The scripts use Next's webpack mode for the local Markdown loader, development file watching and the browser polyfills needed by the iMessage demo.

## Chess sticker tests

Run `node --test blog/*chess*/sticker.test.mjs` to check the profile and challenge stickers against the verified reference images. The tests compare SHA-256 hashes of all decoded RGBA pixels, independent of PNG compression.
