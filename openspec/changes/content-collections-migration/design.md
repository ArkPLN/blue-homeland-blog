# Design

## Context

现状（见 proposal.md 动机，细节来自只读审计）：核心已是 Content Collections（`src/content.config.ts` 的 `defineCollection + glob`，`[slug].astro` 已用 `render(entry)`），真正的技术债在外围——`post-markdown.ts` / `search.ts` 各自用 `^---[\s\S]*?---\s*` 正则剥 frontmatter，`llms-post-index.ts` 用正则替换已生成的 `llms.txt` 文本，日期/分类/标签兼容逻辑散在 `posts.ts`、`[slug].astro`、`PostList.astro` 三处。另有硬约束：remark 插件顺序与 CDN 闭包开关（`astro.config.mjs`）、`node-linker=hoisted`、Windows 下的 `astro-llms-txt` 补丁、`summary` 函数依赖 `/posts/{slug}.md` 同源文本——这些都不可动摇。

## Goals / Non-Goals

**Goals：**

- 解析逻辑单点收敛：schema 校验 + 一处归一，其余调用方只读结果。
- slug URL 零变化：现有地址、sitemap、搜索、摘要、llms 索引全部保持 slug 口径。
- 新增 id 短链与回填脚本达到规格要求。

**Non-Goals：**

- 不改 remark 管线相对顺序、不改图片 CDN 转换机制本身、不改 `/media/*` 音频方案。
- 不重写历史文章正文，不统一历史写作风格；只动 frontmatter 的 `id` 一行。
- 不引入 SSR / adapter / Edge 渲染，坚持纯静态预渲染。

## Decisions

### 1. `entry.id` 继续等于 slug，数字 hash 只放 `data` 侧

`getEntry(collection, key)` 只能按 `entry.id` 取，按 `data` 字段查必须 `getCollection` 全量再 `find`。若让 `generateId` 返回 hash，存量 `/posts/{slug}/` 地址必然变化。双地址并存的唯一干净做法：`generateId` 原样保留，hash 存为可选 `data.id`（或复用已存在的 `abbrlink` 语义——决定用新字段 `id`，`abbrlink` 是 Hexo 遗留，语义混杂，不复用）。

备选（ rejected ）：改 `generateId` 返回 hash 并用重定向保留 slug——会产生全站 URL 迁移、sitemap 大换血，与“零变化”目标冲突。

### 2. `z` 从 `astro/zod` 导入，新增字段一律 optional 起步

官方文档示例统一用 `astro/zod`（Zod 4），本地 `astro:content` 的 `z` 重导出未被文档保证。实测 31 篇 title 全齐、date 仅一篇缺（拼写错误 `dat`，随数据修复改名后全齐），因此 `title`/`date` 可直接收紧为必填；其余一律 optional + 归一。

### 3. 别名删除与类型归一放在一处，历史文件只做最小数据修复

分类/标签的数组-or-逗号字符串、`keywords` 逗号字符串、日期字符串兼容，收敛到 schema 层 `preprocess`，类型为 `z.array` / `z.coerce.date`；`category`/`tag` 单数别名删除（31 篇零使用）；`[slug].astro`、`posts.ts`、`PostList.astro` 里的三处重复实现删除，只读归一后的数组/`Date`。历史 md 文件只做四类最小改动（`tgs→tags`、`dat→date` 各一篇，删 `index_img` 12 篇，回填 `id`），不动正文与缩进/引号风格。

备选（ rejected ）：一次性规范全部历史 frontmatter——diff 不可评审，且 `gray-matter` 写回会重排格式（见决策 5）。

### 4. 双路由：新增 `src/pages/post/[id].astro` + 共享查询辅助

两个路由文件各自 `getStaticPaths`，都调 `getCollection('posts')`：slug 页按 `entry.id` 匹配（现状不动），id 页按 `String(entry.data.id) === params.id` 查找。文章正文模板抽成共享组件（或保持两文件各自渲染同一布局组件——以实现时模板重复度决定，倾向抽出 `ArticleView.astro`）。查询统一按字符串比较，避免 `01` vs `1` 与数字/字符串误匹配。

sitemap 排除 `/post/`：在现有 `serialize` 里对含 `/post/` 的条目返回 `undefined`（`@astrojs/sitemap` 支持），比加 `filter` 更贴近现有代码风格。

