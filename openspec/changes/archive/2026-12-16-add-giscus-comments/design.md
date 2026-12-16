# Design

## Context

- 动机与范围见 `proposal.md`；行为契约见 `specs/article-comments/spec.md`。
- 结合官方 giscus 文档（`giscus.app/zh-CN`、`giscus/giscus` `ADVANCED-USAGE.md`、`pages/widget.tsx`）与 `giscus/giscus-component`（`web/src/giscus.ts`、`react/src/lib/Giscus.tsx`）源码核对，得到以下关键事实：
  1. `@giscus/react` 等框架包底层均为对 `giscus` 包中 `<giscus-widget>`（基于 Lit 的 Web Component）的薄包装。`<giscus-widget>` 原生支持通过 `theme` 属性变化自动触发 `updateConfig()`，向内部 `iframe` 发送 `{ giscus: { setConfig: { theme } } }` `postMessage`，实现无刷新、不重载评论的动态主题切换；且在 `iframe` 首次 `load` 完成时（包括 `loading="lazy"` 场景）会再次执行 `updateConfig()` 确保最终状态一致。
  2. `<giscus-widget>` 暴露 `part="iframe"`，可从宿主 CSS 对 `giscus-widget` 及 `giscus-widget::part(iframe)` 控制外层尺寸与边框，但无法穿透跨域 `iframe` 内部 DOM。
  3. 定制 `iframe` 内部颜色必须通过 giscus 自定义主题 URL（`theme="https://.../giscus/light.css"` / `dark.css`），由 `giscus.app` 在 `iframe` 内以 `<link rel="stylesheet" crossorigin="anonymous">` 加载，因此样式端点必须返回 `Access-Control-Allow-Origin` 响应头。
  4. giscus 读取 `<meta name="giscus:backlink">` 作为新建 Discussion 时的回链地址；文章页模板 `ArticleView.astro` 已具备规范地址 `canonical`（`/posts/<slug>/`），且同时服务短链 `/post/[id].astro` 与长链 `/posts/[slug].astro`。
  5. 站点视觉规范（`openspec/changes/archive/2026-12-15-ba-frontend-redesign`）及 `tests/design-language.test.ts` 禁止在模板与 `src/style/`（`tokens.css` 除外）出现裸色值、任意值与默认 Tailwind 色板；全部颜色唯一真相源在 `src/style/tokens.css`，并通过 `theme.css` 的 `@theme inline` 暴露给 Tailwind v4。

## Goals / Non-Goals

**Goals:**
- 基于官方 `giscus` Web Component（`<giscus-widget>`）构建原生 Astro 评论组件，不引入 React island 水合。
- 将 `src/style/tokens.css` 中的浅色与暗色语义令牌作为唯一颜色来源，在构建期生成 `/giscus/light.css` 与 `/giscus/dark.css` 自定义主题，使 giscus 内部视觉融入站点蔚蓝档案（BA）色板。
- 实现初始化与运行期 `.dark` 切换的实时无刷新主题同步，并保证首屏初始 JS 预算不受 `giscus`（含 Lit）分包影响。
- 同时统一 `/post/{id}/` 与 `/posts/{slug}/` 的 Discussion 映射（`mapping="specific"` + `term={slug}`）和回链（`meta[name="giscus:backlink"]`）。

**Non-Goals:**
- 不在非文章页面（首页、分类、标签、关于、音乐等）渲染评论区。
- 不直接复制一份硬编码 hex 色值到 `public/` 静态 CSS 中造成与 `tokens.css` 脱节（必须由构建期端点从 `tokens.css` 派生）。
- 不修改 `src/features/appearance/controller.ts` 的现有外观状态管理接口，继续通过 DOM `.dark` class 观察解耦联动。

## Decisions

### Decision 1: 选用官方 `giscus` Web Component (`<giscus-widget>`) + 动态 `import('giscus')`，而非 `@giscus/react` 或裸 `<script>`
- **选择**：安装 `giscus` 依赖，在 `src/components/GiscusComments.astro` 中输出容器结构与 `<giscus-widget>`（静态属性 `repo`、`repoid`、`category`、`categoryid`、`mapping="specific"`、`term={slug}`、`strict="0"`、`reactionsenabled="1"`、`emitmetadata="0"`、`inputposition="top"`、`lang="zh-CN"`、`loading="lazy"`），再由 `src/scripts/giscus-init.ts` 在接近视口时动态 `import('giscus')` 激活自定义元素。
- **替代方案**：
  - 方案 A：使用 `@giscus/react`（需加载 React island 水合，仅为了包装一个本就是 Web Component 的 `<giscus-widget>`）。
  - 方案 B：手动注入 `https://giscus.app/client.js` 并自己手写 `postMessage` 逻辑。
