# Proposal

## Why

本项目是 Astro 静态博客，文章以 Markdown 文件形式存放在仓库根目录 `posts/`，日常写作依赖编辑器手工操作文件与 `pnpm post` 命令行脚本，没有开发模式下的可视化编辑入口。需要在本机 `astro dev` 期间提供文章的创建与编辑管理，使新文章从界面创建后直接落盘为现有格式的 Markdown 文件并由开发服务器即时渲染。第一阶段（stage1）只承诺"在开发环境正确创建和编辑新博客文章"，不触碰生产构建与存量文章的渲染口径。

## What Changes

- 接入 Keystatic 管理界面：安装官方 Astro 集成，在 `astro dev` 下提供 `/keystatic` 编辑入口与本地接口，`pnpm dev` 命令保持不变，编辑动作直接读写本地文件。
- 集合指向现有 `posts/` 目录，字段与内容模式的严格字段定义一一对应（标题、日期、描述、分类、标签、关键词、封面、横幅图、正文），不引入模式外字段。
- slug 生成规则适配本仓库：保留中文标题作为文件名组成部分，过滤 Windows 非法字符，与现有命令行脚本的命名规则一致。
- 数字 `id` 不由 Keystatic 生成：新文章先以 slug 地址发布，创建后通过现有 slug 哈希回填脚本补齐 `id`，短地址随后生效。
- 正文与图片约定沿用现有规则：正文文件扩展名保持 `.md`，正文图片以 `./` 相对路径引用 `public/images/` 下文件，封面与横幅图使用 `/images/...` 路径。
- 生产构建行为不变：编辑能力仅存在于开发服务器进程，`pnpm build` 与 Netlify 部署流程不变，集成本身不修改任何存量文章文件。

## Capabilities

### New Capabilities

- `studio-editor`：基于 Keystatic 的开发模式编辑入口行为契约，包括 `/keystatic` 在开发环境创建与编辑新文章的能力、字段契约、slug 与文件名的对应关系、图片路径约定、数字 `id` 的回填工作流，以及生产构建不受影响的保证。

### Modified Capabilities

（无。主规格目录当前为空，本变更不改变既有能力的需求；内容模式的严格字段定义保持不变，Keystatic 集合字段只是该契约在编辑界面的映射。）

## Impact

- 影响代码：新增仓库根目录 `keystatic.config.ts`、`astro.config.mjs` 的集成注册、为回填脚本增加便捷命令入口（如加入 `package.json` scripts）、README 与 AGENTS.md 的使用说明。
- 影响系统：`pnpm dev` 启动后额外提供 `/keystatic` 路径（集成会将开发主机固定为 `127.0.0.1`）；`posts/*.md` 数据格式与内容模式不变。
- 新增依赖：`@keystatic/astro` 与 `@keystatic/core` 及其界面运行时依赖（React 等由集成依赖树携带）；构建仍为纯静态，无需适配器。
- 不受影响的范围：现有文章路由、短地址路由、搜索索引、llms 产物、图片 CDN 管线与摘要接口的行为与口径全部不变；存量 32 篇文章文件不因接入发生任何改动。
