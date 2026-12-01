# AGENTS.md

Single static blog (Astro 6 + Tailwind 4). Package manager is `pnpm@10.32.1` only; Node `>=22.12.0`.

## Commands

- `pnpm dev` — local server at `localhost:4321`
- `pnpm build` / `pnpm preview` — build to `dist/`, preview it
- `pnpm test` — unit + integration（`vitest run --project unit --project integration`）；`pnpm test:e2e` / `pnpm test:visual` 另起静态服务 + 系统 Chrome，需先 `pnpm build`；`pnpm test:coverage` 设三项 ≥70% 门禁
- `pnpm post` — interactive new post scaffolding (`scripts/create-post.mjs`)
- `pnpm count` — word-count report (`scripts/count-words.mjs`)
- `node scripts/build-sonnet-track.mjs` — regenerates Sonnet demo data; requires `ffmpeg` on PATH

## Content

- Posts live in `posts/*.md` at repo root (not `src/content/`). Loader: `src/content.config.ts` with `glob({ base: './posts' })`.
- Slug (`entry.id`) derivation is load-bearing: basename minus `.md`, `decodeURIComponent`, then `%` → `-`. Renaming files changes URLs.
- Frontmatter schema is strict (`src/content.config.ts`): `title` + `date` required, `id` optional positive int, `categories`/`tags`/`keywords` normalized to string arrays (comma strings accepted), `description`/`cover`/`banner_img` optional, `.strict()` rejects unknown keys. No singular aliases.
- Every post has a numeric `id` (`scripts/backfill-post-ids.mjs`, `post-id-hash.mjs`); new posts get one from `pnpm post`. Short URL `/post/{id}/` (`src/pages/post/[id].astro`) shares the `ArticleView.astro` template with the slug page; slug stays canonical (sitemap slug-only); lists and search results default to short links via `postUrl()` (`src/lib/post-lookup.ts`).
- Raw post Markdown is served at `/posts/<slug>.md` by `src/pages/posts/[slug].md.ts`; the AI summary function fetches it from same origin.

## Markdown pipeline (`astro.config.mjs`)

Remark order matters: `remarkImageCdn` → `remarkKeepImageAsHtml` → `remarkMermaidToHtml` → `remarkReadingTime`.

- Images: in Markdown write paths relative to `public/images/` (e.g. `./topic/01.webp`). `remark-image-cdn.mjs` rewrites to `/cdn-img/...` in all builds, warns on missing source files (build log; dev terminal shows them live). Local `astro dev` serves `/cdn-img/*` from `public/images` via the `dev-image-fallback` integration; `netlify dev` and production use the real Image CDN. `astro preview` serves `dist/` statically with no fallback, so Markdown images 404 there — verify images with `pnpm dev` / `netlify dev`, use `preview` only for imageless structure. Never write `/cdn-img/...` or `/images/...` by hand; `cover` frontmatter is the exception (absolute `/images/...`). Remote, `data:`, and `/`-absolute URLs are untouched.
- Image output: every content `<img>` gets `loading="lazy" decoding="async"` (`remark-keep-html.mjs`); empty alt warns. `image-reference-check` integration warns on missing `cover`/`banner_img` files and missing `/cdn-img/` sources in dist output (runs on every build, warn-only). Do not hotlink volatile remotes (`vercel.app/_astro` hash assets, `nextjs.org/_next/image`); download to `public/images/` instead.
- Image fallback: `src/scripts/img-fallback-init.ts` (wired in `ArticleView.astro`) swaps failed `.markdown-content img` for a token-styled `.img-fallback` placeholder keeping the alt text. Styles in `src/style/index.css`, tokens only, dark-mode aware.
- No CDN environment flag: `remarkImageCdn` takes no options and always emits `/cdn-img/...`. Do not read `process.env` inside the remark plugin — it runs in a Vite markdown worker without the shell env.
- Mermaid: ` ```mermaid ` blocks become `<pre class="mermaid">` at build time; client `mermaid-init.ts` renders them. No build-time mermaid rendering.

## Netlify

- `netlify.toml`: build `pnpm run build`, publish `dist`. `/cdn-img/*` → Image CDN; `/media/*` forced to `application/octet-stream` so download managers do not hijack the `/music` demo fetch.
- AI summary: function `netlify/functions/summary.mts` (`/api/summary`) + edge guard `netlify/edge-functions/summary-guard.ts` sharing `netlify/shared/`. Env per `.env.example` (`SILICONFLOW_*`, `SUMMARY_DAILY_LIMIT_*`). Quota uses `@netlify/blobs` store `ai-summary-quota` and fails open when the store is unavailable.
- Do not change `.npmrc` `node-linker=hoisted` — Netlify Functions esbuild cannot resolve pnpm symlinks. Keep the `pnpm-workspace.yaml` `patchedDependencies` entry for `@4hse/astro-llms-txt` (Windows `fileURLToPath` fix).

## `/music` (Sonnet)

- Engine in `src/features/sonnet/` (`engine/` is a verbatim port); styles in `src/style/sonnet.css` must stay scoped under `.sonnet-root`.
- `src/features/sonnet/license.ts` is the single source for license text.
- Default track: source `public/media/qingmingshanghetu` (extensionless, third-party copyrighted, not MIT), prebuilt `track.generated.json` + cover. Replacing it requires running `scripts/build-sonnet-track.mjs` and updating `default-track.ts` assertions referenced by `tests/sonnet/mp3.test.ts`.