- **理由**：`giscus` Web Component 是 `giscus-component` 仓库的核心实现（`web/src/giscus.ts`），直接使用它无需 React 运行时水合，天然自带 `theme` 属性响应式 `postMessage` 更新、`lazy` 加载后 `updateConfig()` 重放、`giscus-session` 持久化与 TypeScript 类型定义；配合动态 `import('giscus')` 可将 Lit 与组件代码拆出首屏主包，完全契合 `frontend-performance` 的 60KB 初始 JS 预算与按需分包要求。

### Decision 2: 通过 Astro 静态端点 `src/pages/giscus/[theme].css.ts` 从 `tokens.css` 派生自定义主题 CSS
- **选择**：参考现有 `src/pages/posts/[slug].md.ts` 的静态端点模式，新增 `src/pages/giscus/[theme].css.ts`（`getStaticPaths` 导出 `light` 与 `dark`）。构建时读取并解析 `src/style/tokens.css` 中 `:root`（浅色，含 `--ds-ref-*` 解析）与 `:root.dark`（暗色）的语义颜色令牌，填充为 giscus 所需的 `main { --color-*: ... }` 样式表与对应浅/暗 `--color-prettylights-syntax-*` 代码高亮变量。
- **核心令牌映射矩阵**：
  - 主表面 `--color-canvas-default` / `--color-canvas-overlay` ← `--ds-color-surface-1`（浅 `#ffffff` / 暗 `#10263f`）
  - 嵌入与次级表面 `--color-canvas-inset` ← `--ds-color-surface-2`；`--color-canvas-subtle` ← `--ds-color-surface-3`
  - 正文与辅助文字 `--color-fg-default` ← `--ds-color-ink`；`--color-fg-muted` ← `--ds-color-ink-secondary`；`--color-fg-subtle` ← `--ds-color-ink-muted`
  - 结构边框 `--color-border-default` / `--color-border-muted` ← `--ds-color-line`；中性柔和高亮 `--color-neutral-muted` ← `--ds-color-brand-soft`
  - 链接与聚焦强调 `--color-accent-fg` ← `--ds-color-link`；`--color-accent-emphasis` ← `--ds-color-action`；`--color-accent-muted` ← `--ds-color-brand-ring`；`--color-accent-subtle` ← `--ds-color-fill-pale`（浅）/ `--ds-color-surface-3`（暗）
  - 主按钮（BA 青蓝填充 + 深蓝文字）`--color-btn-primary-bg` ← `--ds-color-action`；`--color-btn-primary-hover-bg` ← `--ds-color-action-hover`；`--color-btn-primary-text` ← `--ds-color-on-fill`；`--color-btn-primary-disabled-bg` ← `--ds-color-disabled-surface`；`--color-btn-primary-disabled-text` ← `--ds-color-disabled-ink`
  - 次按钮与分段选项卡 `--color-btn-bg` ← `--ds-color-surface-2`；`--color-btn-text` ← `--ds-color-ink`；`--color-btn-border` ← `--ds-color-line-strong`；`--color-btn-hover-bg` ← `--ds-color-fill-pale-hover`（浅）/ `--ds-color-surface-3`（暗）；`--color-btn-hover-border` ← `--ds-color-action`；`--color-segmented-control-bg` ← `--ds-color-surface-3`；`--color-segmented-control-button-bg` ← `--ds-color-surface-1`；`--color-segmented-control-button-selected-border` ← `--ds-color-action`
  - 语义告警与表情反馈 `--color-danger-fg` ← `--ds-color-danger`；`--color-attention-fg` ← `--ds-color-structure`；`--color-social-reaction-bg-hover` ← `--ds-color-surface-3`；`--color-social-reaction-bg-reacted-hover` ← `--ds-color-brand-soft`
  - 字体与边角微调：在 `main` 内声明无衬线字体栈对齐站点 `--font-sans`（仅包含无风险的通用局部排版规则，不依赖外部字体 CDN）。
- **理由**：彻底消除手写静态 CSS 与 `tokens.css` 之间的颜色双份维护，同时避免在 `src/style/` 下引入额外裸色值触发 `tests/design-language.test.ts`。

### Decision 3: 主题 URL 解析、CORS 头与本地开发协议降级策略
- **选择**：
  - `netlify.toml` 为 `/giscus/*.css` 配置 `Access-Control-Allow-Origin = "*"`、`Content-Type = "text/css; charset=utf-8"` 与合理的 `Cache-Control`；`src/pages/giscus/[theme].css.ts` 返回的 `Response` 也自带 `Access-Control-Allow-Origin: *`，使 `pnpm dev` / `netlify dev` 同享一致的 CORS 行为。
  - `src/scripts/giscus-init.ts` 解析目标主题时：
    - 当站点运行在 `https:` 或本机环回地址（`localhost` / `127.0.0.1`）时，使用 `${window.location.origin}/giscus/${mode}.css`（`mode` 为 `'dark'` 或 `'light'`）；
    - 若运行在非 HTTPS 的局域网 HTTP 地址（例如真机局域网调试 `http://192.168.x.x`，浏览器会因 Mixed Content 阻止 `https://giscus.app` 加载 `http://` 样式），则自动降级为 giscus 内置主题 `'dark'` / `'light'`（或生产基地址回退），避免评论区样式完全失效。
