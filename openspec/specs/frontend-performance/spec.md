# frontend-performance Specification

## Purpose

定义前端重构与新风格迁移各阶段的性能基线、Core Web Vitals 目标、资源预算、加载与渲染优化、按需加载约束以及 Chrome DevTools MCP 的采集、分析、记录与比对流程，使代码清理与视觉换装同步产生可验证的加载、交互与布局稳定性改进。

## Requirements

### Requirement: 分阶段性能测量与比对

系统 SHALL 使用 Chrome DevTools MCP 对本地生产构建在固定阶段采集性能数据：基线、当前前端体系重构完成后、新风格分步迁移的关键步骤完成后与最终验收。测量 MUST 使用相同的本地生产预览服务、路由集合、设备视口、网络与 CPU 节流条件、主题与减少动态效果配置；每个加载与交互场景 SHALL 连续采集 3 次并取中位数，同时保留每次原始 trace 或结构化 trace 记录。原始 trace（或当 Chrome DevTools MCP 服务端因 workspace root 限制拒绝 `filePath` 写入时，不传 `filePath` 采集并保存的完整结构化输出，含指标、Insight、网络请求与控制台摘要）SHALL 保存到 `.tmp/performance/<stage>/`，指标、主要 Insight、网络资源摘要与结论 SHALL 写入 `docs/performance-report.md`。阶段间比对 MUST 同时记录绝对值与相对变化，最终报告 MUST 并列展示基线、重构后与最终三阶段结果。

#### Scenario: 基线采集先于任何代码修改

- **WHEN** 在修改源码前建立性能基线
- **THEN** `docs/performance-report.md` 记录首页、含本地图片的文章页与关于页在移动端和桌面端的指标、网络请求摘要与主要性能 Insight，原始 trace 已保存

#### Scenario: 重构完成后核对性能

- **WHEN** 当前前端体系重构完成
- **THEN** 使用相同协议重新采集并记录重构后结果，外部域名请求为 0，CLS 不超过 0.1，原有良好指标不出现超出预算或相对基线的明显回退

#### Scenario: 风格迁移关键步骤后复核

- **WHEN** 新风格迁移完成基础外壳与背景更换或完成文章页换装
- **THEN** 对首页移动端执行快速 trace 与网络请求检查，确认没有引入新的长任务、布局偏移、外部请求或超预算的图片传输

#### Scenario: 最终比对可供审查

- **WHEN** 进入最终测试验证
- **THEN** 报告按基线、重构后、最终三列展示各场景 LCP、CLS、INP、TBT、总传输量与请求数，并列出已关闭与保留的 DevTools Insight

### Requirement: Core Web Vitals 与资源预算

站点 SHALL 在锁定的实验场景满足以下预算：移动端实验配置（390×844、DPR 3、触摸、Slow 4G、CPU 4x 降速、浅色主题）下首页与文章页 LCP ≤ 2.5 秒、CLS ≤ 0.1、代表性交互 INP ≤ 200 毫秒、初始加载 TBT ≤ 200 毫秒；桌面端实验配置（1440×900、DPR 1、无网络节流、CPU 1x）下首页与文章页 LCP ≤ 2.0 秒、CLS ≤ 0.1。每个页面的初始路由 JavaScript SHALL ≤ 60KB gzip，初始 CSS SHALL ≤ 30KB gzip，初始请求数 SHALL ≤ 20，首屏图片传输 SHALL ≤ 120KB，界面资源外部域名请求 MUST 为 0。搜索索引与 FlexSearch、Mermaid 与 `ba-click-fx` 分包 MUST NOT 出现在初始加载请求中。

#### Scenario: 移动端加载指标达标

- **WHEN** 在移动端实验配置下使用冷缓存加载首页、含本地图片的文章页与关于页
- **THEN** 性能 trace 显示 LCP、CLS 与 TBT 均不超过预算，初始请求数与传输资源符合预算

#### Scenario: 交互延迟达标

- **WHEN** 在移动端实验配置下打开并输入全局搜索、打开外观设置切换主题与开关、首次点击页面触发点击光效、打开移动目录并展开分组后关闭
- **THEN** 交互 trace 与 Insight 显示代表性交互延迟不超过 200 毫秒，首次点击原有操作立即生效

#### Scenario: 初始资源预算达标

- **WHEN** 检查初始加载的网络请求列表与构建产物大小
- **THEN** 初始路由 JavaScript ≤ 60KB gzip、CSS ≤ 30KB gzip、请求数 ≤ 20、首屏图片 ≤ 120KB，且不包含外部域名资源或按需分包

#### Scenario: 桌面端加载指标达标

- **WHEN** 在桌面端实验配置下加载首页与文章页
- **THEN** LCP ≤ 2.0 秒且 CLS ≤ 0.1

### Requirement: 加载与渲染性能优化

前端重构 SHALL 落实以下优化：移除外部字体 CDN 样式表并自托管字体，只加载锁定字重与拉丁子集，首屏圆润展示字体的关键文件使用 `font-display: swap` 并预加载，代码字体不在无代码页面预加载；首页与各页面使用轻量几何背景纹理替代多张场景背景轮播；界面与本地文章图片具备显式宽高或宽高比；AI 摘要异步区域预留稳定占位空间以减少下方正文布局偏移；侧栏折叠使用原生 `<details>` 移除手写脚本；滚动与指针特效不在滚动或渲染过程中执行强制同步布局读取。背景呼吸动画只能改变 `opacity`，并通过隔离或图层提示避免整页重绘。

