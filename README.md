# 蔚蓝之家（Astro Blog）

中文技术博客，Astro 6 + Tailwind 4 纯静态预渲染。包管理器只用 `pnpm@10.32.1`，Node `>=22.12.0`。

## 🧞 Commands

| Command | Action |
| :------ | :----- |
| `pnpm install` | Installs dependencies |
| `pnpm dev` | Starts local dev server at `localhost:4321` |
| `pnpm build` | Build your production site to `./dist/` |
| `pnpm preview` | Preview your build locally, before deploying |
| `pnpm test` | Unit + integration tests (vitest projects) |
| `pnpm test:e2e` | E2E tests (needs `pnpm build` first) |
| `pnpm test:visual` | Visual regression tests, baselines in `tests/vrt/__screenshots__/` |
| `pnpm test:coverage` | Coverage with lines/functions/branches ≥70% gate |
| `pnpm post` | Interactive new post scaffolding (`scripts/create-post.mjs`, auto-assigns numeric `id`) |
| `pnpm count` | Word-count report (`scripts/count-words.mjs`) |
| `pnpm astro ...` | Run CLI commands like `astro add`, `astro check` |

## 📝 内容与路由

- 文章在仓库根目录 `posts/*.md`（不在 `src/content/`）。Slug（`entry.id`）派生规则：文件名去 `.md` → `decodeURIComponent` → `%` 替换为 `-`，改文件名即改 URL。
- Frontmatter schema 严格校验（`src/content.config.ts`）：`title` + `date` 必填，`id` 为可选正整数，其余字段归一；未知键构建失败。
- 每篇文章有数字 `id`，除 slug 长地址外还有短地址 `/post/{id}/`（同一模板，规范地址仍为 slug 页，sitemap 只收录 slug；列表与搜索默认用短链）。
- 单篇 Markdown 文本接口：`/posts/<slug>.md`，AI 摘要函数从同源获取。

## 🖼 文章图片引用规则

文章里的本地图片统一放在 `public/images/` 下，Markdown 里用相对 `public/images/` 的路径引用：

```md
![说明](./trae-work-reimburse/01-pain-point.webp)
```

对应源图位置：`public/images/trae-work-reimburse/01-pain-point.webp`

构建时 `remarkImageCdn` 插件（`src/lib/remark-image-cdn.mjs`）统一改写路径：

- 所有构建：改写成 `/cdn-img/<相对路径>`，经 `netlify.toml` 重定向到 `/.netlify/images?url=/images/:splat&w=1280&q=80`，走 Netlify Image CDN 转换与内容协商。
- 本机 `pnpm dev`：`dev-image-fallback` 集成把 `/cdn-img/*` 请求回退到 `public/images` 同路径源图，文章图片正常显示。
- `netlify dev` 与线上：走真实 Image CDN，无需额外配置。
- `pnpm preview`：纯静态服务，不运行回退逻辑，Markdown 图片可能无法加载；图片验证以 `pnpm dev` / `netlify dev` 为准，`preview` 只用于验证无图页面结构。

输出与校验：

- 每个内容图片 `<img>` 自动带 `loading="lazy" decoding="async"`；alt 为空会告警（装饰图可保留空 alt）。
- 构建期校验源图存在性（Markdown 相对路径缺失、`cover`/`banner_img` 悬空、产物中有源图缺失的 `/cdn-img/`），只警告不断构建。
- 不要热链不稳定的远程图（`vercel.app/_astro` 哈希资源、`nextjs.org/_next/image` 这类对方可随时删除的地址）；下载到 `public/images/` 后用相对引用。
- 浏览器内加载失败的图片自动替换为占位块（浅蓝圆角阴影边框 + 浅白底，居中显示 alt 文本，明暗主题跟随），逻辑在 `src/scripts/img-fallback-init.ts`。

远程图片（`http(s)://`）、`data:` URI、以及已写死的绝对路径（以 `/` 开头）保持原样。frontmatter 的 `cover` 字段由布局组件单独渲染，按绝对路径写 `/images/...` 即可。

约定要点：

- 源图只放 `public/images/` 下，Markdown 里写相对路径，两边一一对应。
- 不要在 Markdown 里写 `/cdn-img/...` 或 `/images/...` 绝对路径，会让本机预览失效。

## 🎵 音乐 / 动态字幕页（`/music`）

顶栏的音乐图标（`SiteHeader.astro` 中 `<GlobalSearch />` 左侧）进入 `/music`，页面由
`src/pages/music/index.astro` 承载，渲染引擎来自独立项目 Sonnet（WebGL2 + 原生 TS）。

- 引擎源码：`src/features/sonnet/`（`engine/` 原样移植，`main.ts` / `markup.ts` 为博客适配版）
- 默认曲目：`public/media/qingmingshanghetu`（《清明上河图（同花顺进行曲）》— 颜小亿，无扩展名 + `application/octet-stream`，避免 IDM 拦截）
- 样式：`src/style/sonnet.css`，全部选择器都以 `.sonnet-root` 为前缀，不会影响博客其他页面
- 许可文案：`src/features/sonnet/license.ts` 是唯一事实源，页面与设置面板都引用它
- 测试：`tests/sonnet/`（`pnpm test` 会一起跑）

添加或替换默认曲目时，需同步修改 `src/features/sonnet/main.ts` 的 `DEFAULT_TRACK_PATH`
与 `tests/sonnet/mp3.test.ts` 的断言。演示音频为第三方版权内容，**不在 MIT 许可范围内**。