站内默认链接指向短地址（用户确认）：`PostList` 与搜索结果 `url` 默认用 `/post/{id}/`，无 id 回退 slug；sitemap、canonical、`llms.txt`、摘要接口保持 slug 口径（收录权重不分散）。

### 5. 回填脚本：用 `gray-matter` 读，用“行插入”写

读与校验用 `gray-matter`（`js-yaml` 底层，正确处理正文 fence 内 `---`），解决现有正则在正文含 `---` 时误删除的隐患（已实测 4 篇正文含行首 `---`）。写回时确认 frontmatter 合法后，在 `---` 首行之后插入 `id: <n>` 一行；有 `abbrlink` 的行在继承值后删除，保证除新增/删除行外逐字节不变。无 frontmatter 文件跳过并报告。

hash 算法：有合法 `abbrlink` 的 22 篇文章直接继承其值（9~10 位，已验证零重复，保住 Hexo 短链记忆）；无 `abbrlink` 的 9 篇用 `cyrb53(slug)` 取 53 位 → 映射到 9 位十进制（`100000000–999999999`，无前导零），全量建集校验，冲突则换 seed 重算直至唯一。9 位在千篇规模下碰撞可忽略，且人类可读易分享。输入固定用 slug（文件名派生值），标题/日期等易变字段不用。

### 6. `create-post.mjs` 同步产出 id

新文章模板补齐收敛后 schema 的规范字段（含 `description`），并复用同一 hash 函数当场分配 `id`，避免新文章再次出现无 id。hash 函数抽为脚本间共享的小模块。

### 7. 解析收敛：body 语义已实证，直接删正则

经本机 Astro 源码确认（`vite-plugin-markdown/content-entry-type.js:6-14`，`body: parsed.content.trim()`）+ 实测（卡顿篇 `stripFrontmatter` 误删 623 字符整节）：`entry.body` 入库时已剥离 frontmatter，两处 `stripFrontmatter` 直接删除，无需探针、无需 `gray-matter` 替代。

搜索清洗链改 mdast 取 text 节点：复用 `scripts/count-words.mjs:39-72` 的 `remarkParse` + AST walk 模式（同依赖零新增），`sanitizeMarkdownForSearch` 签名与 `search-index.json` 结构不变，输出冻结（见 spec“纯文本输出协议稳定”与搜索场景）。

`injectPostIndex` 的 `## Posts` 正则改按行扫描：定位 `## Posts` 行到下一个 `^## ` 行切片替换，三分支语义不变，输出逐字节一致。

备选（ rejected ）：引入 dayjs 重写日期解析——L1 的 `z.coerce.date()` 已消灭全部解析需求，仅剩 `Intl` 格式化一行；dayjs 零收益多依赖。相对时间（如“3 天前”）如未来需要再单独立项。

备选（ rejected ）：`cover` 改用官方 `image()` schema helper——`image()` 只处理经 Vite 导入的站内图片，本站 cover 是 `public/` 绝对路径、仅作 og meta URL 字符串，管线处理不了；保持 `string`。

### 8. 图片开关删除：恒输出 `/cdn-img` + dev 中间件回退

`remarkImageCdn` 的 `{ cdn }` 选项与 `astro.config.mjs` 的 `NETLIFY/NETLIFY_DEV` 读取一并删除，插件恒输出 `/cdn-img/...`。新增开发期集成（`astro:server:setup` 钩子注册 Vite 中间件）：请求路径以 `/cdn-img/` 开头时，重写到 `/images/` 同路径，由 `public/images` 静态提供。该钩子只在 `astro dev` 运行，`astro build` 与 `netlify dev`（后者跑真实 CDN 仿真）均不受影响。

备选（ rejected ）：dev 启动前扫描图片 hash 与 CDN 缓存比对同步——Image CDN 按请求实时转换、边缘缓存、部署原子性已由平台保证（新部署自动重算），不存在需要同步的清单；该机制是多余复杂度。

备选（ rejected ）：URL 直写 `/.netlify/images?...` 并删 `/cdn-img` 重定向——URL 冗长且分散在全部历史 HTML 中，可读性与可维护性不如保留短别名。

