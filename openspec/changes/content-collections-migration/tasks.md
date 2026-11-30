# Tasks

## 0. 图片开关删除（方案 A，前置独立提交）

- [x] 0.1 删除 `remarkImageCdn` 的 `{ cdn }` 选项与 `astro.config.mjs` 的环境变量读取，恒输出 `/cdn-img/...`，两次构建（带/不带 `NETLIFY=true`）产物图片地址无差异
- [x] 0.2 新增开发期集成的 Vite 回退中间件（`/cdn-img/*` → `/images/*`），`pnpm dev` 下文章图片正常加载且内容与源图一致
- [x] 0.3 `netlify dev` 下抽查图片经 `/.netlify/images` 返回转换后内容，`netlify.toml` 重写规则无改动
- [x] 0.4 更新 README 与 AGENTS.md 图片章节（含 preview 限制说明），`pnpm build` 全绿

## 1. 基线锁定与语义探针

- [x] 1.1 记录 `search-index.json` 与任选 3 篇 `/posts/{slug}.md` 输出快照，`pnpm build` 全绿作为基线
- [x] 1.2 写一次性探针确认 `entry.body` 是否含 frontmatter，并确认 `getEntry` 对自定义 `generateId` 的可用性，输出结论到任务备注
- [x] 1.3 为 `injectPostIndex` 与 `formatPostMarkdown` 补回归测试并验证 `pnpm test` 全绿

## 2. Schema 收敛（content-schema）

- [x] 2.1 `z` 导入统一为 `astro/zod`，`pnpm build` 验证产物无变化
- [x] 2.2 新 schema 落地（title/date 必填，id/其余 optional，分类标签关键词归一 preprocess，单数别名删除，非 strict 起步），`pnpm build` 全绿且输出快照与基线一致
- [x] 2.3 分类/标签/日期归一收敛到 schema 层，删除 `[slug].astro`、`posts.ts`、`PostList.astro` 中的重复实现（逗号切分、别名合并、三处日期兼容），分类/标签页快照验证一致
- [x] 2.4 数据修复提交：Moetalk 篇 `tgs→tags`、NestJS 序列化篇 `dat→date`、12 篇删除 `index_img` 行，diff 逐行确认仅涉及这些行
- [x] 2.5 开启 `.strict()`，`pnpm build` 全绿；造一个临时 `tgs` 键验证构建失败（验证后删除），证明拼写拦截生效

## 3. 回填脚本（post-id-backfill）

- [x] 3.1 添加 `gray-matter` 到 devDependencies，`pnpm install` 验证成功
- [x] 3.2 实现 hash 模块（`cyrb53(slug)` → 9 位十进制），单元测试验证同一输入稳定输出、无前导零
- [x] 3.3 实现回填脚本（读 gray-matter、写行插入、有 abbrlink 则继承并删该行、无则生成新 id、幂等跳过、全量唯一校验、执行报告、非零退出码），dry-run 在副本目录验证报告正确
- [x] 3.4 正式运行回填并提交 `posts/*.md` diff，逐文件确认除 `id` 新增与 `abbrlink` 删除行外无字节变化，`pnpm build` 全绿

## 4. 短链路由（post-id-routing）

- [x] 4.1 实现共享查询辅助（按字符串匹配 `data.id`），单元测试覆盖数字/字符串、`01` vs `1`、不存在 id
- [x] 4.2 新增 `src/pages/post/[id].astro`（复用文章模板，无 id 文章不生成页面），`pnpm build` 验证短地址 200 且与 slug 页内容一致
- [x] 4.3 短地址页输出指向 slug 页的绝对 `rel="canonical"`，抓取 HTML 验证
- [x] 4.4 sitemap 排除 `/post/` 条目，构建产物中验证 sitemap 无短地址且 slug 地址齐全
- [x] 4.5 AiSummary 在短地址页复用 slug 请求摘要，页面交互验证摘要正常加载
- [x] 4.6 站内默认链接切短地址（`PostList` + 搜索结果 `url`，无 id 回退 slug），构建验证列表页链接形态、`search-index.json` url 字段、sitemap/canonical/llms 口径不变

## 5. 解析收敛与模板更新

