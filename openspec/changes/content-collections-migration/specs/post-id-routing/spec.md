# Spec Delta

## Purpose

让每篇文章除了现有的 slug 长地址外，再拥有一个纯数字短地址，方便分享与引用，同时不分散搜索引擎收录权重。

## ADDED Requirements

### Requirement: 数字短地址与 slug 地址并存

系统 SHALL 为每篇带合法 id 的文章预渲染 `/post/{id}/` 详情页，其正文内容、标题、元信息与该文章的 slug 页完全一致；无合法 id 的文章 SHALL NOT 生成短地址页。

#### Scenario: 短地址可访问且内容一致

- **WHEN** 用户访问某篇文章的 `/post/{id}/` 地址
- **THEN** 返回 200，标题、正文、阅读时长与该文章 slug 页一致

#### Scenario: 无 id 文章无短地址

- **WHEN** 某篇文章没有合法 id
- **THEN** 构建不为其生成 `/post/` 下的任何页面

#### Scenario: 不存在的 id 返回 404

- **WHEN** 用户访问不存在的 `/post/99999999/`
- **THEN** 构建期不生成该页面，线上返回 404

### Requirement: 搜索引擎只收录 slug 地址

系统 SHALL 在短地址页输出指向对应 slug 页的 `rel="canonical"`，且 sitemap MUST 只包含 slug 地址、不包含任何 `/post/` 地址。

#### Scenario: 短地址 canonical 指向 slug 页

- **WHEN** 抓取 `/post/{id}/` 页面的 HTML
- **THEN** 其 `rel="canonical"` 为该文章 slug 页的绝对地址

#### Scenario: sitemap 无短地址

- **WHEN** 构建完成后检查 `sitemap-index.xml` 及其子 sitemap
- **THEN** 其中不含任何 `/post/` 开头的 URL，slug 地址全部保留

### Requirement: 站内默认链接使用短地址

系统 SHALL 在站内文章列表（首页、分类页、标签页的 `PostList`）与站内搜索结果中默认使用 `/post/{id}/` 短地址；无合法 id 的文章 SHALL 回退到 slug 地址。

#### Scenario: 列表默认指向短地址

- **WHEN** 构建后检查首页、分类页、标签页的文章链接
- **THEN** 有合法 id 的文章链接均为 `/post/{id}/` 形态，无合法 id 的文章链接为 slug 形态

#### Scenario: 搜索结果默认指向短地址

- **WHEN** 检查 `search-index.json` 的条目 `url` 字段
- **THEN** 有合法 id 的条目 `url` 为 `/post/{id}` 形态，`slug` 字段保持不变供 llms 索引使用

#### Scenario: 规范地址与收录口径不变

- **WHEN** 抓取短地址页与 sitemap
- **THEN** 短地址页 `rel="canonical"` 仍为 slug 绝对地址，sitemap 仍只收录 slug 地址；`llms.txt` 索引与 AI 摘要接口继续使用 slug 口径

#### Scenario: 本地与线上行为一致

- **WHEN** 分别在 `pnpm dev`、`pnpm preview`、Netlify 部署后访问同一 `/post/{id}/`
- **THEN** 三处返回内容一致，无需额外重定向规则
