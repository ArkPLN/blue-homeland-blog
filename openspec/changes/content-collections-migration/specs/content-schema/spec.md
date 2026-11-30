# Spec Delta

## Purpose

定义 posts 内容集合的 frontmatter 字段契约、类型归一与分层职责，让缺失或非法字段在构建期就报错，而不是在页面渲染、搜索、摘要时静默产生错误结果；拼写错误的键名同样在构建期暴露。

## ADDED Requirements

### Requirement: frontmatter 字段类型契约

系统 SHALL 用 Zod schema 校验每篇 posts 文章的 frontmatter：`title` 为非空字符串、`date` 为可解析日期，二者缺失或非法时构建失败；`description`、`cover`、`banner_img` 为可选字符串且容忍空值；`updated` 为可选日期；`categories`、`tags`、`keywords` 统一为字符串数组，缺失时默认为空数组；`id` 为可选正整数。

#### Scenario: 字段齐全的文章通过校验

- **WHEN** 一篇文章的 frontmatter 包含合法标题、日期、分类数组、标签数组与数字 id
- **THEN** 构建成功，且页面、列表、搜索均使用校验后的值渲染

#### Scenario: 缺失必填字段构建失败

- **WHEN** 一篇文章缺失标题或缺失日期
- **THEN** 构建期报错并指出文件名与缺失字段，不生成该文章页面

#### Scenario: 非法日期与非法 id 构建失败

- **WHEN** 一篇文章的日期无法解析为合法日期，或 id 为非正整数
- **THEN** 构建期报错并指出文件名

#### Scenario: 空值描述不报错

- **WHEN** 一篇文章的 description 为空值或整键缺失
- **THEN** 构建成功，该文章渲染时无描述文本

### Requirement: 未知字段严格拦截

Schema SHALL 拒绝一切未声明的键：拼写错误的键名（如 `tgs`、`dat`）与已废弃的键名（如 `index_img`、`abbrlink`）出现时构建失败并指出文件名。

#### Scenario: 拼写错误被拦截

- **WHEN** 一篇文章写了 `tgs` 而非 `tags`
- **THEN** 构建期报错，错误信息包含文件名与未知键名

#### Scenario: 废弃键名被拦截

- **WHEN** 一篇文章仍带有 `index_img` 或 `abbrlink`
- **THEN** 构建期报错，提示该键已废弃

### Requirement: 分类标签关键词归一

系统 SHALL 同时接受数组与逗号分隔字符串写法并归一为字符串数组，前后空白被去除；不设单复数别名，`category` / `tag` 单数形式 SHALL 被上一条严格拦截。

#### Scenario: 字符串写法等价于数组写法

- **WHEN** 一篇文章写 `tags: "A, B"` 而另一篇写 `tags: ["A", "B"]`
- **THEN** 两篇文章在标签页归入同一个标签分组

#### Scenario: 单数别名被拒绝

- **WHEN** 一篇文章使用 `category` 表示分类
- **THEN** 构建期按未知字段报错

### Requirement: 数字文章标识字段

系统 SHALL 为每篇文章提供可选的数字文章标识 `id`，取值为正整数；缺失时所有现有按 slug 工作的功能保持原行为。

#### Scenario: 带 id 的文章不影响现有功能

- **WHEN** 一篇文章带有合法数字 id
- **THEN** 其 slug 页面、搜索结果、llms 索引、摘要接口的输出与不带 id 时一致

#### Scenario: 历史 abbrlink 值被 id 继承

- **WHEN** 回填完成后检查曾带有 `abbrlink` 的文章
- **THEN** 其 `id` 值等于原 `abbrlink` 值，且文件中不再有 `abbrlink` 行

### Requirement: 分层职责

解析 SHALL 按三层分工：L1 Schema 层负责类型校验、归一与严格拦截；L2 Query 层只消费类型化结果，不再做逗号切分、别名合并、日期兼容；L3 Render 层只做展示映射。任何运行时类型分支与正则剥离 SHALL NOT 出现在 L2/L3。

#### Scenario: Query 层无兼容逻辑

- **WHEN** 检查 `getAllPosts` 及其调用链
- **THEN** 其中无逗号切分、无单复数别名合并、无日期字符串兼容代码，输入的分类与标签恒为数组

#### Scenario: 无正则剥离 frontmatter

- **WHEN** 检查搜索索引与 `.md` 文本输出链路
- **THEN** 其中无线 `^---` 正则剥离 frontmatter 的代码，统一消费 L1 校验后的结构化字段

#### Scenario: 正文分隔线不受损

- **WHEN** 构建后检查卡顿排查实录文章的 `.md` 输出与搜索索引
- **THEN** `.md` 输出包含“火焰图分析”一节完整正文，搜索索引的 content 字段包含该节文本（回归：曾被 `stripFrontmatter` 误删 623 字符）

#### Scenario: 搜索文本来自 AST 提取

- **WHEN** 检查 `search-index.json` 的 content 字段
- **THEN** 其中无代码围栏标记、无 Markdown 图片与链接语法、无 HTML 标签，仅保留正文文本

### Requirement: 日期显示统一

日期解析 SHALL 只发生在 L1（`z.coerce.date()`）；L2/L3 的五处日期解析与格式化重复代码（`normalizeDateInput`、`formatDate`、`toTimestamp`、`compareByDateDesc` 中的 `Date.parse`）SHALL 收敛为一个共享的日期格式化函数，排序直接用时间戳数值比较。

#### Scenario: 各页面日期一致显示

- **WHEN** 同一篇文章出现在文章页、列表页、搜索结果中
- **THEN** 三处显示的日期一致，且均为合法日期的本地化格式，不出现“未知”或原文回退

#### Scenario: 异常日期在构建期拦截

- **WHEN** 某篇文章日期非法
- **THEN** 构建失败，页面上不出现“未知日期”，列表排序不受非法值污染

### Requirement: 纯文本输出协议稳定

`formatPostMarkdown` 的输出形状 SHALL 冻结为：`# 标题`、`> 描述`（有则）、`Published: 日期`（有则）、去 frontmatter 后的正文原样拼接，各部分以空行分隔；实现上直接取 L1 字段与 `entry.body`，不再经过任何正则处理。

#### Scenario: 输出形状与基线一致

- **WHEN** 重构后重新构建并对比基线快照
- **THEN** 任选 3 篇的 `/posts/{slug}.md` 输出与基线逐字节一致

#### Scenario: 正文原样保留

- **WHEN** 检查含行首 `---` 分隔线的文章的 `.md` 输出
- **THEN** 输出包含分隔线之后全部正文，无缺节

### Requirement: 历史遗留字段处置

`banner_img`、`keywords` SHALL 保留为合法可选字段（分别为未来文章封面与关键词筛选功能预留）；`index_img` SHALL 从合法字段中移除。任何当前无消费者的新字段 SHALL NOT 加入 schema。

#### Scenario: 保留字段通过校验

- **WHEN** 一篇文章带有 `banner_img` 或 `keywords`
- **THEN** 构建成功，`keywords` 逗号字符串被归一为数组

#### Scenario: 历史文件收敛后全量通过严格校验

- **WHEN** 数据修复提交完成后运行 `pnpm build`
- **THEN** 无未知字段报错，构建成功