### 9. 图片管线加固：校验只告警不中断，远程本地化只动高危 4 处

可达性校验用 warn 而非构建失败：图片是内容层，作者可能先提交文字后补图，error 会阻塞起草流程；warn + 数据修复任务足以收敛（实测损坏点：正文 6 处含 1 裸 HTML、frontmatter 11 处、另有 1 高危远程源已失效，实施阶段一次性修完）。

实测结论（构建缓存与 warn 可见性）：内容渲染按文件内容摘要缓存，真实存储在 `node_modules/.astro/data-store.json`（非根目录 `.astro/`）；只有内容变化的文件才会重跑 remark，warn 只在重渲染时输出。`astro dev` 下全量输出（主进程同步），`astro build` 下仅输出变更文件的 warn。因此 remark 层 warn 视为 dev 时即时反馈，`image-reference-check`（构建完成钩子，主进程执行，全量扫描 frontmatter + dist `/cdn-img`）作为每次构建的确定性保证。

`loading="lazy" decoding="async"` 直接写进 `remarkKeepImageAsHtml` 的输出模板，一处改全站生效（about 页 avatar 已有 `loading="lazy"` 先例；文章首屏大图同样受益，无需首屏例外）。

远程本地化只动 4 处必断/超大的（`vercel.app/_astro` hash 资源、`nextjs.org/_next/image?w=3840`）：ax1x 图床 13 处量大且暂稳定，列观察暂不动，避免把变更撑大。

备选（ rejected ）：改用 `astro:assets` 全管线——需 ESM import 图片、改 Markdown 约定、与 Netlify CDN 架构冲突，收益不及迁移成本。

### 11. 图片失败兜底：客户端脚本捕获 error 事件，占位样式只复用现有 token

官方无内置图片 fallback 组件，推荐做法即标准 `<script>` + `addEventListener`（见 `client-side-scripts` 指南），与站内 `mermaid-init.ts` 模式一致：新增 `src/scripts/img-fallback-init.ts`，由 `ArticleView.astro` 以 `<script>import ...</script>` 引入，随模板两路由生效。

实现约束（写进任务验收，不写进 spec）：监听范围限定 `.markdown-content img`，不碰头像与背景图；`error` 事件不冒泡，须用捕获阶段监听 + 首屏扫描（`complete && naturalWidth === 0` 覆盖缓存失败）；占位块保留原 `alt` 为文本内容，设最小高度避免布局塌陷。样式映射：边框/阴影取 `--color-brand-soft` + `--shadow-low`，底色取 `--color-surface-2`，圆角取 `--radius-card`，文本取 `--color-text-muted`；明暗主题由 token 自动跟随（`index.css:78` 深色覆盖），不新增色值。

备选（ rejected ）：逐图写内联 `onerror`——经 `remarkKeepImageAsHtml` 模板批量加属性可行，但内联处理器难维护且与 CSP 趋势冲突；集中脚本一次处理全站。

备选（ rejected ）：失败图直接 `display: none`——造成布局跳变且丢失 alt 信息；占位块保留位置与文本。

### 10. 测试体系：四层 projects，门禁只锁 node 侧

`vitest.config.ts` 配四个 project：`unit`（纯函数，含现有 summary + sonnet 套件零改动）、`integration`（fixture 全链路 + dist 产物断言）、`e2e`（静态服务 + 断言，`test:e2e`）、`vrt`（系统 Chrome CDP 截图 + 自研 PNG 对比，`test:visual`）。`pnpm test` 默认只跑前两层（快、零浏览器依赖）；`test:e2e` / `test:visual` 手动触发，需先 `pnpm build`。

E2E/VRT 共用一个 preview 服务（setup 拉起 dist 静态服务，跑完销毁）。preview 是纯静态服务，不存在 `netlify.toml` 重定向与 Image CDN——CDN 跳转只走 `netlify dev` 人工抽查，不硬塞进自动化。

覆盖率（`@vitest/coverage-v8` 新依赖，thresholds 写 config）：只对 unit+integration 设 lines/functions/branches ≥70%，不达标即失败。浏览器端覆盖率不可靠，E2E 10 场景 + VRT 3 场景用清单勾选验收，不写进 config。

