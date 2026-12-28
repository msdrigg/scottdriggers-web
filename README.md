# Scott Driggers

Check out my website at [scottdriggers.com](https://scottdriggers.com)

## Roam docs

The pages under `/roam/` come from the `docs` directory of
[msdrigg/roam](https://github.com/msdrigg/roam). `bun run dev` and
`bun run build` use `../roam/docs` if it exists, and otherwise download the
latest `main` into `.roam`.

- `ROAM_DOCS=remote bun run build` ignores the local checkout, as Cloudflare does.
- `ROAM_DOCS=<directory>` uses another docs directory.
- `ROAM_REF=<branch>` downloads another branch.