#### Scenario: 字体加载不阻塞首屏

- **WHEN** 查看首页与文章页的初始网络请求与字体加载
- **THEN** 外部字体 CDN 请求为 0，首屏展示字体文件被预加载且使用 `font-display: swap`，代码字体仅在存在代码内容的页面按需加载

#### Scenario: 背景与图片传输下降

- **WHEN** 对比基线与最终首页首屏图片传输
- **THEN** 多张场景背景轮播已替换为轻量几何纹理，首页首屏背景图片总传输降至 ≤ 40KB，首屏图片总传输 ≤ 120KB

#### Scenario: 图片尺寸避免布局偏移

- **WHEN** 观察首页、关于页与含本地图片文章页的加载过程
- **THEN** 品牌标志、头像、项目横幅与本地文章图片均具有显式宽高或宽高比，图片加载不引起可见布局跳动

#### Scenario: 摘要插入保持布局稳定

- **WHEN** 文章页自动请求 AI 摘要并在预留容器中显示成功结果或失败状态
- **THEN** 摘要容器保持锁定最小高度，内容出现不使正文产生超出 CLS 预算的位移，摘要请求路径与行为保持不变

#### Scenario: 背景动画不阻塞主线程

- **WHEN** 在移动端实验配置下观察页面空闲与滚动期间的 trace
- **THEN** 几何背景动画只改变 `opacity`，主线程没有由背景动画引起的持续长任务或强制同步布局

### Requirement: 按需加载与主线程约束

搜索索引与 FlexSearch、Mermaid 与点击光效引擎 SHALL 保持按需加载：搜索只在查询长度达到 2 后加载；Mermaid 只在页面存在 `pre.mermaid` 时动态导入；点击光效引擎只在首次合格指针操作后加载。交互事件处理 SHALL 保持轻量，不在输入或点击处理函数中执行大数组同步搜索、样式计算或布局读取；搜索查询继续使用现有防抖与懒加载缓存。

#### Scenario: 初始页面不加载重型分包

- **WHEN** 打开首页、文章页、关于页与音乐页并检查初始网络请求
- **THEN** 请求中不包含 FlexSearch、搜索索引 JSON、Mermaid 或点击光效引擎分包

#### Scenario: 交互按需加载分包

- **WHEN** 用户首次打开全局搜索并输入两个字符、打开含 Mermaid 的文章或首次在页面按下指针
- **THEN** 仅在对应操作发生后加载相应分包或索引，后续重复使用命中缓存

#### Scenario: 交互处理不阻塞主线程

- **WHEN** 在移动端 CPU 4x 降速下执行搜索输入、外观设置切换与点击光效首次触发
- **THEN** 事件处理函数不执行同步耗时任务或强制同步布局，交互 trace 中没有由这些处理函数引起的超过 50 毫秒长任务

### Requirement: Chrome DevTools MCP 采集、分析与记录协议

性能采集 SHALL 使用 Chrome DevTools MCP 对本地生产构建服务执行，禁止以开发服务器数据代替。协议 MUST 固定为：使用 `new_page` 或 `navigate_page` 打开本地预览；使用 `emulate` 一次性设置视口、网络、CPU 降速、颜色主题与减少动态效果偏好；页面加载使用 `performance_start_trace`（`reload: true`、`autoStop: true`、`ignoreCache: true` 并保存 `filePath`；当 Chrome DevTools MCP 服务端因 workspace root 限制拒绝 `filePath` 时，不传 `filePath` 采集并将完整结构化输出落盘至 `.tmp/performance/<stage>/`）；通过 `performance_analyze_insight` 检查 LCP 分解、文档延迟、渲染阻塞、布局偏移与网络依赖等主要 Insight；通过 `list_network_requests` 与 `get_network_request` 核对传输大小、资源类型、外部来源与按需分包；通过 `list_console_messages` 确认无页面脚本错误，静态预览下预期的 `/api/summary` 函数不可用响应单独记录且不计为脚本错误。交互延迟使用不自动停止的 trace，在同一次记录中执行锁定交互后再停止并分析。报告 MUST 记录测量配置、场景脚本、原始 trace 或结构化记录路径、指标表、Insight 结论与优化动作。

#### Scenario: 加载 trace 按固定配置采集

- **WHEN** 执行任一阶段的页面加载测量
- **THEN** 使用生产构建与 `performance_start_trace` 冷缓存重载，保存原始 trace，并通过 Insight 分析记录 LCP 子阶段与布局偏移来源

#### Scenario: 网络与按需加载数据可追溯

- **WHEN** 核对初始资源预算与按需加载
- **THEN** 使用 `list_network_requests` 记录请求类型与传输大小，必要时用 `get_network_request` 查看具体资源，结果与预算表一致

#### Scenario: 交互 trace 覆盖代表操作

- **WHEN** 测量 INP 与主线程阻塞
- **THEN** 在不自动停止的 trace 中依次执行锁定的交互脚本，停止后通过 Insight 与长任务记录评估延迟并写入报告

#### Scenario: 控制台无新增错误

- **WHEN** 完成每轮性能采集
- **THEN** `list_console_messages` 无页面脚本错误或非预期资源加载失败；静态生产预览下预期的 `/api/summary` 函数不可用响应单独记录，其余错误先修复再记录指标