VRT 基线政策：Windows + chromium + 1280×720 单环境，基线图 `tests/vrt/__screenshots__/` 入库；首批 3 场景（Redis 篇正文区、首页 PostList、分类页列表区），时间元素 mask，文本区阈值放宽；`/music`、AiSummary 区、全页截图、远程图文章首批排除。

实施记录（零依赖路线）：`playwright` npm 包因本机 pnpm link 阶段与编辑器语言服务的文件句柄冲突无法安装（`vitest_tmp_*` scandir ENOENT，多次重试一致；Linux/CI 不受影响）。e2e 改用 `node:http` 静态服务 + `fetch` 断言（10/10 自动化，其中搜索用真实 `searchPosts` + 真实索引），`/music` 的 JS 零报错留手动控制台确认；vrt 改用系统 Chrome（headless + CDP，Node 22 内置 WebSocket）截图 + 自研 PNG 解码对比（`tests/vrt/helpers/`，仅 node 内置模块）。待 pnpm 锁释放后可迁回 playwright/toMatchScreenshot，场景口径不变（`VRT_UPDATE=1` 重新生成后评审提交）。

微 loop 协议（流程约束，非口号）：每个实施任务按“复现测试先红 → 修 → 变绿 → 对照 spec 场景号”四步走，任务验收行必须写明对应场景（如“对应 content-schema/无正则剥离-卡顿回归”），缺场景号即任务未完成。

## Risks / Trade-offs

- [Risk] `z.string().optional()` 的 `asString` 预处理把一切转字符串，日期改 `z.coerce.date()` 后历史脏日期（如 `2026-13-99`）会让构建失败 → Mitigation：先在分支跑 `astro build` 收集全部报错，修数据后再合入；这正是想要的效果（早暴露），但需要预留修数据时间。
- [Risk] 新增必填感知的 `render()` 产物被 `summary`/`llms` 链路依赖 → Mitigation：`formatPostMarkdown` 的输出格式（`# 标题` / `> 描述` / `Published:` / 正文）视为外部协议，`summary.mts` 的 50k 截断与 slug 校验不动；重构后用快照测试锁住输出。
- [Risk] `gray-matter` 需新增依赖 → Mitigation：只放 `devDependencies`，脚本仅构建/维护期运行，不进客户端包；`.npmrc` hoisted 与补丁不受影响（纯新增包）。
- [Risk] 双 URL 被搜索引擎分散收录 → Mitigation：id 页 canonical 指回 slug + sitemap 排除（规格已定），上线后用 Search Console 验证。
- [Risk] `astro preview` 下 Markdown 图片 404（静态文件服务不跑集成钩子）→ Mitigation：文档注明 preview 限制，图片验证以 `pnpm dev` / `netlify dev` 为准；preview 仅用于验证无图页面结构。
- [Trade-off] `keywords` 逗号字符串兼容保留在 schema preprocess 里，schema 看起来比理想状态“脏” → 接受：换来 7 篇历史文件零改写；单数别名已删除，不留尾巴。

## Migration Plan

0. 图片开关删除先行（独立提交）：`remarkImageCdn` 恒输出 `/cdn-img` + 开发期回退中间件 + 文档更新（README 与 AGENTS.md 图片章节，含 preview 限制）；`pnpm dev` / `netlify dev` / `pnpm build` 三处验证图片正常。回滚即 revert 该提交，开关逻辑恢复。
1. Schema 先行（`id` optional，非 strict 起步）：`astro build` 全绿，行为零变化。
2. 数据修复提交（`tgs→tags`、`dat→date`、`index_img` 删行）→ 回填脚本试运行（dry-run）→ 正式写 id（含 `abbrlink` 继承与删行）→ 开启 `.strict()`，每步 `astro build` 验证。
3. 共享查询辅助 + `/post/[id].astro` + sitemap 排除 + canonical；`dev`/`preview`/预发三处抽查图片 CDN 与音频。
4. 删除三处正则与重复日期/别名逻辑，换 AST/结构化实现；快照测试锁 `search-index.json` 与 `.md` 输出。
5. 更新 `create-post.mjs` 模板；全量 `pnpm test` + `pnpm build`。
6. 回滚：每步独立提交；id 路由出问题只删路由文件并 revert sitemap 改动，slug 体系自始不受影响。

