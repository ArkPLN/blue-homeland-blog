# Spec Delta

## Purpose

让 Markdown 本地图片在三种环境下用同一套地址正常显示，删除构建期的环境变量分支，使 `pnpm dev` 与 `netlify dev` 的行为差异由请求期回退而非构建期开关决定。

## ADDED Requirements

### Requirement: 图片地址统一输出 CDN 前缀

系统 SHALL 对 Markdown 本地图片统一输出 `/cdn-img/...` 地址，不再读取任何环境变量决定前缀；远程 URL、`data:` URI、以 `/` 开头的绝对路径 SHALL 保持原样。

#### Scenario: 构建产物无环境分支

- **WHEN** 分别在带与不带 `NETLIFY=true` 的情况下运行 `pnpm build`
- **THEN** 两次产物的 dist HTML 中 Markdown 本地图片地址均为 `/cdn-img/...`，无差异

#### Scenario: 特殊地址原样保留

- **WHEN** Markdown 图片为远程 URL、`data:` URI 或以 `/` 开头的绝对路径
- **THEN** 输出地址与输入一致，不加 `/cdn-img` 前缀

### Requirement: 本机开发回退到本地源图

系统 SHALL 在 `astro dev` 下对 `/cdn-img/*` 请求返回 `public/images` 下同路径源图的内容；该回退逻辑 MUST NOT 进入生产构建产物。

#### Scenario: pnpm dev 图片正常显示

- **WHEN** 运行 `pnpm dev` 打开含本地图片的文章页
- **THEN** 图片正常加载，响应内容与 `public/images` 下对应源图一致

#### Scenario: 构建产物不含回退逻辑

- **WHEN** 运行 `pnpm build`
- **THEN** dist 中无任何开发回退相关的代码或路由，图片地址均为静态 `/cdn-img/...`

### Requirement: 线上与 netlify dev 走真实 CDN

`/cdn-img/*` 到 `/.netlify/images` 的重写规则与参数 SHALL 保持不变；`netlify dev` 下 SHALL 由平台仿真提供转换，无需额外配置。

#### Scenario: netlify dev 图片经 CDN 端点

- **WHEN** 在 `netlify dev` 下请求 `/cdn-img/<相对路径>`
- **THEN** 经重定向由 `/.netlify/images` 端点返回转换后图片，而非本地源图直传

#### Scenario: 重写规则不变

- **WHEN** 检查 `netlify.toml`
- **THEN** `/cdn-img/*` 仍以 status 200 重写到 `/.netlify/images?url=/images/:splat&w=1280&q=80`

### Requirement: preview 限制声明

`astro preview` 为纯静态文件服务，不运行开发回退逻辑，其下 Markdown 图片可能无法加载；文档 SHALL 注明本地图片验证以 `pnpm dev` / `netlify dev` 为准。

#### Scenario: 文档注明限制

- **WHEN** 阅读图片约定文档（README 与 AGENTS.md 的图片章节）
- **THEN** 可找到 preview 下图片不可用的说明与推荐的验证方式
