# Spec Delta

## Purpose

让图片引用问题在构建期暴露而非上线后才发现，统一文章图片的加载行为，并消除对不可控远程源的依赖。

## ADDED Requirements

### Requirement: 本地 Markdown 图片可达性校验

构建 SHALL 对 Markdown 中的本地相对路径图片校验 `public/` 下对应源图是否存在；缺失时输出警告（含文章文件名与图片路径），构建不中断。

#### Scenario: 缺失文件警告不断构建

- **WHEN** 构建含 `bench.webp` 这类无源图引用的文章
- **THEN** 构建成功，控制台警告包含文章文件名与图片路径

#### Scenario: 正常引用无警告

- **WHEN** 引用的源图存在（如 `trae-work-reimburse/01-pain-point.webp`）
- **THEN** 无警告

### Requirement: frontmatter 图片可达性校验

`cover`、`banner_img` 的绝对路径 SHALL 同样校验 `public/` 下文件存在性；缺失时输出警告（含文章文件名与字段名），构建不中断。

#### Scenario: 缺失的 og 图片被指出

- **WHEN** 某篇文章的 `cover` 指向不存在的文件
- **THEN** 构建成功，警告包含文章文件名与 `cover` 字段名

### Requirement: 图片输出加载行为增强

`remarkKeepImageAsHtml` 输出的每个 `<img>` SHALL 包含 `loading="lazy"` 与 `decoding="async"` 属性。

#### Scenario: 产物 img 标签含加载属性

- **WHEN** 构建后检查 dist 文章 HTML
- **THEN** 每个内容图片 `<img>` 均含 `loading="lazy"` 与 `decoding="async"`

### Requirement: 空 alt 告警

Markdown 图片的 alt 为空时 SHALL 输出警告（含文章文件名与图片路径），由作者判断是否为装饰图；装饰图可保留空 alt，警告不阻塞构建。

#### Scenario: 空 alt 被指出

- **WHEN** 构建含 `![](https://...)` 这类空 alt 引用的文章
- **THEN** 构建成功，警告包含文章文件名与图片路径

### Requirement: 高危远程引用本地化

`vercel.app/_astro` 哈希资源与 `nextjs.org/_next/image` 这两类对方可随时失效或超大原图直出的引用 SHALL 被下载到 `public/images` 并改为本地相对引用，走既有 CDN 管线。

#### Scenario: 产物无高危远程图片 URL

- **WHEN** 本地化完成后重新构建
- **THEN** dist HTML 中不含 `vercel.app/_astro` 与 `nextjs.org/_next/image` 的图片 URL，对应图片经 `/cdn-img/` 输出

### Requirement: 浏览器内加载失败占位回退

文章正文区的图片在浏览器内加载失败（404、域名失效、离线）时 SHALL 自动替换为占位块：浅蓝色圆角阴影边框 + 浅白底色，居中显示该图的 alt 文本；占位块 SHALL 跟随明暗主题切换，不引入新色值。

#### Scenario: 坏图显示占位块而非破图图标

- **WHEN** 在 `pnpm dev` 下打开含缺失本地图引用的文章页
- **THEN** 缺失图片位置显示占位块（含 alt 文本），页面其余内容正常渲染，无浏览器默认破图图标

#### Scenario: 正常图片不受影响

- **WHEN** 打开图片全部可加载的文章页
- **THEN** 所有图片正常显示，DOM 中无占位块