## Open Questions

- `llms.txt` 的 `## Posts` 索引是否需要追加 id 短链行？默认否（保持 slug 口径），可在评审时决定，不影响实现结构。
- `ArticleView` 抽取粒度（整页抽 vs 只抽 article 段）待看到模板重复度后定，不影响规格。

## 附录 A：Schema 定义（规范性，编码以本附录为准）

校验后形态的属性表。输入容忍列描述 L1 在校验前做的归一；归一后形态必须精确符合本表。

| 属性 | 类型（校验后） | 必填 | 输入容忍 / 归一 | 说明 |
|---|---|---|---|---|
| `title` | `string`（`minLength: 1`） | 是 | — | 31/31 篇全有 |
| `date` | `string`（`date-time`） | 是 | `Date` 实例与 `YYYY-MM-DD HH:mm:ss` 字符串均 coerce 为 ISO；非法值报错 | 25 篇 YAML 自动解析为 `Date`，5 篇为空格分隔字符串 |
| `updated` | `string`（`date-time`） | 否 | 同 `date` | 现无使用，预留 |
| `description` | `string` | 否 | `null` → 缺失 | 1 篇空值、1 篇缺失，均放行 |
| `cover` | `string` | 否 | `null` → 缺失 | 仅 TRAE 篇，`ogImage` 在用 |
| `banner_img` | `string` | 否 | — | 12 篇，为未来文章封面功能保留 |
| `keywords` | `string[]`（缺失默认 `[]`） | 否 | 逗号分隔字符串 → 数组，去空白去空项 | 7 篇为逗号字符串，为未来关键词筛选保留 |
| `categories` | `string[]`（缺失默认 `[]`） | 否 | 逗号分隔字符串 → 数组，去空白去空项 | 31 篇全为数组 |
| `tags` | `string[]`（缺失默认 `[]`） | 否 | 同上 | 修复 `tgs` 拼写后 31 篇全有 |
| `id` | `integer`（`> 0`） | 否 | — | 22 篇继承 `abbrlink`，9 篇新生成 9 位数 |

已移除的键（`.strict()` 拦截，出现即构建失败）：`index_img`、`abbrlink`（值迁移为 `id` 后删行）、`category` / `tag` 单数别名、`tgs` / `dat` 拼写错误、其他一切未声明键。

```json
{
  "$schema": "https://json-schema.org/draft/2020-12/schema",
  "title": "PostFrontmatter",
  "type": "object",
  "required": ["title", "date"],
  "properties": {
    "title": { "type": "string", "minLength": 1 },
    "date": { "type": "string", "format": "date-time" },
    "updated": { "type": "string", "format": "date-time" },
    "description": { "type": "string" },
    "cover": { "type": "string" },
    "banner_img": { "type": "string" },
    "keywords": { "type": "array", "items": { "type": "string" }, "default": [] },
    "categories": { "type": "array", "items": { "type": "string" }, "default": [] },
    "tags": { "type": "array", "items": { "type": "string" }, "default": [] },
    "id": { "type": "integer", "exclusiveMinimum": 0 }
  },
  "additionalProperties": false
}
```

```ts
import { z } from 'astro/zod';

// 空值归一：null → undefined（description/cover 存在空值写法）
const optionalString = z.preprocess(
  (v) => v ?? undefined,
  z.string().optional(),
);

// 数组归一：缺失 → []；数组 → 去空白去空；字符串 → 逗号切分
const stringArray = z.preprocess(
  (v) => {
    if (v === undefined) return [];
    if (Array.isArray(v)) return v.map((x) => String(x).trim()).filter(Boolean);
    return String(v)
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
  },
  z.array(z.string()),
);

schema: z.object({
  title: z.string().min(1),
  date: z.coerce.date(),
  updated: z.coerce.date().optional(),
  description: optionalString,
  cover: optionalString,
  banner_img: optionalString,
  keywords: stringArray,
  categories: stringArray,
  tags: stringArray,
  id: z.number().int().positive().optional(),
}).strict()
```

注：JSON Schema 描述的是归一后的校验形态；归一本身（`Date` 实例、空格日期、`null`、逗号字符串）只在 zod 层实现，不在 JSON Schema 表达范围内。
