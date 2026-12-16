# article-comments Specification

## Purpose

为博客文章页提供基于官方 `giscus` Web Component（GitHub Discussions）的定制化评论区，确保短链与规范长链映射及回链一致、评论组件内外视觉均由站点 Tailwind CSS v4 语义颜色令牌驱动、明暗主题实时无刷新切换且不拖累首屏加载性能。

## Requirements

### Requirement: Article-only comment section
系统 SHALL 仅在文章详情页正文区域下方渲染评论区；首页、分类页、标签页、关于页与音乐页等非文章页面 SHALL NOT 渲染评论区或加载评论组件脚本。

#### Scenario: Comment section renders on article pages
- **WHEN** 访客打开任意文章详情页（`/posts/<slug>/` 或 `/post/<id>/`）
- **THEN** 文章正文下方展示带有 BA 风格标题与语义化标识的评论区容器

#### Scenario: Comment section is absent on non-article pages
- **WHEN** 访客打开首页、分类页、标签页、关于页或音乐页
- **THEN** 页面中不存在评论区容器与 `<giscus-widget>`，也不会请求 `giscus.app` 相关资源

### Requirement: Unified discussion mapping and canonical backlink across short and canonical URLs
系统 MUST 使用与路由形式无关的稳定文章标识（`slug`）将同一篇文章映射到唯一的 GitHub Discussion，并将创建 Discussion 时使用的页面回链统一指向规范长链（`/posts/<slug>/`）。

#### Scenario: Short URL and canonical slug URL share the same thread
- **WHEN** 同一篇文章分别通过 `/post/<id>/` 与 `/posts/<slug>/` 访问
- **THEN** `<giscus-widget>` 配置的 `mapping` 为 `specific`，`term` 均为该文章的 `slug`

#### Scenario: Canonical backlink overrides short URL when creating a discussion
- **WHEN** 访客从短链 `/post/<id>/` 触发新 Discussion 创建
- **THEN** 页面 `<head>` 中的 `<meta name="giscus:backlink">` 指向规范地址 `/posts/<slug>/`，使 GitHub Discussion 正文回链保持唯一规范地址

### Requirement: Tailwind token-driven custom giscus themes and live light/dark switching
评论区外层容器与内部 iframe 主题 MUST 统一由站点 `src/style/tokens.css` 定义的浅色/暗色语义颜色令牌驱动，且在页面初始化与用户切换主题时实时同步，无需刷新页面或重载评论列表。

#### Scenario: Custom theme CSS generated from site tokens with CORS support
- **WHEN** 构建站点或访问 `/giscus/light.css` 与 `/giscus/dark.css`
- **THEN** 输出的样式表从 `src/style/tokens.css` 映射站点浅色（藏青/青蓝/白底）与暗色（深海军蓝/亮青蓝）语义令牌到 giscus 的 `--color-*` 变量，且响应头包含 `Access-Control-Allow-Origin` 允许 `https://giscus.app` 跨域加载

#### Scenario: Outer container complies with BA visual system
- **WHEN** 渲染评论区外层容器及 `giscus-widget`
- **THEN** 外层容器使用 `ds-*` 语义类与 `tokens.css` / `theme.css` 变量（复刻 `AiSummary` 的青蓝强调线、kicker 与标题层次及 `0°` 平直圆角），且通过设计语言静态检查（无裸色值、任意值工具类或默认调色盘类）

#### Scenario: Initial theme and live dark mode toggle sync without iframe reload
- **WHEN** 用户在浅色或深色模式下打开文章页，或通过外观设置切换 `system` / `light` / `dark` 导致根元素 `.dark` 状态变化
- **THEN** 评论组件初始化及变更时根据 `.dark` 状态更新 `<giscus-widget>` 的 `theme` 属性（HTTPS 下使用自定义主题 URL；非 HTTPS 本地环境下同源拉取自定义主题 CSS 并编码为 `data:` URI，拉取失败时降级为内置 `light`/`dark`），由组件通过 `postMessage` 无刷新更新 iframe 主题

### Requirement: On-demand lazy loading without blocking initial render
评论区 SHALL 采用按需动态分包与懒加载策略，不在文章初始路由脚本中打包或加载 `giscus` 运行时与 `https://giscus.app` iframe，仅当评论区接近或进入视口时才动态导入组件并加载评论内容。

#### Scenario: Deferred widget import and iframe loading
- **WHEN** 用户打开长文章页面且尚未滚动到文章底部评论区
- **THEN** `giscus` Web Component 脚本包尚未加载，页面首屏不请求 `giscus.app`；当滚动接近评论区容器时动态导入 `giscus` 并启用 `loading="lazy"` 渲染评论 iframe

### Requirement: Repository origin and category access control
系统 MUST 将评论绑定到 `ArkPLN/blue-homeland-blog` 仓库的 `Announcements` 分类（`repo-id="R_kgDOUpcYiQ"`、`category-id="DIC_kwDOUpcYic4DNliI"`），并在仓库根目录提供 `giscus.json` 限制允许加载该仓库评论的来源域名与默认排序。

#### Scenario: Allowed origins and comment order configured
- **WHEN** `giscus.app` 读取仓库根目录的 `giscus.json`
- **THEN** 仅允许配置的生产域名、Netlify 预览域名（`*--arkpln.netlify.app`）与本地开发端口（`localhost` / `127.0.0.1`）加载评论，且按约定默认排序展示评论