- [x] 5.1 删除 `post-markdown.ts` / `search.ts` 的 `stripFrontmatter` 正则，改用 `entry.body` 直接拼接，卡顿篇回归验证（`.md` 输出含“火焰图分析”整节），快照验证其余输出一致
- [x] 5.2 搜索清洗链改用 AST 提取（复用 `count-words.mjs:39-72` 的 `remarkParse` + walk 模式），`search-index.json` 快照验证无围栏/图片语法/HTML 标签，客户端搜索手动验证
- [x] 5.3 `injectPostIndex` 正则改按行扫描（三分支语义不变），构建前后 `llms.txt` 的 `## Posts` 块逐字节一致
- [x] 5.4 五处日期代码收敛为共享 `formatPostDate(Date)` + `getTime()` 排序，删除 `normalizeDateInput`/`toTimestamp`/`formatDate`/`compareByDateDesc` 中的解析逻辑，三处页面日期显示一致
- [x] 5.5 更新 `create-post.mjs` 模板（规范字段 + 自动分配 id），新建一篇验证 frontmatter 合法且构建通过（验证后删除该文章）

## 6. 全量验证

- [x] 6.1 `pnpm test` 全绿，`pnpm build` 全绿，`llms.txt` / `search-index.json` / `.md` 接口抽查正常
- [x] 6.2 `pnpm dev`、`pnpm preview`、Netlify 预发三处抽查 slug 页、短地址页、图片 CDN、音频播放一致

## 7. 图片管线加固（image-pipeline）

- [x] 7.1 `remark-image-cdn` 加源图存在性校验（缺失 warn 含文件名与路径），`pnpm build` 验证已知 4 处正文引用触发警告、正常引用无警告
- [x] 7.2 `cover`/`banner_img` 纳入存在性校验，`pnpm build` 验证缺失的 og 图片触发警告
- [x] 7.3 `remarkKeepImageAsHtml` 输出加 `loading="lazy" decoding="async"`，空 alt 输出警告，dist HTML 抽查验证
- [x] 7.4 高危远程图本地化（`vercel.app/_astro` ×2、`nextjs.org/_next/image` ×2 下载到 `public/images` 并改相对引用），构建产物验证无该类 URL 且图片经 `/cdn-img/` 输出
- [x] 7.5 数据修复：补齐或删除已知损坏引用（正文 4 处、frontmatter 9 处），`pnpm build` 验证零图片警告
- [x] 7.6 图片失败占位回退：新增客户端脚本（捕获阶段监听 `.markdown-content img` error + 首屏扫描，失败替换为 token 占位块并保留 alt 文本），`ArticleView` 接入，`pnpm dev` 下用缺失图文章验证占位出现且正常图不受影响，`pnpm build` 全绿

## 8. 测试体系（vitest projects + 门禁）

- [x] 8.1 新增 `vitest.config.ts`（unit/integration/e2e/vrt 四 project）与 `test:unit` / `test:integration` / `test:e2e` / `test:visual` / `test:coverage` 脚本，`pnpm test` 跑既有套件全绿且语义不变
- [x] 8.2 unit：日期收敛（`formatPostDate` + 排序）与冗余回退删除的测试，对应 content-schema/日期显示统一
- [x] 8.3 unit：`formatPostMarkdown` 卡顿回归（ outputs 含“火焰图分析”）+ `sanitize` AST 版 + remark 四插件 + `injectPostIndex` 行扫描 + dev 中间件 + id 查询辅助 + hash 模块
- [x] 8.4 integration：`tests/fixtures/` 三件套全链路快照 + dist 门（search-index/`.md`/llms/sitemap/img 属性）+ schema 负例（`tgs`/`index_img` 抛错），`pnpm build` 后跑全绿
- [x] 8.5 e2e：preview 服务生命周期 + 10 场景（2 内容一致/3 canonical/4 404/5 `.md`/7 sitemap/8 图片属性，其余 smoke），`test:e2e` 全绿
- [x] 8.6 vrt：3 场景基线提交入库（mask 时间、文本阈值放宽），`test:visual` 全绿；`/music`/AiSummary 区/全页截图明确排除
- [x] 8.7 覆盖率门禁：`@vitest/coverage-v8` + thresholds 三项 ≥70%，`test:coverage` 不达标即失败；E2E/VRT 按场景清单勾选验收