- **理由**：生产环境与本地 `localhost` 均能验证真实的 `tokens.css` 派生样式，同时对局域网 HTTP 调试保留安全降级路径。

### Decision 4: BA 风格外层容器与 `giscus-widget` 样式整合
- **选择**：
  - 在 `src/style/components/feedback.css` 中新增 `.ds-comments` 语义类：
    - 位于 `ArticleView.astro` 的 `<article class="markdown-content ds-article-body">` 下方；顶部以 `1px solid var(--ds-color-line)` 分隔，`margin-top: var(--ds-space-8)`、`padding-top: var(--ds-space-6)`。
    - 标题块 `.ds-comments__heading` 复刻 `.ds-ai-summary` 的视觉语言：左侧 `3px solid var(--ds-color-action)` 强调线 + `padding-left: var(--ds-space-4)`，上方 `.ds-comments__kicker`（`GITHUB DISCUSSIONS`，`--ds-color-icon`、`--text-meta`、`--tracking-label`），下方 `<h2>` `.ds-comments__title`（`评论区`，`--font-display`、`--text-h3`）。
    - 容器 `.ds-comments__frame` 与 `giscus-widget`、`giscus-widget::part(iframe)` 保持 `0°` 平直圆角，设置令牌化过渡与最小高度占位，等待评论加载时展示轻量提示或平滑显现，减少布局偏移。
  - 模板仅使用 `ds-*` 类与 `tokens.css` / `theme.css` 语义类，严格遵守 `tests/design-language.test.ts` 约束。

### Decision 5: 主题监听、懒加载与规范回链
- **主题同步**：`giscus-init.ts` 在初始化前根据 `document.documentElement.classList.contains('dark')` 设置 `<giscus-widget>` 的 `theme` 属性；随后注册 `MutationObserver` 监听 `document.documentElement` 的 `attributeFilter: ['class']`，一旦 `.dark` 状态变化即更新 `widget.setAttribute('theme', nextTheme)`，由 `<giscus-widget>` 自动通过 `postMessage` 通知 iframe。
- **懒加载**：使用 `IntersectionObserver`（`rootMargin: '240px 0px'`）监听 `[data-giscus-comments]`；触发时取消观察并执行 `await import('giscus')`，同时确保 `<giscus-widget>` 的 `loading="lazy"` 开启。若浏览器不支持 `IntersectionObserver`，则直接加载。
- **双路由一致映射与回链**：在 `ArticleView.astro` 传入 `slug` 给 `GiscusComments.astro`（`mapping="specific"` + `term={slug}`），并通过 `<meta name="giscus:backlink" content={canonical} />`（利用 `BaseLayout.astro` 的 `slot="head"`）确保无论从 `/post/{id}/` 还是 `/posts/{slug}/` 创建讨论，GitHub Discussion 中的回链始终为规范地址 `/posts/{slug}/`。

### Decision 6: 仓库级 `giscus.json` 来源控制
- **选择**：在仓库根目录创建 `giscus.json`，配置：
  - `origins`: `["https://arkpln.netlify.app"]`
  - `originsRegex`: `["^http://localhost:[0-9]+$", "^http://127\\.0\\.0\\.1:[0-9]+$"]`
  - `defaultCommentOrder`: `"oldest"`

## Risks / Trade-offs

- **[Risk] 自定义 CSS 运行在 `https://giscus.app` 域下，无法感知宿主 `:root.dark` 实时变量变化** → 拆分为 `/giscus/light.css` 与 `/giscus/dark.css` 两个独立文件，切换明暗模式时由 `<giscus-widget>` 的 `theme` 属性变更触发 `setConfig.theme` 更新整份样式 URL。
- **[Risk] 浏览器对 `https://giscus.app` 加载 `http://localhost` CSS 存在 Mixed Content 差异（如 Safari 对 localhost 的严格限制）** → 主流 Chromium 支持 `localhost` 安全上下文，同时可在 `giscus-init.ts` 预留 `data-theme-base` 或非安全上下文降级逻辑；部署到 Netlify HTTPS 后完全无此限制。
- **[Risk] giscus 上游 DOM/CSS 类名更新导致微调规则失效** → 自定义 CSS 优先覆盖 giscus 官方公开稳定的 `--color-*`（Primer）主题变量，尽量减少对内部 `.gsc-*` 私有结构的强依赖。
- **[Risk] `tests/design-language.test.ts` 静态检查阻断新增 CSS 或模板** → `src/style/components/feedback.css` 严格只引用 `--ds-color-*` / `--ds-space-*` / `--text-*` 变量；主题变量解析放在 `src/pages/giscus/[theme].css.ts` 中从 `tokens.css` 读取而非在模板/样式表硬编码色值。
- **[Risk] 无 GitHub 账号的访客无法评论** → GitHub Discussions 固有约束，组件底部提供 GitHub 登录提示，且不引入额外账号系统复杂度。
