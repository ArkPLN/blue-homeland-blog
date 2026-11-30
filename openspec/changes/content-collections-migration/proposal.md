# Proposal

## Why

项目已使用 Content Collections（`src/content.config.ts` 的 `defineCollection + glob`），但真正的解析负担落在外围的手工字符串处理上：`stripFrontmatter` 等三处正则各自为政、分类/标签别名与日期兼容逻辑在四个文件里重复实现，新增 frontmatter 字段时没有任何校验兜底。随着文章数量与字段多样性增长，这套做法的维护成本持续上升，需要收敛到官方推荐的 Zod schema + `render()` 管线，并补上稳定的数字文章 ID 与短链路由。

## What Changes

- 收紧 `posts` collection 的 Zod schema：明确字段必需/可选、统一日期与分类/标签类型，数字 `id` 作为可选字段加入校验，`z` 导入统一为 `astro/zod`。
- 收敛解析逻辑：删除 `post-markdown.ts` / `search.ts` 中的 `stripFrontmatter` 正则与手工 Markdown 清洗链，搜索索引与 `.md` 文本输出改用 `entry.data` 结构化字段 + AST/渲染产物；删除三处重复的日期兼容函数，统一到一处。
- 新增一次性 Node 脚本：扫描 `posts/*.md`，用成熟 YAML 库读写 frontmatter，为缺失 `id` 的文章按稳定输入生成唯一数字 hash 并回填，保证幂等与全量唯一校验。
- 新增 `/post/{id}/` 预渲染路由：与现有 `/posts/{slug}/` 并存，共用同一文章模板与查询辅助；规范地址仍为 slug 页，id 页输出指向 slug 页的 `rel="canonical"`，sitemap 只收录 slug 地址。
- 图片地址统一走 `/cdn-img`：Markdown 本地图片不再按环境变量切换前缀，构建产物恒为 `/cdn-img/...`；本机 `astro dev` 由开发期中间件把 `/cdn-img/*` 回退到本地源图，`netlify dev` 与线上走真实 Image CDN。
- 图片管线加固：构建期校验本地图片与 frontmatter 图片可达性（缺失警告不断构建）、裸 `<img>` 统一加 `loading="lazy" decoding="async"`、空 alt 警告、高危远程引用本地化；浏览器内加载失败的图片自动回退为占位块（复用现有 color token，明暗主题跟随）。
- 保持现有行为不变：remark 插件顺序与 CDN 闭包开关、`llms.txt` 注入、`search-index.json`、`summary` 摘要函数、`/posts/{slug}.md` 文本接口、Netlify 重定向与 headers 全部不受影响。

## Capabilities

### New Capabilities

- `content-schema`：posts 集合的 Zod schema 定义与 frontmatter 字段契约（含数字 id 字段、分类/标签归一、日期类型）。
- `post-id-backfill`：一次性 frontmatter id 回填脚本的行为契约（解析库选择、hash 算法与长度、幂等性、唯一性校验）。
- `post-id-routing`：`/post/{id}/` 路由的行为契约（预渲染、id→文章解析、canonical、sitemap 排除、与 slug 路由并存）。
- `image-cdn-dev-fallback`：图片地址统一 `/cdn-img` 输出与开发期本地回退的行为契约（构建无环境分支、dev 回退、netlify dev/线上走真实 CDN、preview 限制声明）。
- `image-pipeline`：图片构建管线加固的行为契约（本地与 frontmatter 图片可达性校验、`img` 输出增强、空 alt 告警、高危远程引用本地化、浏览器内加载失败占位回退）。

### Modified Capabilities

（无，主规格为空，无既有能力可改。）

## Impact

- 影响代码：`src/content.config.ts`、`src/lib/posts.ts`、`src/lib/post-markdown.ts`、`src/lib/search.ts`、`src/pages/posts/[slug].astro`、新增 `src/pages/post/[id].astro`、新增 `scripts/backfill-post-ids.mjs`、新增 `src/lib/post-lookup.ts`（或等效查询辅助）、`scripts/create-post.mjs` 模板。
- 影响系统：`@astrojs/sitemap` 配置（排除 `/post/`）、`llms-post-index` 集成（是否收录 id 地址需决策）、`search-index.json` 内容口径、`/api/summary`（保持 slug 口径，不变）。
- 新增依赖：`gray-matter`（脚本与可能的服务端解析用，devDependency 即可）；构建仍为纯静态，无需 adapter、无需 Edge SSR。
- 新增开发期集成（`src/integrations/dev-image-fallback.ts` 或等效位置）：仅 `astro dev` 生效的 Vite 中间件；`netlify.toml` 的 `/cdn-img/*` 重写规则与 headers 保持不变。
- 数据变更：`posts/*.md` 全量文件一次性写入 `id` 字段（一次性、可评审的 diff）。
- 数据变更：`posts/*.md` 全量文件一次性写入 `id` 字段（一次性、可评审的 diff）。
