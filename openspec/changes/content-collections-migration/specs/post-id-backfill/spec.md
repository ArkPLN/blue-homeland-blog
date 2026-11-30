# Spec Delta

## Purpose

为 posts 目录下全部已有 Markdown 文件一次性补齐唯一数字文章标识，让每篇文章拥有与文件名无关的稳定短标识，供短链路由使用。

## ADDED Requirements

### Requirement: frontmatter 安全读写

脚本 SHALL 用成熟的 YAML frontmatter 解析库读写文件，只增补缺失的 id 字段，不改变其他字段的值、键顺序、正文一个字节；无 frontmatter 的文件 SHALL 被跳过并报告，而不是被改写。

#### Scenario: 正常文件追加 id

- **WHEN** 对一篇缺失 id 且 frontmatter 合法的文章运行脚本
- **THEN** 文件新增一行 `id` 字段，其余内容逐字节不变，再次运行脚本时该文件不再被修改

#### Scenario: 无 frontmatter 文件被跳过

- **WHEN** 某 md 文件没有 frontmatter
- **THEN** 脚本不修改该文件，并在报告中列出文件名

#### Scenario: 正文含分隔线不受损

- **WHEN** 某文章正文包含 `---` 水平线或围栏代码块
- **THEN** 脚本正确识别真正的 frontmatter 边界，正文不受损

### Requirement: id 继承历史 abbrlink

脚本 SHALL 按以下优先级为每篇文章确定 id：已有合法 `abbrlink` 的文章直接采用其值，并删除文件中的 `abbrlink` 行；无 `abbrlink` 的文章按 slug 生成新 9 位十进制数字 id；已存在合法 `id` 的文件 SHALL 跳过。确定后全量校验唯一性，发现重复 MUST 重新生成直至全量唯一。

#### Scenario: 有 abbrlink 的文章继承旧值

- **WHEN** 对带有 `abbrlink: 3712793328` 的文章运行脚本
- **THEN** 文件新增 `id: 3712793328` 一行并删除 `abbrlink` 行，其余字节不变，再次运行该文件不再被修改

#### Scenario: 无 abbrlink 的文章生成新 id

- **WHEN** 对无 `abbrlink` 且无 `id` 的文章运行脚本
- **THEN** 文件新增一个 9 位十进制 `id`，且与全量已有 id 无重复

#### Scenario: 幂等执行

- **WHEN** 对已全部带 id 且无 `abbrlink`、`index_img` 残留的 posts 目录再次运行脚本
- **THEN** 没有任何文件被修改，脚本报告 0 新增

#### Scenario: 重复 id 被纠正

- **WHEN** 两篇文章带有相同 id 值
- **THEN** 脚本为其中一篇重新生成不冲突的 id，并报告冲突与新值

#### Scenario: id 长度与稳定性

- **WHEN** 脚本为文章生成新 id
- **THEN** id 为至少 8 位十进制数字，且同一 slug 重复生成得到同一值（改名视为新文章，允许 id 变化）

### Requirement: 可评审的执行报告

脚本 SHALL 输出人类可读的执行报告，包含扫描文件数、新增数、跳过数（含原因）、冲突处理明细；任何写入失败 MUST 以非零退出码结束且不留下半写文件。

#### Scenario: 报告完整可审计

- **WHEN** 脚本执行完毕
- **THEN** 控制台报告包含上述四类数字，失败时退出码非零
