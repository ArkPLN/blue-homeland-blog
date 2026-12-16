# Tasks

## 1. 仓库配置与依赖安装

- [x] 1.1 在仓库根目录创建 `giscus.json`，配置 `origins`（`https://arkpln.netlify.app`）、`originsRegex`（`^http://localhost:[0-9]+$` 与 `^http://127\\.0\\.0\\.1:[0-9]+$`）和 `defaultCommentOrder`，并验证 JSON 格式有效。
- [x] 1.2 安装官方 Web Component 依赖 `giscus`（`pnpm add giscus`），并在 `netlify.toml` 为 `/giscus/*.css` 新增响应头配置（`Access-Control-Allow-Origin = "*"`、`Content-Type = "text/css; charset=utf-8"`），确认 `pnpm-lock.yaml` 与配置语法无误。

## 2. 基于 `tokens.css` 的自定义主题 CSS 端点

- [x] 2.1 实现令牌解析与 giscus 主题 CSS 生成工具（如 `src/lib/giscus-theme.ts`），从 `src/style/tokens.css` 提取 `:root`（含 `--ds-ref-*` 解析）与 `:root.dark` 的 `--ds-color-*` 语义色值并映射到 giscus 的 `--color-*` 变量及浅/暗代码高亮变量。
- [x] 2.2 新增 Astro 静态端点 `src/pages/giscus/[theme].css.ts`，通过 `getStaticPaths()` 生成 `/giscus/light.css` 与 `/giscus/dark.css`（响应头附带 `Content-Type` 与 `Access-Control-Allow-Origin: *`），并编写单元测试验证浅色/暗色 CSS 输出包含预期令牌色值且无未解析的 `var(--ds-*)` 残留。

## 3. BA 风格评论组件与按需初始化

- [x] 3.1 在 `src/style/components/feedback.css` 中新增 `.ds-comments`、`.ds-comments__heading`、`.ds-comments__kicker`、`.ds-comments__title`、`.ds-comments__frame` 及 `giscus-widget` / `giscus-widget::part(iframe)` 样式，全部使用 `tokens.css` / `theme.css` 变量（复刻 `.ds-ai-summary` 的青蓝强调线与 `0°` 平直容器语言），运行 `pnpm test:unit` 验证 `design-language.test.ts` 通过。
- [x] 3.2 新建客户端模块 `src/scripts/giscus-init.ts`，实现：根据 `document.documentElement.classList.contains('dark')` 与当前协议/主机名解析初始主题（`https:` / `localhost` 使用 `/giscus/light|dark.css`，其他非安全 HTTP 上下文降级为内置 `'light'`/`'dark'`）；通过 `IntersectionObserver`（`rootMargin: '240px 0px'`）按需动态 `import('giscus')` 激活 `<giscus-widget>`；通过 `MutationObserver` 监听 `<html>` `.dark` 变化实时更新 `<giscus-widget>` 的 `theme` 属性以触发无刷新 `postMessage` 同步。
- [x] 3.3 新建 `src/components/GiscusComments.astro`（接收 `slug: string`），渲染 BA 风格标题与语义化 `<giscus-widget>`（绑定 `repo="ArkPLN/blue-homeland-blog"`、`repoid="R_kgDOUpcYiQ"`、`category="Announcements"`、`categoryid="DIC_kwDOUpcYic4DNliI"`、`mapping="specific"`、`term={slug}`、`loading="lazy"`、`lang="zh-CN"`）并引入 `src/scripts/giscus-init.ts`；在 `src/components/ArticleView.astro` 正文 `<article>` 下方挂载该组件，并通过 `slot="head"` 注入 `<meta name="giscus:backlink" content={canonical} />`。

## 4. 测试与构建验证

- [x] 4.1 补充单元与集成测试：验证仅文章页（`/posts/<slug>/` 与 `/post/<id>/`）输出 `<giscus-widget>` 与一致的 `term={slug}` 及 `giscus:backlink` canonical meta、非文章页无评论容器与脚本、以及 `giscus-init.ts` 在主题初始化与 `.dark` 切换时正确更新 `theme` 属性与按需加载逻辑；运行 `pnpm test` 确认全部单元与集成测试通过。
- [x] 4.2 运行 `pnpm build` 检查 `dist/giscus/light.css`、`dist/giscus/dark.css` 产物及静态构建无报错（且首屏 chunk 不包含 `giscus` / `lit`），并在 `pnpm dev` 中核对文章页自定义主题加载、外观弹窗切换深浅色主题联动、以及无障碍与布局稳定性。
