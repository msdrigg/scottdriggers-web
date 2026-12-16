# Blog editor

Visit https://edit.scottdriggers.com/ and sign in through Cloudflare Access. For passkeys, choose **Sign in with a passkey → Don’t have a passkey? Set one up** and verify by email. The email code remains available as a fallback. Use the GitHub App wizard once as the repository owner and install on **Only select repositories → scottdriggers-web**. The app needs repository Contents read/write. The Worker requests short-lived tokens for this repository alone.

Open https://scottdriggers.com/blog/?author=1 to show **Editor** beside **Atom** and **Edit** on individual posts in this browser. Open https://scottdriggers.com/blog/?author=0 to hide both links. This flag only displays links. Cloudflare Access and the Worker both enforce authentication.

## Writing

Write and Source share a CodeMirror document and undo history. Source exposes the frontmatter separately. Write and Source highlight MDX imports, standalone JSX and JS/TS fences. Tap a standalone image to edit alt text, corners or first-photo cover status.

At widths of 1000 px and up, Write and Source share the window with a live preview. Scroll either pane to follow the same passage. Preview opens the reading view on its own at any width.

In MDX posts the preview renders Markdown, common HTML elements and local image imports. It hides imports and exports, displays expressions as text and shows named placeholders for React components. Incomplete MDX falls back to Markdown while you type. The preview does not execute JavaScript or check that modules exist. Use the Next development server to check interactive components and import resolution.

Text is backed up on each change in this browser. Processed photos and the last post list are stored in IndexedDB. After a successful online load, the cached shell supports offline writing. On later visits the editor opens the cached document while checking GitHub for updates. If the post changed elsewhere, it offers to reload without replacing unsaved work. Uploads and commits require a connection. Local changes do not sync between devices or survive clearing browser storage. Sign out clears the cached library but retains unsaved work. Use a trusted device.

Save commits to main, including referenced uploads. Published post saves trigger a site rebuild. New posts start as Markdown drafts. **The GitHub repository is public, including drafts and photos.** Publish moves a draft subtree to a dated directory. A future date will still publish immediately.

To rename a post, edit the title, or change **Slug** in Details to move the folder and URL. The **Date** field in Details sets a draft's planned publication date, or moves a published post to a new dated folder. In Source, edit `slug:` or `date: YYYY-MM-DD` in the frontmatter instead. A date stays in a draft's frontmatter until Publish moves it into the folder name. Renaming a published post changes its URL, and the old link no longer works. The GitHub commit link confirms the save, not the success of the Pages build.

A stale revision blocks a save. Compare the current GitHub source, merge edits locally and explicitly accept the latest revision as the base. If the original folder moved, copy changes into its new location. A rejected push never forces the branch.

## Development and deployment

Cloudflare automatically deploys the editor when changes to the editor or its shared dependencies are pushed to main.

Install root dependencies first for Sharp and the shared folder parser. From this directory run:

```sh
bun install --frozen-lockfile
bun run test
bun run build
node test/browser.mjs
```

The browser test uses Chrome and Playwright WebKit (optionally set WEBKIT_PATH) with a loopback fixture. It writes screenshots under /tmp and never commits to GitHub. Vite alone serves the frontend, without a backend.

Deploy with `CLOUDFLARE_ACCOUNT_ID=<personal account ID> bun run deploy`. The editor is a separate Worker. Pages deploys the public site only. Configure the Images binding, CONFIG namespace and Worker secrets before use:

- ACCESS_ISSUER is the Access team origin without a trailing slash. ACCESS_AUD is this application's audience tag. AUTHOR is the lowercase allowed email.
- APP_KEY is a random 32-byte base64url encryption key. Keep it stable. The app registration stores the encrypted signing key in CONFIG under app. Losing APP_KEY requires reprovisioning.
- Keep workers.dev and preview URLs disabled. Protect the entire custom domain with the exact-email Access policy. App installation credentials and personal access tokens do not belong in the browser or repository.

The photo endpoint resizes to fit 2560 × 2560, keeps PNG or emits JPEG, and drops camera metadata. The site build continues to generate responsive AVIF, WebP and cover variants. Keep each processed image under 6 MB and the entire save under 25 MB.
