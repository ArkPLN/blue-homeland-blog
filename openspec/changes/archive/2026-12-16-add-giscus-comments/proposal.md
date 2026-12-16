# Proposal

## Why

当前博客文章页仅提供正文阅读与 AI 摘要，缺少读者交流与反馈渠道。利用已公开的博客仓库 `ArkPLN/blue-homeland-blog` 及其已启用的 GitHub Discussions 和 giscus App，可以在不引入自建数据库与后端运维成本的前提下，为每篇文章提供持久化评论能力；同时基于官方 `giscus` Web Component（`giscus-component`）与自定义主题 CSS 端点，将评论区外观深度纳入站点 Tailwind CSS v4 语义色板令牌（`tokens.css`）与明暗主题体系，保持蔚蓝档案（BA）视觉统一与首屏性能表现。

## What Changes

- 引入官方 `giscus` Web Component 包（`giscus/giscus-component` 中的 `<giscus-widget>`），封装为原生 Astro 组件 `GiscusComments.astro` 及懒加载初始化模块 `src/scripts/giscus-init.ts`，在保证零 React island 水合开销的同时复用官方 `postMessage` 配置更新与 `part="iframe"` 能力。
- 新增静态主题样式端点 `src/pages/giscus/[theme].css.ts`，在构建期从 `src/style/tokens.css` 解析站点语义颜色令牌（浅色 `:root` 与暗色 `:root.dark`），生成 `/giscus/light.css` 与 `/giscus/dark.css` 供 giscus iframe 加载，避免色彩定义双份维护与漂移。
- 在 `netlify.toml` 为 `/giscus/*.css` 配置跨域响应头（`Access-Control-Allow-Origin`），确保 `https://giscus.app` iframe 可正常拉取自定义主题样式。
- 在文章统一模板 `ArticleView.astro` 正文下方挂载评论区（仅限文章页），并通过 `<meta name="giscus:backlink">` 指向规范长链 `canonical`，配合 `data-mapping="specific"` 与 `term={slug}` 统一 `/post/{id}/` 与 `/posts/{slug}/` 双路由的讨论映射与回链。
- 新增 BA 风格外层容器样式 `.ds-comments`（遵循 `tokens.css` / `theme.css` 语义令牌与 `ba-frontend-redesign` 风格），并通过 `MutationObserver` 监听 `<html>` 的 `.dark` 状态，驱动 `<giscus-widget>` 的 `theme` 属性实时切换浅色/暗色自定义样式 URL。
- 采用按需懒加载（`IntersectionObserver` 接近视口时动态 `import('giscus')` + `loading="lazy"`），确保评论脚本与 Lit 运行时不进入初始路由 JS 预算。
- 在仓库根目录新增 `giscus.json`，限定允许加载评论的 `origins` 与默认评论排序。

## Capabilities

### New Capabilities
- `article-comments`: 文章页基于官方 `giscus` Web Component（GitHub Discussions）的定制化评论区能力，涵盖跨短链/长链路由的一致性映射与回链、从 `tokens.css` 派生的自定义明暗主题样式、BA 风格容器与实时主题切换、按需懒加载及仓库来源限制。

### Modified Capabilities
- 无。既有 `frontend-visual-system` 与 `frontend-performance` 需求不变，本变更实现时遵循其既定令牌与性能预算约束。

## Impact

- 依赖变更：新增运行时依赖 `giscus`（官方 `<giscus-widget>` Web Component，通过动态 `import('giscus')` 按需分包加载，不进入首屏 JS）。
- 新增文件：`giscus.json`、`src/components/GiscusComments.astro`、`src/scripts/giscus-init.ts`、`src/pages/giscus/[theme].css.ts`。
- 修改文件：`src/components/ArticleView.astro`（挂载评论区与 `giscus:backlink`）、`src/style/components/feedback.css`（新增 `.ds-comments` 及 `giscus-widget::part(iframe)` 样式）、`netlify.toml`（为 `/giscus/*.css` 添加 CORS 与 `Content-Type` 响应头）。
- 测试与验证：保持既有 `design-language.test.ts`、单元测试、集成测试与构建通过，并补充自定义主题 CSS 生成、组件映射、回链与主题同步相关测试。
