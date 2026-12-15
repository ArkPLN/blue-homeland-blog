# Design

## Context

站点基于 Astro 6 与 Tailwind 4，现有视觉规则集中在 `src/style/index.css`，搜索、AI 摘要等组件包含局部内联样式，页面外壳在首页、分类页、标签页、文章页、关于页与音乐页之间重复。现有测试由 Vitest 单元测试、集成测试、基于静态服务器的端到端测试、系统 Chrome 视觉回归与覆盖率门禁组成。

本次改造的目标行为见 `specs/frontend-visual-system/spec.md`、`specs/click-effects/spec.md` 与 `specs/frontend-performance/spec.md`，动机与范围见 `proposal.md`。设计重点是把全部可预先决定的视觉常量、组件状态、界面文案、布局尺寸、无障碍行为、性能预算与测试取舍在编码前锁定，并按“确认既有基线与性能基线 → 当前前端体系重构 → 核对重构效果 → 新风格分步迁移 → 测试验证与性能终验”五个阶段推进。

## Goals / Non-Goals

**Goals:**

- 先建立足够可靠但不过量的功能、视觉与性能基线，再完成当前前端体系的去重复、解耦、复杂度降低与不改变外观的性能优化，核对重构效果后分步替换为蔚蓝档案风格视觉。
- 通过一个应用外壳承载背景、顶栏、导航与弹窗，减少页面之间的结构重复与状态分散。
- 使用 Chrome DevTools MCP 采集生产构建的 LCP、INP、CLS、TBT 与网络数据，按阶段比对并满足 Core Web Vitals 与资源预算。
- 以语义令牌作为唯一视觉配置来源，同时支持浅色与暗色主题；全部视觉数值在本设计稿中锁定，实施阶段只引用令牌。
- 使用原生 dialog 与 popover 处理顶层交互，避免手写焦点陷阱和顶层覆盖失效。
- 保证键盘、触控、读屏、减少动态效果与窄屏场景下的界面质量。
- 点击光效保持上游默认体验并懒加载，在减少动态效果、设置关闭与页面隐藏时完整释放资源。
- 测试集中在高风险契约：文案保持、页面路由与输出兼容、响应式导航、弹窗焦点、主题与动态偏好、输入保护、光效懒加载与顶层覆盖。

**Non-Goals:**

- 不修改文章 Markdown、frontmatter、文章数据、路由规则、搜索排序算法、AI 摘要接口、Keystatic 配置、Markdown 管线的现有输出语义或 Sonnet 引擎；仅为本地文章图片补充宽高属性。
- 不修改既有界面文案与文章正文；只新增本文“锁定文案表”中列出的控件文字与无障碍名称。
- 不新增文章互动、评论、角色立绘、游戏业务元素、点击音效或营销宣传页面首屏入场动画。
- 不引入前端框架运行时、UI 组件库、CSS-in-JS、浏览器测试框架或滚动动画库。
- 不把所有视觉回归场景扩成完整截图矩阵，也不为纯视觉类名或每个 token 单独编写单元测试。
- 不调整 Node 版本下限；如依赖的 `engines` 声明产生安装阻断，再依据实际工具链证据处理。
- 不把瞬时弹窗开关与折叠状态同步到 URL；它们不属于需要深链接的页面筛选、分页或标签面板。

## 参考规范适用边界与豁免

`web-design-guidelines` 作为通用交互与无障碍基线适用，以下内容明确豁免或不适用：

- 既有文案中的标点写法（例如搜索占位符中的 `...`）由“不修改既有文案”约束冻结，不进行标点替换。
- 站点文章总数约 30 篇、搜索结果限制 8 条，不需要列表虚拟化。
- 全局搜索、移动目录与外观设置属于瞬时弹窗，不写入 URL；文章列表分页不存在。

`design-taste-frontend` 面向营销宣传页面与商业站点，以下规则在本项目中明确豁免：

- 一屏一个章节、首屏入场动画、每页必须安排 dealt moment、滚动叙事场景、图片轮播、产品真实图标、照片主导页面，不适用于长文技术博客与文章页，禁止为实现这些规则新增效果。
- 文案重写、copy-lint 与句首大写规则不适用于既有文案；新控件文案只遵守“锁定文案表”的一致性要求。
- 单一强调色规则让位于蔚蓝档案配色要求：藏青与蓝色承担结构，青蓝承担主操作，黄色只用于强调线、选中条与确认操作。
- 底部导航采用原创蔚蓝档案风格图标，工具按钮统一使用线性图标；不采用“真实产品图标”规则。
- 文章中的 Markdown 图片说明、图注与代码注释属于作者正文，不属于 UI 说明文案，不因“图片下无说明”规则删除。

从两份规范中吸收的硬约束：禁止紫色强调、禁止斜切大卡片与悬停倾斜、一套按钮与圆角系统、细指针专属悬停、按下与焦点反馈、无滚动触发渐入与高度动画、焦点环即时可见、44px 触控热区、原生控件语义、减少动态效果完整生效、禁止外部界面资源依赖。

## Decisions

### 1. 五阶段迁移、核对与门禁

迁移严格按用户要求的顺序分成五个阶段，前一阶段退出条件全部满足后才进入下一阶段：

| 阶段 | 内容 | 退出条件与核对 |
| --- | --- | --- |
| 1. 确认既有基线与性能基线 | 运行并确认现有 `pnpm test`、`pnpm build`、现有 e2e 与 VRT；记录首页、文章页、分类页、移动端布局、搜索、主题切换与构建产物状态；保存既有界面可见文案快照；使用 Chrome DevTools MCP 采集生产构建性能基线并写入 `docs/performance-report.md` | 当前功能状态、文案快照、视觉基线与性能基线全部记录，原始 trace 已保存 |
| 2. 当前前端体系重构 | 清理重复与耦合：样式拆分为语义令牌与组件文件，引入 `BaseLayout` 统一外壳与导航数据装配，移除页面级重复背景与边距代码，侧栏折叠改为原生 `<details>`，搜索改为类型化模块与原生 dialog；同时完成不改变外观的性能优化（自托管 Fira Code 并移除 CDN、图片宽高、AI 摘要占位、自托管头像、核对按需加载） | 既有功能正常、结构去重完成、无外部界面请求、CLS ≤ 0.1、初始资源不高于预算且原良好指标不出现明显回退 |
| 3. 核对重构效果 | 运行单元、集成、e2e、文案基线、VRT 对比与 Chrome DevTools MCP 重构后性能采集；逐项比对基线确认没有功能退化、布局破损、资源回归或未处理的控制台错误 | 重构后功能、视觉差异与性能比对表全部记录并通过；未通过项在本阶段修复并复测 |
| 4. 新风格分步迁移 | 按四批逐次换装：① 基础视觉与外壳（最终令牌、字体、标志、背景、顶栏、侧栏、移动底栏与目录弹窗）；② 文章列表与阅读页（列表、正文、AI 摘要、目录与移动可折叠目录）；③ 关于页与音乐页；④ 外观设置与点击光效 | 每批完成后运行对应构建、文案基线、浏览器流程与关键性能快速 trace，确认无回归后再开始下一批；全部批次完成后更新并人工评审视觉回归基线 |
| 5. 测试验证与性能终验 | 运行完整单元、集成、e2e、VRT、覆盖率、无障碍、触控与输入保护检查；使用 Chrome DevTools MCP 执行最终性能采集并与基线、重构后结果三方比对；补充许可与来源文档并清理废弃代码 | 全部功能与质量门禁通过；最终 LCP、INP、CLS、TBT 与资源预算达标；报告记录已关闭与保留的 Insight |

先完成当前前端重构可以先固定令牌、外壳、弹窗语义、模块边界与性能底线，随后的换装集中在视觉值与组件规则，避免视觉修改与结构重构同时发生而无法判断回归来源。重构阶段保持现有颜色和布局，允许因原生 dialog 与统一外壳产生的必要差异，并在效果核对阶段逐项确认。

基线测试采用最少必要集合：复用现有单元、集成、e2e 与 VRT 场景，只新增一份既有可见文案快照（按路由归一化空白后的文本列表，跳过即将被外观设置取代的主题切换按钮），不建立覆盖全部页面与所有断点的截图矩阵。性能采集使用本设计第 14 节锁定的 Chrome DevTools MCP 协议，不引入额外性能测试框架。

### 2. 锁定的颜色令牌

所有组件与页面只引用下表中的语义角色，不在组件内写入裸色值。角色同时映射为 CSS 变量并由 Tailwind 主题读取。

| 角色 | 浅色主题 | 暗色主题 | 用途 |
| --- | --- | --- | --- |
| `canvas` | `#EAF4FB` | `#08182B` | 页面基础底色，对应参考 `--ba-theme` 背景 |
| `shell` | `#B7E0F6` | `#08182B` | `Scenario_Bg` 网格底图承载表面，`center top / cover` |
| `surface-1` | `#FFFFFF` | `#10263F` | 内容面板、文章纸面、侧栏选中项 |
| `surface-2` | `#F4F9FD` | `#132B45` | 次级面板、内容条强调区、弹窗正文 |
| `surface-3` | `#E7F2FA` | `#1A3653` | 标签底、分段容器、禁用以外的填充 |
| `popup` | `#F0F0F0` | `#132B45` | 弹窗正文表面 |
| `sidebar` | `#C5EAFB` | `#0E2138` | 桌面侧栏与移动目录侧栏底 |
| `topbar` | `#FFFFFF` | `#F0F6FB` | 两种主题共用的浅色顶栏表面 |
| `topbar-ink` | `#2D4664` | `#2D4664` | 顶栏文字与图标，保持双色标志可读 |
| `ink` | `#2D4664` | `#EDF7FF` | 标题与主要文字 |
| `ink-secondary` | `#3F556C` | `#C3D8EA` | 正文与说明文字 |
| `ink-muted` | `#566B7F` | `#9AB6CD` | 日期、计数与辅助说明 |
| `navy` | `#2D4C72` | `#9CC9E8` | 结构线、标题装饰、浅色主题重点文字 |
| `bluegray` | `#466397` | `#7EA8D2` | 次级图标与标签 |
| `cyan` | `#72DAFF` | `#72DAFF` | 主操作、选中边、装饰亮边 |
| `pale` | `#EAF4FF` | `#EAF4FF` | 次操作填充 |
| `white` | `#FFFFFF` | `#FFFFFF` | 白底操作填充 |
| `yellow` | `#FFD340` | `#FFD340` | 确认操作填充 |
| `yellow-line` | `#FFEE00` | `#FFEE00` | 标题短线与导航选中线 |
| `button-ink` | `#17324F` | `#17324F` | 四种浅色按钮上的文字与图标 |
| `button-hover-primary` | `#5CCFF7` | `#5CCFF7` | 青蓝按钮悬停填充 |
| `button-hover-pale` | `#D9ECFF` | `#D9ECFF` | 浅蓝按钮悬停填充 |
| `button-hover-white` | `#F1F7FD` | `#F1F7FD` | 白底按钮悬停填充 |
| `button-hover-yellow` | `#F5C72E` | `#F5C72E` | 黄色按钮悬停填充 |
| `border` | `#D4E2EB` | `#294864` | 常规分隔线 |
| `border-strong` | `#9CB9CC` | `#3B6288` | 输入框、结构描边 |
| `link` | `#166A96` | `#8FE4FF` | 正文与界面链接 |
| `link-hover` | `#0F557C` | `#C2F1FF` | 链接悬停 |
| `focus` | `#2D4C72` | `#8FE4FF` | 键盘焦点环 |
| `error` | `#9B2C2C` | `#FFB4B4` | 错误文字 |
| `error-border` | `#A33B3B` | `#E58B8B` | 错误描边 |
| `disabled-surface` | `#DCE3E9` | `#263C54` | 禁用按钮表面 |
| `disabled-ink` | `#5E7183` | `#7B93AA` | 禁用文字与图标 |
| `scrim` | `rgba(0, 0, 0, 0.498)` | `rgba(0, 0, 0, 0.6)` | 弹窗遮罩 |
| `selection` | `rgba(114, 218, 255, 0.32)` | `rgba(114, 218, 255, 0.28)` | 文本选中背景 |

对比度约束：正文与辅助文字在对应表面达到 4.5:1；大号标题与界面边框、焦点环达到 3:1；禁用文字保持可辨认但不计入对比门槛。顶栏在两种主题下使用上表浅色表面与 `topbar-ink`，确保双色主标题标志始终可读。`theme-color` 在浅色主题为 `#FFFFFF`，在暗色主题为 `#F0F6FB`，由首次绘制前脚本与运行时主题模块同步更新。

参考仓库采集与映射（采集自 `ba-frontend-style` v3.3.3 提交 `8360731` 的 `assets/ba.css`、`ba-content.css`、`ba-variants.css`、`bottom-nav-icons.svg`、`brand-logo/generator.js`、`references/*.md`，以及 `ba-click-fx` 1.3.15 提交 `a803ab2` 的 `src/config.js`、`src/engine-config.js`；`src/style.css` 属于演示页样式，不进入站点色板）：

| 参考来源令牌或规则 | 采集值 | 项目令牌与处理 |
| --- | --- | --- |
| `--ba-navy` / `--ba-ink` / `--ba-icon` | `#2D4C72` / `#2D4664` / `#466397` | `navy`、`ink` 直接继承浅色主题；`bluegray` 取 `#466397` 系 |
| `--ba-cyan` / `--ba-btn-pale` / `--ba-btn-white` / `--ba-btn-yellow` | `#72DAFF` / `#EAF4FF` / `#FFFFFF` / `#FFD340` | `cyan`、`pale`、`white`、`yellow` 直接继承，限定为四种按钮填充 |
| `--ba-yellow` / `--ba-popup` / `--ba-muted` / `--ba-line` | `#FFEE00` / `#F0F0F0` / `#4C5866` / `#D4E2EB` | `yellow-line`、`popup`、`ink-muted` 基准、`border` 直接继承或作为基准 |
| `--ba-scrim` / `--ba-press-duration` / `--ba-press-ease` | `rgb(0 0 0 / .498)` / `167ms` / `cubic-bezier(.42,.34,.12,1)` | `scrim`、按钮按压缩放 `0.95` 直接继承 |
| 焦点环 `.ba-theme :focus-visible` | `outline: 3px solid #2D4C72`、`outline-offset: 5px` | 内容控件保留 3px 藏青焦点环、偏移收紧为 `3px`，顶栏紧凑图标偏移 `2px`；暗色改用 `#8FE4FF` 保持 3:1 对比 |
| `.ba-theme` 背景 / `.ba-shell` 底图 | `#EAF4FB` / `#B7E0F6 url(Scenario_Bg.png) center top / cover` | `canvas`、`shell` 与统一背景层直接继承 |
| 几何纹理亮层 | `1080px × 1080px`、`mix-blend-mode: screen`、两层 `opacity 0.2 ↔ 0.5`、单程 `1.25s linear alternate`、方向相反 | 浅色主题直接继承；暗色主题降为 `0.12 ↔ 0.32` 适配 |
| 顶栏纹理 `Common_Top_Menu_Bg` | 左侧 `min(360px, 60%)`、`left top / auto 180%`、`mask-image` 35% 起渐淡、`opacity .72` | 顶栏左侧装饰直接继承，顶栏本身固定为浅色纸面 |
| 主标题黄线 `.ba-heading::after` | 宽 80%、高 4px、底色 `#FFEE00`、`opacity .937` | 页面与弹窗标题短线直接继承比例与颜色 |
| 弹窗骨架 `.ba-dialog` | 小窗 `min(560px, 100% - 2rem)`、宽窗 `1080px`、圆角 12px、标题带 72px、`Popup_Img_Deco_2/1`、正文 `1.5rem 2rem`、关闭区 44px | 搜索采用宽窗 1080px、外观设置采用 560px、移动目录采用 88dvh 底部面板；内边距在手机端收缩为 16px |
| 输入与按钮基础尺寸 | 输入与按钮最小高度 44px、图标按钮 44px、按钮小/默认/大/纯图标 36/44/52/44px | 直接继承，斜切与渐变装饰移除，圆角归一到 6px |
| 选项侧栏 `.ba-options` 与底栏 `.ba-bottom-nav` | 侧栏底 `#C5EAFB`；底栏高 78px、项最小高 62px、图标 30/27/25px、底 `#FFFFFFF2`、边 `#CFE4F0`、顶部 3px `#72DAFF88` 线、选中黄线 `20px × 3px` `#FFEE00`、深色底 `#122740F2` | 侧栏保留 `#C5EAFB`，宽度按博客分类扩为 280px；移动底栏直接继承 78px、62px 与图标尺寸，仅承载 4 个站点功能 |
| 图标设计起点 | 主体白 `#FFFFFF`、亮面 `#A2EFFF`、暗面 `#36B7ED`、描边 `#467A99`、次要线 `#A5BFCC`；`bnBlue` `#A2EFFF → #36B7ED`、`bnCyan` `#E7FDFF → #8EEAFF → #49C8F2`；画布 `0 0 64 64`，外描边约 2 单位 | 底部导航原创图标沿用配色与描边比例，不复制参考图标轮廓 |
| 按钮/卡片/标题斜角与旧阴影 | 按钮 10°、入口卡 30°、卡片白底 + 连续青色斜边 + 底纹三角、圆角 4/6/7px | 按用户要求取消 30° 大卡片与按钮斜切；按钮、卡片、弹窗圆角归一为 6/10/12px；保留藏青、青蓝、黄线、三角纹理与斜边配色语义 |
| 字体与字距 | `BA Rounded` 本地回退、标题字距约 `-0.04em`、按钮与卡片 `-0.025em` | 拉丁圆体使用自托管 M PLUS Rounded 1c 700/800，中文回退系统黑体；字距按锁定排版表 |
| 品牌标志生成器 | 蓝色 `#128AFA`、深色 `#2B2B2B`、倾斜 `-0.4`、字体 `800 84px`、250 高画布、`halo.png` 与 `cross.png` | 生成“蔚蓝 / 之家”两段透明 PNG，不修改蓝深双色与倾斜比例 |
| `ba-click-fx` 默认主题 | 主题色 `#4CA7FF`、`relative-oklch`、`scale 1`、`opacity 1`、`clickTimeScale 1`、`trailTimeScale 1`、`inputSamplingRate 0`、`maxDpr 1`、WebGL2 + WebGL2 Bloom | 作为点击特效默认引擎令牌保持原值，不映射到 UI 配色；身份仍为上游游戏蓝 |
| `ba-click-fx` 粒子与辉光默认 | 圆盘寿命 200ms、双环 2 枚 600ms、碎片每次 4 枚 600–700ms、拖尾碎片 200–400ms、拖尾 300ms、Bloom 强度 1.7、点击碎片最大 50 | 直接采用上游默认，不在本项目调参 |

适配原则：参考仓库的原始尺寸、圆角与斜角作为来源记录；项目令牌在保持关键配色、材质、动效时长与视觉结构的前提下，按长文阅读、44px 触控热区、0° 内容容器与无障碍对比要求进行归一并记录在上表。参考中未使用的业务组件（任务栏、数量步进、批量选择、扫荡角色、游戏货币等）不进入站点组件库。

### 3. 锁定的排版、间距与布局常量

| 项目 | 锁定值 |
| --- | --- |
| 视口支持 | 最窄 320px；`viewport-fit=cover`；不禁止页面缩放 |
| 响应式断点 | `640px` 手机转大屏手机/小平板；`768px` 平板竖屏；`1024px` 切换桌面侧栏与移动底栏；`1280px` 显示右侧固定目录 |
| 顶栏高度与内边距 | 移动端 `60px`，桌面 `72px`，另加 `env(safe-area-inset-top)`；水平内边距与主内容一致（桌面 `32px`、平板 `24px`、手机 `16px`）；固定，不透明纸面，无毛玻璃与滚动收缩；左侧 `Common_Top_Menu_Bg` 图标纹理按采集规则渐淡 |
| 桌面侧栏 | 宽 `280px`，固定在顶栏下方，独立纵向滚动，`overscroll-behavior: contain`，底部放置装饰图案；底色 `#C5EAFB`（暗色 `#0E2138`）来自参考 `.ba-options` |
| 移动底栏 | 高 `78px` 另加 `env(safe-area-inset-bottom)`，左右安全区 `env(safe-area-inset-left/right)`；固定四项；底色 `#FFFFFFF2`、深色 `#122740F2`、12px 背景模糊、顶部 3px 青色渐变线、选中黄线 `20px × 3px` 来自参考 `.ba-bottom-nav` |
| 主内容宽度 | 有侧栏时最大 `1120px`，桌面水平内边距 `32px`、平板 `24px`、手机 `16px`；音乐页无侧栏时最大 `1440px` 居中 |
| 文章目录 | 侧栏目录宽 `220px`，`top: calc(var(--header-height) + env(safe-area-inset-top) + 24px)`；1280px 以下在文章信息区与 AI 摘要之间显示原生 `<details>`，摘要文字“目录”，默认收起，无标题时隐藏目录入口 |
| AI 摘要占位 | 摘要面板预留最小高度：桌面 `160px`、手机 `184px`；加载中、失败与成功内容共用该区域，内容超出时自然增长，减少摘要插入引起下方正文跳动 |
| 弹窗宽度 | 搜索 `min(1080px, calc(100vw - 32px))`（参考 `.ba-dialog--wide`）；外观设置 `min(560px, calc(100vw - 32px))`（参考 `.ba-dialog`）；移动目录为底部面板，宽 `100%`，最大高度 `88dvh` |
| 弹窗高度 | `max-height: calc(100dvh - 32px - env(safe-area-inset-top) - env(safe-area-inset-bottom))`；移动目录底边贴底并预留底部安全区；仅正文区滚动 |
| 弹窗内边距 | 标题带最小高度桌面 `72px`、手机 `64px`；正文桌面 `24px 32px`、手机 `16px`；操作区桌面 `16px 32px`、手机 `16px`；标题栏与操作区固定，关闭按钮 `44px × 44px` 位于右侧 `12px` |
| 间距刻度 | `4px`、`8px`、`12px`、`16px`、`24px`、`32px`、`48px`、`64px`，不增加中间刻度 |
| 圆角刻度 | `6px` 控件与输入框、`10px` 内容条与面板、`12px` 弹窗与大面板、`999px` 标签与胶囊；不出现其他圆角 |
| 阴影 | 浅色：`0 2px 6px rgba(45,76,114,0.08)` 与悬停 `0 8px 20px rgba(45,76,114,0.14)`，弹窗 `0 18px 48px rgba(23,43,64,0.24)`；暗色：低阴影 `0 4px 14px rgba(0,0,0,0.28)`，悬停 `0 10px 26px rgba(0,0,0,0.38)`，弹窗 `0 20px 52px rgba(0,0,0,0.5)` |
| 层级 | 装饰背景 `-1`；桌面侧栏 `30`；顶栏 `40`；移动底栏 `60`；跳到正文链接 `100`；弹窗进入原生 top layer；点击光效 popover 位于 top layer 最上方 |

字体与字号：

| 用途 | 字体与字号 |
| --- | --- |
| 圆润标题与拉丁文字 | `"M PLUS Rounded 1c"`（Fontsource 拉丁子集，700/800 字重），中文回退 `"PingFang SC", "Microsoft YaHei UI", "Noto Sans SC", sans-serif` |
| 界面正文 | 中文无衬线字体列表，`16px / 1.6`，最小行高不低于 1.5 |
| 文章正文 | `17px / 1.85`，段落、列表、引用测量宽度 `max-width: 40em`，代码块与表格使用文章列全宽 |
| 小字与元信息 | 最小 `13px / 1.4`，字重 500；不使用 12px 以下文字 |
| 标题层级 | 文章 h1 移动 `28px`、桌面 `36px`、字重 800、字距 `-0.03em`；页面标题移动 `26px`、桌面 `32px`；h2 `21px/24px`；h3 `18px/20px`；行高 1.3，使用 `text-wrap: balance` |
| 卡片标题与摘要 | 卡片标题 `17px / 1.4`，字重 700；摘要 `14px / 1.6`，使用 `text-wrap: pretty` |
| 按钮与小标签 | 按钮 `15px / 1.2`，字重 700；标签 `13px / 1.3`，字重 700，字距不超过 `0.04em` |
| 代码与行内代码 | Fira Code，`14px / 1.65`；行内代码 `0.9em`；数字与代码保持正常字距 |
| 数字 | 日期、字数、阅读时间、侧栏计数、序号使用 `font-variant-numeric: tabular-nums`，不强制负字距 |
| 字体加载 | 圆润拉丁字体只引入 700 与 800 字重拉丁子集，两个关键 WOFF2 使用 `<link rel="preload" as="font" type="font/woff2" crossorigin>` 预加载并设置 `font-display: swap`；Fira Code 只引入 400 与 500 拉丁子集且不预加载；移除外部 CDN 样式表 |

### 4. 锁定的按钮、卡片与控件状态

`30°` 斜切从全部组件中移除；按钮、内容容器、弹窗、表单与卡片默认角度为 `0°`。小型章节标签最多允许 `-8deg` 装饰斜边，不承载长文本与交互。

按钮样式固定为四种填充：主操作青蓝 `#72DAFF`、次操作浅蓝 `#EAF4FF`、普通操作白色 `#FFFFFF`、确认操作黄色 `#FFD340`；描边与文字按钮使用透明背景、结构色描边与链接色文字。按钮不使用渐变、发光、扫光、斜切或投影。尺寸固定为桌面工具栏小号 `36px`、默认 `44px`、大号 `52px`、纯图标 `44px × 44px`，圆角 `6px`，水平内边距 `16px`/`20px`/`24px` 对应小号/默认/大号，文字始终 `15px/700`。

| 组件 | 常态 | 悬停（仅细指针） | 按下 | 键盘焦点 | 选中/展开 | 禁用 | 加载 |
| --- | --- | --- | --- | --- | --- | --- | --- |
| 主操作按钮 | 青蓝填充、`button-ink`、无位移 | 填充变 `button-hover-primary`、`translateY(-1px)` 150ms 进入 | `translateY(1px) scale(0.95)` 167ms | 3px `focus` 外描边、偏移 3px，无过渡 | `aria-pressed="true"` 时青色填充加 2px `focus` 内描边 | `disabled-surface` 底、`disabled-ink` 字、无阴影 | `aria-busy="true"`、禁点击、16px 旋转环 2px 描边，名称保持可访问 |
| 次操作/普通/确认按钮 | 对应四种填充、`button-ink` | 对应 hover 填充、`translateY(-1px)` | `translateY(1px) scale(0.95)` | 同上 | 同上 | 同上 | 同上 |
| 描边/文字按钮 | 透明底、1px `border-strong` 或透明边、`link` 字 | 背景 `rgba(114,218,255,0.12)`、描边变 `cyan`、无位移 | `scale(0.95)` | 同上 | 青色文字 + 2px 底边或 `aria-pressed` 青色底 | 文字 `disabled-ink`、无描边 | 文字按钮显示 16px 旋转环并保持名称 |
| 顶栏/工具图标按钮 | `44px × 44px`、透明底、`topbar-ink`、18px 图标 | 背景 `#EAF4FF`、无位移 | `scale(0.95)` 167ms | 3px `focus` 外描边、偏移 2px，需在白色顶栏上完整可见 | `aria-expanded="true"` 时背景 `#EAF4FF` 并加底部 2px 青色线 | 图标 `disabled-ink` | 16px 旋转环替换图标 |
| 弹窗关闭按钮 | `44px × 44px`、透明底、无边框、`ink` 20px 图标 | 图标变 `link`，不出现背景方块 | `scale(0.95)` | 3px `focus` 外描边、偏移 2px | 不适用 | 不可用时不显示 | 不适用 |
| 文章内容条/链接卡片 | `surface-1` 底、1px `border`、圆角 10px、内边距 `16px 20px`（手机 `16px`）、低阴影；序号列桌面最小宽 `72px`、手机 `56px`，右侧 2px `border` 分隔，等宽数字 `22px/700`（手机 `18px`），来自参考 `.ba-content-row__code` 并归一到间距刻度 | 仅链接卡片：`translateY(-2px)` 180ms 进入、120ms 离开，边框变 `cyan`，阴影变悬停阴影 | `translateY(0) scale(0.995)` 90ms | 3px `focus` 外描边、偏移 3px | `aria-current="page"` 项左侧 4px 青色边加 `surface-2` 底 | 禁用卡片使用 `disabled-surface` 底与 `disabled-ink` 字，不靠整体透明度 | 骨架不引入，沿用静态内容 |
| 关于页链接项目图 | 固定宽高比容器、`overflow: hidden`、图片铺满 | 图片 `scale(1.02)` 600ms 进入、400ms 离开 | 不缩放图片 | 焦点环跟随所属链接卡片 | 不适用 | 不适用 | 不适用 |
| 空状态面板 | `surface-2` 底、1px 虚线 `border-strong`、圆角 10px、内边距 24px、14px 辅助文字居中 | 无变化 | 无变化 | 无 | 无 | 无 | 无 |

输入框、搜索框、单选分段与开关：

| 控件 | 锁定状态 |
| --- | --- |
| 搜索输入框 | 高 `48px`，白底、1px `border-strong`、圆角 6px、16px 文字；聚焦时边框 `cyan` 并增加 3px `rgba(114,218,255,0.28)` 外环；无过渡；占位符 `ink-muted`；加载时输入框保持可编辑并设置 `aria-busy="true"` |
| 外观设置与通用选择控件 | 高 `44px`，圆角 6px，1px `border-strong`；聚焦与搜索框一致；禁用态 `disabled-surface` 底与 `disabled-ink` 字 |
| 主题分段单选 | 外层 `surface-3` 底、圆角 10px、内边距 3px；选中项青蓝底、`button-ink` 字、圆角 6px；未选中透明底、`ink-secondary` 字；悬停项 `surface-2` 底；每项高 `44px`，通过原生 radio 与键盘方向键切换 |
| 动态开关 | 轨道 `50px × 28px`、圆角 999px、边框 `1px`；关闭表面 `#C9D5DD`、边框 `#B7C6CF`（深色 `#3A536A` / `#4A657D`）；开启背景 `linear-gradient(120deg, #8CE9FF, #3FBDEC)`、边框 `#4CB9DF`，来自参考 `.ba-switch`；白色滑块 `20px`，开启时 `translateX(22px)` 180ms；轨道颜色即时切换；焦点环 3px 外描边、偏移 3px；禁用时轨道 `disabled-surface`、滑块低饱和 |
| 目录链接 | 常态 `ink-muted`；悬停 `link` 并绘制 2px 底线；当前项 `cyan` 左边框 2px 加 `ink` 字重 700；焦点环在滚动容器内留 4px 内边距避免裁切 |

其他基础组件令牌：

| 组件 | 锁定规则 |
| --- | --- |
| 页面与弹窗标题线 | 主标题与弹窗标题均可配短黄线：底色 `#FFEE00`、`opacity: 0.937`、高 `4px`、宽为标题内容的 `80%`（弹窗标题居中时固定 `56px–64px`），来自参考 `.ba-heading::after` |
| 眉题 / 分类短牌 | 眉题 `13px/700`、字距 `0.08em`、颜色 `bluegray`；分类状态短牌藏青 `#2D4C72` 底、白色文字、内边距 `4px 10px`、圆角 `6px`、字号 `13px/700`，来自参考 `.ba-tag` 并将圆角归一到 6px |
| 标签与筛选 chip | 非交互标签 `surface-3` 底、`border` 描边、圆角 `999px`、内边距 `4px 10px`、字号 `13px`；可交互标签最低高 `44px`、内边距 `8px 12px`、悬停边框 `cyan`、选中青蓝底 `button-ink` 字；禁止仅靠颜色区分选中，需配合 `aria-current` 或 `aria-pressed` |
| 桌面侧栏条目与分组摘要 | 条目与 `<summary>` 最低高 `44px`，内边距 `8px 12px`，圆角 `6px`，字号 `15px/700`；图标 `18px` 仅在展开状态旋转 `180deg` 使用 `transform` 过渡 `150ms`；选中项青蓝左竖线 `4px` + `surface-1` 底 + 藏青文字；侧栏容器底色 `#C5EAFB`（暗色 `#0E2138`） |
| 搜索快捷键提示 | `13px/700`、内边距 `4px 10px`、圆角 `6px`、`surface-3` 底、`border` 描边；快捷键文案保持现有 `CTRL K` / `ESC` / `ENTER` 不变 |
| 加载旋转环与进度条 | 旋转环 `16px`、`2px` 描边、`0.8s linear infinite`（来自参考 `.ba-spinner`），减少动态效果时停止旋转并显示静态环；原生 `progress` 高 `6px`、底 `surface-3`、值 `cyan` |

### 5. 锁定的动效参数与限制

界面动画只允许改变 `opacity` 与 `transform`；颜色、边框与阴影变化即时生效或使用离散状态交换，过渡属性逐项列出并禁止 `transition: all`。滚动不触发任何内容出现动画；不使用高度、`max-height` 与 `grid-template-rows` 过渡。

| 动效 | 参数 |
| --- | --- |
| 悬停进入/离开 | `150ms` 进入、`120ms` 离开，`cubic-bezier(0.2, 0.8, 0.2, 1)`，只动画 `transform` |
| 按下 | `167ms`，`cubic-bezier(0.42, 0.34, 0.12, 1)`，`scale(0.95)` 或内容条 `scale(0.995)` |
| 卡片抬升 | `translateY(-2px)`，进入 `180ms`、离开 `120ms`；仅链接卡片，仅 `(hover: hover) and (pointer: fine)` |
| 链接项目图 | `scale(1.02)`，进入 `600ms`、离开 `400ms`；不改变容器尺寸 |
| 开关滑块 | `translateX(22px)`，`180ms` `cubic-bezier(0.2, 0.8, 0.2, 1)` |
| 弹窗进入/关闭 | 进入 `333ms ease-out`，`transform: translateY(24px) scaleY(0.95) → none`（来自参考 `ba-popup-enter`），同时透明度 `0 → 1`；关闭 `160ms` 反向淡出与回缩；只动画 `transform` 与 `opacity` |
| 背景几何纹理 | `opacity 0.2 ↔ 0.5`（浅色）或 `0.12 ↔ 0.32`（暗色），单程 `1.25s linear infinite alternate`；两层方向相反；页面隐藏、设置关闭或减少动态效果时暂停 |
| 键盘焦点环 | `0ms` 即时出现，无过渡；焦点环不被容器裁切 |
| 原生折叠分组与移动目录 `<details>` | 即时展开与收起，不做高度动画 |
| 减少动态效果 | 全部界面 `animation` 与 `transition` 设为不播放，内容位于最终位置；点击光效清空并释放 |

### 6. 30° 斜卡的收敛

内容容器一律使用平直圆角：文章列表项、关于页资料卡、项目卡、弹窗、表单、正文面板与按钮均不使用斜切。小型章节标签只使用藏青或青色底与短竖线、短黄线建立层级，必要时使用不超过 `-8deg` 的背景装饰条，文字保持正立。

### 7. 应用外壳、导航与目录

`BaseLayout.astro` 成为唯一外壳组件，负责背景层、跳到正文链接、顶栏、桌面侧栏、移动底部导航、目录弹窗、外观设置弹窗、主题初始化脚本、全局样式与客户端模块入口。布局在服务端通过现有 `getAllPosts`、`groupPostsByCategory`、`groupPostsByTag` 生成导航条目，根据路由和 `activeCategory`、`activeTag` 属性计算高亮项，不新增内容查询或缓存层。

页面只提供 SEO 属性、正文插槽与少量布局属性：首页、分类页、标签页与关于页使用默认桌面侧栏；音乐页传入 `showSidebar={false}` 获取全宽演出区域，顶栏在桌面提供首页图标入口。分类页、标签页与文章页继续传递当前分类与标签用于侧栏高亮。`ArticleView` 不再接收完整分类与标签条目数组。

- 跳到正文链接位于 `body` 首个可聚焦元素，常态移出视口但布局稳定，首个 Tab 显示在顶栏之上（层级 100），目标是 `<main id="main-content" tabindex="-1">`。
- 固定顶栏、移动底栏与侧栏为页面滚动预留空间；标题与锚点使用 `scroll-margin-top: calc(var(--header-height) + env(safe-area-inset-top) + 24px)`；移动端末尾内容额外预留 `calc(var(--bottom-nav-height) + env(safe-area-inset-bottom) + 24px)`，避免固定栏遮挡焦点元素。
- 分类与标签分组使用原生 `<details>`/`<summary>`，当前项所在分组默认带 `open` 属性；展开收起即时完成，无高度过渡。桌面侧栏滚动容器设置 `overscroll-behavior: contain`。
- 移动底部导航固定四项：首页（`/` 链接）、分类（打开目录弹窗的按钮）、音乐（`/music` 链接）、关于（`/about` 链接）。只有链接使用 `aria-current="page"`；分类按钮使用 `aria-haspopup="dialog"`、`aria-expanded` 与 `aria-controls`，在分类页与标签页上通过装饰选中条显示当前分组，不设置 `aria-current`。
- 移动目录弹窗复用侧栏导航组件，标题“分类与标签”，内部使用既有“分类导航”“标签导航”“全部文章”文案；弹窗内链接为真实 `<a>`，点击后导航并自然关闭。
- 文章目录在 1280px 及以上为桌面右侧固定目录；较窄视口由 `ArticleView` 在正文上方渲染原生 `<details>`，摘要为“目录”，内部为与桌面相同的锚点列表，默认收起；无过滤后标题时两个形态都不渲染。

### 8. 原生 dialog、焦点与输入行为

新增 `dialog-controller` 管理原生 `<dialog>` 的 `showModal()`、`close()`、`cancel` 事件、遮罩点击识别、滚动锁计数与焦点恢复。滚动锁加在根元素上，采用计数方式，配合 `scrollbar-gutter: stable` 或等效内边距补偿避免页面横向跳动；关闭时只恢复由该控制器锁定的状态。焦点约束由原生模态 dialog 提供，关闭后恢复触发元素；触发元素不可用时聚焦 `<main>`。打开弹窗后焦点目标固定为：搜索输入框、移动目录弹窗首个目录链接、外观设置弹窗当前选中的主题单选项。

所有弹窗共用原生 `<dialog>` 骨架：`aria-labelledby` 关联标题，标题居中并配黄色短线，关闭按钮至少 `44px` 且无外框，正文区 `overflow: auto; overscroll-behavior: contain; min-height: 0`，标题与操作区不收缩。点击遮罩关闭仅在事件目标为 dialog 本身或专用遮罩元素时生效；弹窗内容区点击不关闭。本范围不支持弹窗内再打开弹窗，外观设置、搜索与移动目录互不嵌套。

全局搜索为原生模态 dialog，宽窗变体沿用锁定尺寸、标题带、固定搜索区与独立滚动结果区。搜索逻辑从 `src/scripts/global-search.js` 迁移到 `src/features/search/global-search.ts`，保留 `searchPosts`、`search-index.json` 路径、`Ctrl/Cmd+K`、`/`（输入控件内不触发）、`Enter` 打开首条结果与 `160ms` 防抖。输入框保留可见或屏幕阅读器可读标签、`type="search"`、`inputmode="search"`、`autocomplete="off"`、`spellcheck="false"`；打开按钮同步 `aria-expanded` 与 `aria-controls`；结果状态区使用 `role="status" aria-live="polite"` 报告加载中、结果数量、无结果与错误，结果容器在加载时设置 `aria-busy="true"`。结果为真实 `<a>` 链接，Tab 顺序自然，不拦截上下方向键。

移动目录与外观设置弹窗使用同一骨架。外观设置修改即时生效并在本地持久化；Escape、关闭按钮、遮罩与“完成”都只关闭弹窗，不撤销已生效设置；Escape 关闭后焦点返回外观设置触发按钮。

### 9. 外观与动态偏好状态

主题状态继续使用现有 `localStorage.theme` 键：值为 `light` 或 `dark` 表示显式选择，键不存在表示跟随系统。选择“跟随系统”时删除该键。`<head>` 内保留最小内联脚本，在首次绘制前根据存储值和 `matchMedia('(prefers-color-scheme: dark)')` 设置根元素 `.dark` 类、`color-scheme` 与 `theme-color`；`theme.ts` 模块负责运行时切换、系统变化监听、跨标签 `storage` 同步、更新 `color-scheme`/`theme-color` 与设置控件状态。

动态偏好使用 `ba-bg-motion` 与 `ba-click-fx` 键保存 `on` 或 `off`，默认开启。系统 `prefers-reduced-motion: reduce` 始终优先：开关显示禁用并通过 `aria-describedby` 关联锁定说明“系统已开启减少动态效果，动态效果暂时停用。”，背景动画停止，点击光效释放。模块监听媒体查询变化并通知点击光效运行时与设置控件。

主题模式使用 `<fieldset>` 与 `<legend>主题模式</legend>` 包裹同名原生 radio，三选项为“跟随系统”“浅色”“深色”；动态效果使用 `<fieldset>` 与 `<legend>动态效果</legend>` 包裹两个开关控件（原生输入加 `role="switch"` 或原生 checkbox 开关样式），输入具备可见标签、`aria-checked` 与描述关联；隐藏视觉的输入通过 `:has(input:focus-visible)` 在其标签上显示 3px 焦点环。

### 10. 背景、字体、图标与资源

背景改为统一外壳中的装饰层：静态 `Scenario_Bg.png` 网格底图覆盖 `shell` 表面（`center top / cover`）加两层几何纹理 `UITex_BGPoliLight_1.png` 与 `UITex_BGPoliLight_4.png`，纹理层尺寸均为 `1080px × 1080px` 居中顶部重复，使用 `mix-blend-mode: screen`，以上表锁定透明度相位进行 1.25 秒线性往返，其中一层叠加参考中的斜向亮带。背景层 `aria-hidden="true"`、`pointer-events: none`、不参与布局与命中测试，正文完全不透明。页面 `visibilitychange` 为隐藏时通过根元素数据属性暂停动画；用户关闭背景动画或减少动态效果时静态显示。顶栏在浅色与暗色主题下均使用浅色纸面表面，`Common_Top_Menu_Bg` 三角纹理只出现在左侧：宽 `min(360px, 60%)`，`left top / auto 180%` 不拉伸，`mask-image` 自 35% 起渐淡，`opacity: 0.72`，不使用毛玻璃。

参考仓库素材复制到 `src/assets/ba/`，通过 CSS 相对引用交给 Vite 处理哈希与缓存；品牌标志使用上游 `bluearchive-logo` 生成器离线导出为透明 PNG 放入 `public/brand/site-title.png`，两段文字为“蔚蓝”与“之家”，导出倍率 2x，显示高度桌面 `40px`、移动 `36px`，写入与导出文件一致的 `width`/`height` 属性，仅在顶栏品牌链接中出现一次，不被滤镜改色。前置品牌链接的可访问名称由标志图片替代文本“蔚蓝之家”与视觉隐藏文本“首页”组成，完整读作“蔚蓝之家 首页”；这样站点名称在文本快照中仍以替代文本存在。生成标志所用圆润字体必须使用具备明确再分发许可的文件，并在许可文档中记录来源。

字体通过 Fontsource 包导入并只加载锁定字重与拉丁子集；Fira Code 替代外部 CDN。关于页头像下载并转换为本地 `public/images/about/avatar.webp`，显示尺寸 `80px × 80px`（移动）/`96px × 96px`（桌面），显式写入宽高属性并保留原 `alt` 文案；其余界面图片同样声明尺寸。

许可与来源写入仓库级 `THIRD_PARTY_NOTICES.md`，包含 `ba-frontend-style` 的 MIT 几何素材、主标题生成器来源、`ba-click-fx` 的 MIT 与第三方声明以及字体许可证；关于页只新增简短设计参考说明，不改写既有文案。

图标系统分为两组并固定样式：

- 底部导航使用原创蔚蓝档案风格 SVG 图标：`viewBox="0 0 64 64"`，主体白面 `#FFFFFF`、亮面 `#A2EFFF`、暗面 `#36B7ED`、描边 `#467A99`、次要线 `#A5BFCC`，渐变取 `#A2EFFF → #36B7ED` 与 `#E7FDFF → #8EEAFF → #49C8F2`，外描边约 2 单位；显示尺寸 `30px × 30px`，`≤600px` 为 `27px`，`≤400px` 为 `25px`（与参考 `.ba-bottom-nav__icon` 一致），图标 `aria-hidden="true"`，文字标签保持可见。
- 顶栏、搜索、弹窗与内容操作使用 Lucide 线性图标，统一 `18px`（关闭图标 `20px`）、描边粗细一致、颜色继承文字令牌；纯图标按钮一律带锁定的 `aria-label`，装饰性图标设置 `aria-hidden="true"`。

### 11. 锁定的新增文案表

既有页面可见文字、元信息、按钮与错误提示全部保持不变。新增界面只使用下表文字：

| 位置 | 可见文字 | 无障碍名称/说明 |
| --- | --- | --- |
| 跳到正文链接 | 跳到正文 | — |
| 顶栏外观设置按钮 | 无可见文字 | `aria-label="外观设置"`、`title="外观设置"` |
| 外观设置弹窗 | 标题“外观设置” | 关闭按钮 `aria-label="关闭外观设置"` |
| 主题分组 | `主题模式` | 选项“跟随系统”“浅色”“深色” |
| 动态分组 | `动态效果` | — |
| 点击光效开关 | `点击光效` | 说明 `点击页面或按住指针拖动时显示。` |
| 背景动画开关 | `背景动画` | 说明 `页面背景几何纹理的明暗变化。` |
| 减少动态效果说明 | `系统已开启减少动态效果，动态效果暂时停用。` | 通过 `aria-describedby` 关联两个动态开关 |
| 外观设置底部按钮 | `完成` | 关闭弹窗，不撤销设置 |
| 移动底栏链接与按钮 | `首页`、`分类`、`音乐`、`关于` | 分类按钮 `aria-label="打开分类与标签目录"`，并报告展开状态 |
| 移动目录弹窗 | 标题“分类与标签” | 关闭按钮 `aria-label="关闭分类与标签"`；分组沿用“全部文章”“分类导航”“标签导航” |
| 窄屏文章目录 | 摘要“目录” | 原生 `<details>` 提供展开状态 |
| 关于页末尾设计参考说明 | `界面风格参考 BA Frontend Style 与 ba-click-fx（MIT 许可），第三方声明见仓库 THIRD_PARTY_NOTICES.md。` | 位于关于页末尾，不修改既有资料文案 |

### 12. 点击光效运行时

依赖固定为 `ba-click-fx@1.3.15`，使用其导出类型与完整构建，不自建粒子引擎。运行时位于 `src/features/click-fx/runtime.ts`，模块入口随外壳脚本加载，引擎通过动态 `import('ba-click-fx')` 在首次合格操作时加载，避免把完整引擎放入初始包。

运行时行为：

- 根监听使用捕获阶段的 `pointerdown`、`pointermove`、`click`，窗口监听 `pointerup`、`pointercancel`、`blur`。所有监听使用 `passive: true`，不在指针、触摸或滚轮事件上调用 `preventDefault()`，不注册滚轮或触摸监听来抢占原生手势。只接受主题区域内、未命中 `[data-ba-fx="off"]`、主按钮且非重复的按下。
- 引擎实例使用手动输入模式，配置只包含 `target`、`inputSource: 'manual'`、`outputCompositing: 'browser-overlay'`、`hostCompositing: 'screen'`、`hostCompositingSurface: 'dom-backdrop'`。不调用参数覆盖、主题色修改或时间倍率调整；`touchAction` 保持上游默认 `auto`，不设置 `touch-action: none` 或 `pan-none`。
- 宿主为固定全视口元素，设置 `aria-hidden="true"`、`pointer-events: none` 与最大层级，支持时设置 `popover="manual"` 并调用 `showPopover()`。引擎画布由宿主承载，宿主不进入 Tab 顺序，不改变焦点与滚动位置。
- 使用递增令牌管理异步加载与活动指针。首次按下触发加载后，抬起、取消或关闭会令令牌失效；加载完成时如果指针仍按下，补发 `pointerDown` 并继续后续移动；如果已抬起，则只补发 `pointerUp` 播放一次点击。
- 触摸拖动导致浏览器接管滚动并派发 `pointercancel` 时按取消语义结束当前指针，页面滚动正常进行且不残留拖尾；双指缩放、长按选择、表单输入与键盘操作不拦截。
- 入口注册控制器实例，返回可用方法并保留 `data-ba-fx="off"` 排除能力。应用外壳初始化一次；组件卸载或页面替换前调用 `destroy()` 释放监听、引擎与宿主。静态站点整页跳转自然销毁，同时保留与 Astro 视图切换的兼容入口。
- 外观设置、减少动态效果与页面可见性变化调用统一同步函数：不活动时取消指针、清空效果、释放引擎并隐藏 popover；恢复后只等待下一次操作重新加载。

### 13. 内容排版、图片与长内容

正文样式使用锁定排版表：段落、列表、引用受限 `40em` 测量宽度，标题使用平衡换行，摘要使用优化换行；代码块与表格允许横向滚动并保持自身不撑破页面，表格外层或滚动区可通过键盘聚焦并具备可访问名称；长 URL、长英文单词、标签与标题使用 `overflow-wrap: anywhere` 与 `min-width: 0`；日期与计数使用等宽数字。

图片契约：

- 顶栏品牌标志、关于页头像与项目横幅写入显式 `width`/`height` 与 CSS 尺寸；标志不懒加载，其余图片 `loading="lazy"` 与 `decoding="async"`，关于页项目图容器保留宽高比并 `overflow: hidden`。
- 扩展 Markdown 图片管线：在 `remarkImageCdn` 改写地址前读取 `public/images` 下本地源图尺寸，使用构建期依赖 `image-size` 为 `<img>` 补充原始 `width`/`height` 属性；远程、`data:` 与无法定位的地址保持现有行为。`remarkKeepImageAsHtml` 继续补充 `loading="lazy"` 与 `decoding="async"`，现有图片加载失败占位样式迁移到语义令牌并继续生效。
- 关于页头像改为本地自托管文件，保留既有 `alt` 文案。文章列表超过当前 30 余篇时保持普通 DOM，不引入虚拟化；空分类、空标签与搜索无结果沿用既有空状态文案并套用锁定空状态样式。
- 窄屏目录使用原生 `<details>`，不新增脚本；展开后链接与桌面目录共用锚点与 `scroll-margin-top`。

### 14. 性能优化与 Chrome DevTools MCP 测量协议

性能优化与代码清理、分步换装同步进行，以 Core Web Vitals 与资源预算作为可验证目标。测量统一使用 Chrome DevTools MCP，对 `pnpm build` 生成并由 `pnpm preview --host 127.0.0.1 --port 4321` 提供的本地静态生产构建执行；开发服务器数据不进入报告。静态预览不包含 Netlify Functions，文章页 `/api/summary` 请求会进入既有失败状态，该失败状态的布局稳定性同样纳入 trace；AI 摘要成功态的布局位移由锁定最小高度、计算样式与组件检查约束。

锁定测量配置：

| 场景 | 页面 | 视口与设备 | 网络与 CPU | 主题与动态 | 指标 |
| --- | --- | --- | --- | --- | --- |
| 移动端加载 | `/`、`/posts/Nextjs%E5%AD%A6%E4%B9%A0%E7%AC%94%E8%AE%B0/`（含本地图片文章页）、`/about/` | `390x844x3,mobile,touch` | Slow 4G、CPU 4x | 浅色、`prefers-reduced-motion: no-preference` | LCP ≤ 2.5s、CLS ≤ 0.1、TBT ≤ 200ms、传输量、请求数 |
| 桌面端加载 | `/`、`/posts/Nextjs%E5%AD%A6%E4%B9%A0%E7%AC%94%E8%AE%B0/` | `1440x900x1` | 不节流、CPU 1x | 浅色、`prefers-reduced-motion: no-preference` | LCP ≤ 2.0s、CLS ≤ 0.1、传输量、请求数 |
| 移动端交互 | `/` 与文章页 | `390x844x3,mobile,touch` | Slow 4G、CPU 4x | 浅色、`prefers-reduced-motion: no-preference` | 代表性交互延迟 ≤ 200ms、长任务 > 50ms、INP Insight |
| 关键步骤快速复核 | `/` | `390x844x3,mobile,touch` | Slow 4G、CPU 4x | 浅色、`prefers-reduced-motion: no-preference` | LCP、CLS、新增请求、背景与图片传输 |

资源预算：每个页面初始路由 JavaScript ≤ `60KB gzip`、初始 CSS ≤ `30KB gzip`、初始请求数 ≤ `20`、首屏图片传输 ≤ `120KB`、界面资源外部域名请求为 `0`；首页首屏背景几何纹理总传输 ≤ `40KB`。搜索索引与 FlexSearch、Mermaid、`ba-click-fx` 不得出现在初始请求中。初始路由 JavaScript 指页面首屏加载的入口脚本与内联脚本，不含按需动态分包。

锁定的载荷与主线程优化：

- 字体：移除 `cdnjs.cloudflare.com` 样式表，自托管 Fira Code；圆润字体与 Fira Code 均只加载拉丁子集与锁定制重；预加载两个圆润字体关键 WOFF2 并设置 `font-display: swap`，Fira Code 不预加载。字体仅在有对应文字使用时由浏览器下载，代码字体不在无代码页面加载。
- 背景与图片：以三张合计约 30KB 的几何背景纹理替代首页轮播的 8 张昼夜场景图，移除页面级重复背景层；首页首屏背景传输目标 ≤ `40KB`；品牌标志、头像、项目横幅与本地文章图片写入显式宽高，图片按视口与懒加载策略加载。
- 布局稳定：固定顶栏、侧栏、移动底栏与弹窗尺寸；AI 摘要容器预留 `160px`（桌面）/`184px`（手机）最小高度；字体预加载与 `swap` 并行；图片尺寸属性避免加载后跳动。
- 主线程：侧栏折叠改用原生 `<details>` 移除折叠脚本；搜索输入保留 `160ms` 防抖，索引与 FlexSearch 只在查询长度达到 2 后加载；Mermaid 只在存在 `pre.mermaid` 时导入；点击光效引擎只在首次合格指针操作后导入；事件处理不在输入或点击回调中执行大数组同步计算、样式读取或布局读取。
- 背景呼吸：只动画 `opacity`，在背景层使用 `contain: strict` 或等效隔离并根据 trace 结果决定 `will-change: opacity`；若 trace 出现背景导致的持续长任务或整页重绘，调整图层隔离后重新采集，不修改锁定透明度与时长。
- 搜索与数据：`search-index.json` 仅在首次查询达到长度门槛后请求并沿用内存缓存；构建产物去除重复样式与废弃选择器，确保初始 CSS 不超过预算。

Chrome DevTools MCP 固定步骤：

1. 在项目根目录执行构建与静态预览，使用 `new_page` 打开页面并使用 `emulate` 一次性传入视口、`networkConditions`、`cpuThrottlingRate`、`colorScheme: "light"` 与 `prefersReducedMotion: "no-preference"`（每次调用 `emulate` 会替换全部设置，必须整组传入）。
2. 加载测量：调用 `performance_start_trace`，参数固定为 `reload: true`、`autoStop: true`、`ignoreCache: true`、`filePath: ".tmp/performance/<stage>/<scenario>.json.gz"`（当 Chrome DevTools MCP 服务端因 workspace root 限制拒绝 `filePath` 写入时，不传 `filePath` 采集，并将每次 trace 的完整结构化指标、Insight、网络请求与控制台摘要保存至 `.tmp/performance/<stage>/<scenario>.json`）；自动停止后读取 trace 指标，使用返回的 insight set 与 `performance_analyze_insight` 依次检查 LCP 分解、文档延迟、渲染阻塞、布局偏移与网络依赖等主要 Insight。
3. 网络核对：使用 `list_network_requests` 查看按资源类型统计的请求与传输大小，必要时用 `get_network_request` 查看具体请求；核对初始请求不含按需分包、外部域名为 0、预算表达标；交互后再次列出请求确认搜索索引、FlexSearch、Mermaid 或点击光效分包按预期加载。
4. 交互测量：调用 `performance_start_trace` 并设置 `reload: false`、`autoStop: false`、`filePath` 到交互 trace 路径（若受 workspace root 限制则不传 `filePath` 并将完整结构化记录保存至 `.tmp/performance/<stage>/<scenario>.json`）；按锁定脚本执行：打开全局搜索并输入“缓存”等待结果后关闭；打开外观设置切换深色选项并关闭；在文章正文首次按下指针触发点击光效；移动端打开目录弹窗展开分组后关闭。停止 trace 后使用 `performance_analyze_insight` 与长任务记录评估交互延迟。
5. 每次采集结束调用 `list_console_messages` 确认无页面脚本错误或非预期资源加载失败；静态生产预览下 `/api/summary` 的预期函数不可用响应单独记录为已知项，其余错误修复后再记录指标。将阶段、场景、配置、指标、Top Insight、资源大小、问题与优化动作写入 `docs/performance-report.md`，原始 trace 保存在 `.tmp/performance/` 并将 `.tmp/` 加入 `.gitignore`。

阶段门禁与比对：

- 阶段 1 记录基线，不设通过门槛，但必须完整记录移动端与桌面端指标、网络与 Insight；CLS、LCP 等明显问题在报告中列出。
- 阶段 2 的优化在重构中落实：移除 CDN 字体、原生折叠、图片宽高、摘要占位与头像自托管；阶段 3 使用同一协议完整复测，外部请求为 0、CLS ≤ 0.1、初始 JS/CSS 与请求数不超预算，原良好指标不出现超出预算或相对基线超过 10% 的回退。
- 阶段 4 在完成“基础视觉与外壳”以及“文章列表与阅读页”后各执行一次首页移动端快速复核（LCP、CLS、请求列表与图片传输），其余批次通过既有浏览器流程与构建检查，全部批次完成后执行完整协议复测。
- 阶段 5 执行最终完整采集，报告并列展示基线、重构后、快速复核与最终结果，逐项对照预算列出通过与保留项；最终须全部满足 LCP、INP、CLS、TBT、资源预算与懒加载要求。

### 15. Tailwind CSS v4 原子化配置与声明语言

样式系统采用 Tailwind CSS v4 的 CSS-first 配置，不创建 `tailwind.config.js`，不通过 `@config` 加载 JavaScript 配置。设计语言按“参考原语 → 语义令牌 → Tailwind 主题映射 → 原子化工具 → 组件声明”五层组织，模板与组件只消费语义层及其上层：

1. `tokens.css` 保存参考原语 `--ds-ref-*` 与语义变量 `--ds-*`，在 `:root` 声明浅色值、在 `:root.dark` 覆盖暗色值，并声明 `color-scheme`、布局、动效、层级与 AI 摘要占位变量。原语不得在组件或模板中直接引用。
2. `theme.css` 先用 `@theme` 重置 Tailwind 默认命名空间，再把语义变量映射为工具类；颜色与阴影等随主题变化的令牌使用 `@theme inline` 直接引用 `--ds-*`，确保暗色覆盖无需在每个元素上重复 `dark:`。
3. 页面模板使用原子化工具表达布局、间距、排版、语义颜色、圆角、阴影与响应式；重复的多状态组件由 `components/` 中的 `ds-*` 语义组件类表达。
4. 原始色值、像素魔法数、任意值与旧 Tailwind 默认色板名称不得出现在模板和组件样式中；新增需求先补充令牌与主题映射，再在模板或组件中使用。

命名空间与重置规则：

| Tailwind 命名空间 | 处理 | 锁定声明 | 生成的工具示例 |
| --- | --- | --- | --- |
| `--color-*` | 重置默认色板，`@theme inline` 映射语义变量 | 第 2 节全部角色按下方键名映射 | `bg-canvas`、`bg-surface-1`、`text-ink`、`text-ink-muted`、`border-line`、`bg-action`、`text-on-fill`、`bg-fill-confirm`、`bg-scrim` |
| `--font-*` | 重置后声明 3 个字体族 | `--font-display`、`--font-sans`、`--font-mono` | `font-display`、`font-sans`、`font-mono` |
| `--text-*` | 重置后声明锁定字号与配对行高 | `meta 13/1.4`、`small 14/1.55`、`ui 16/1.6`、`article 17/1.85`、`card 17/1.4`、`h1 28/1.3`、`h1-lg 36/1.3`、`page 26/1.3`、`page-lg 32/1.3`、`h2 21/1.3`、`h2-lg 24/1.3`、`h3 18/1.3`、`h3-lg 20/1.3`、`button 15/1.2`、`code 14/1.65` | `text-meta`、`text-ui`、`text-article`、`text-h1 sm:text-h1-lg`、`text-page sm:text-page-lg`、`text-button` |
| `--font-weight-*` | 重置后仅保留 4 档 | `normal 400`、`medium 500`、`bold 700`、`heavy 800` | `font-medium`、`font-bold`、`font-heavy` |
| `--tracking-*` | 重置后声明 4 档 | `title -0.03em`、`card -0.025em`、`label 0.08em`、`normal 0em` | `tracking-title`、`tracking-card`、`tracking-label`、`tracking-normal` |
| `--leading-*` | 重置后声明语义行高并与 `--text-*--line-height` 配对 | `title 1.3`、`ui 1.6`、`small 1.4`、`article 1.85`、`card 1.4` | `leading-title`、`leading-article`，模板优先使用带行高的 `text-*` |
| `--breakpoint-*` | 重置默认断点，移除 `2xl` | `sm 40rem(640px)`、`md 48rem(768px)`、`lg 64rem(1024px)`、`xl 80rem(1280px)` | `sm:`、`md:`、`lg:`、`xl:` 与自动生成的 `max-lg:` |
| `--container-*` | 重置后声明 5 个容器宽度 | `main 70rem(1120px)`、`music 90rem(1440px)`、`toc 13.75rem(220px)`、`dialog-sm 35rem(560px)`、`dialog-lg 67.5rem(1080px)` | `max-w-main`、`max-w-music`、`max-w-toc`、`max-w-dialog-sm`、`max-w-dialog-lg` |
| `--spacing-*` | 保留 `--spacing: 0.25rem`，不声明中间刻度 | 仅允许系数 `1/2/3/4/6/8/12/16` 对应 `4/8/12/16/24/32/48/64px` | `p-4`、`gap-6`、`mt-8`、`px-4 sm:px-6` |
| `--radius-*` | 重置后声明 4 档 | `control 0.375rem(6px)`、`card 0.625rem(10px)`、`dialog 0.75rem(12px)`、`pill 999px` | `rounded-control`、`rounded-card`、`rounded-dialog`、`rounded-pill` |
| `--shadow-*` | 重置后 `@theme inline` 映射语义变量 | `--shadow-low`、`--shadow-hover`、`--shadow-dialog`，浅色与暗色值在 `tokens.css` 切换 | `shadow-low`、`shadow-hover`、`shadow-dialog` |
| `--ease-*` | 重置后声明 3 条曲线 | `standard cubic-bezier(0.2,0.8,0.2,1)`、`enter cubic-bezier(0.22,1,0.36,1)`、`press cubic-bezier(0.42,0.34,0.12,1)` | `ease-standard`、`ease-enter`、`ease-press` |
| `--animate-*` | 重置后声明 3 个关键帧动画 | `backdrop-breathe 1.25s linear infinite alternate`、`popup-enter 333ms ease-out`、`spinner 0.8s linear infinite` | `animate-backdrop-breathe`、`animate-popup-enter`、`animate-spinner` |
| `--blur-*` / `--drop-shadow-*` / `--inset-shadow-*` / `--text-shadow-*` / `--aspect-*` / `--perspective-*` | 重置默认值，禁止工具类直接使用 | 底栏模糊在组件类中使用 `backdrop-filter: blur(12px)`；图片宽高比使用显式宽高或组件类 | 不生成 `blur-*`、`drop-shadow-*`、`aspect-*` 等默认工具 |

颜色角色的最终 Tailwind 键名与设计令牌对应：`canvas→canvas`、`shell→shell`、`surface-1/2/3→surface-1/2/3`、`popup→popup`、`sidebar→sidebar`、`topbar→topbar`、`topbar-ink→topbar-ink`、`ink/ink-secondary/ink-muted→ink/ink-secondary/ink-muted`、`navy→structure`、`bluegray→icon`、`cyan→action`、`pale→fill-pale`、`white→fill-white`、`yellow→fill-confirm`、`yellow-line→accent-line`、`button-ink→on-fill`、`button-hover-primary→action-hover`、`button-hover-pale→fill-pale-hover`、`button-hover-white→fill-white-hover`、`button-hover-yellow→fill-confirm-hover`、`border→line`、`border-strong→line-strong`、`link/link-hover→link/link-hover`、`focus→focus`、`error→danger`、`error-border→danger-line`、`disabled-surface→disabled-surface`、`disabled-ink→disabled-ink`、`scrim→scrim`、`selection→selection`。对应变量为 `--ds-color-<key>` 与主题映射 `--color-<key>: var(--ds-color-<key>)`。

`theme.css` 核心声明示意（由 `index.css` 在 `@import "tailwindcss";` 之后导入）：

```css
@custom-variant dark (&:where(.dark, .dark *));

@theme {
  --color-*: initial;
  --font-*: initial;
  --text-*: initial;
  --font-weight-*: initial;
  --tracking-*: initial;
  --leading-*: initial;
  --breakpoint-*: initial;
  --container-*: initial;
  --radius-*: initial;
  --shadow-*: initial;
  --inset-shadow-*: initial;
  --drop-shadow-*: initial;
  --text-shadow-*: initial;
  --blur-*: initial;
  --ease-*: initial;
  --animate-*: initial;
  --aspect-*: initial;
  --perspective-*: initial;

  --font-display: "M PLUS Rounded 1c", "PingFang SC", "Microsoft YaHei UI", "Noto Sans SC", sans-serif;
  --font-sans: "PingFang SC", "Microsoft YaHei UI", "Noto Sans SC", sans-serif;
  --font-mono: "Fira Code", "Cascadia Code", Consolas, monospace;
  --breakpoint-sm: 40rem;
  --breakpoint-md: 48rem;
  --breakpoint-lg: 64rem;
  --breakpoint-xl: 80rem;
  --container-main: 70rem;
  --container-music: 90rem;
  --container-toc: 13.75rem;
  --container-dialog-sm: 35rem;
  --container-dialog-lg: 67.5rem;
  --radius-control: 0.375rem;
  --radius-card: 0.625rem;
  --radius-dialog: 0.75rem;
  --radius-pill: 999px;
  --text-meta: 0.8125rem;
  --text-meta--line-height: 1.4;
  --text-ui: 1rem;
  --text-ui--line-height: 1.6;
  --text-article: 1.0625rem;
  --text-article--line-height: 1.85;
  --ease-standard: cubic-bezier(0.2, 0.8, 0.2, 1);
  --ease-enter: cubic-bezier(0.22, 1, 0.36, 1);
  --ease-press: cubic-bezier(0.42, 0.34, 0.12, 1);
  --animate-backdrop-breathe: ds-backdrop-breathe 1.25s linear infinite alternate;
  --animate-popup-enter: ds-popup-enter 333ms ease-out;
  --animate-spinner: ds-spin 0.8s linear infinite;

  @keyframes ds-backdrop-breathe {
    from { opacity: var(--ds-bg-breathe-min); }
    to { opacity: var(--ds-bg-breathe-max); }
  }
}

@theme inline {
  --color-canvas: var(--ds-color-canvas);
  --color-surface-1: var(--ds-color-surface-1);
  --color-surface-2: var(--ds-color-surface-2);
  --color-surface-3: var(--ds-color-surface-3);
  --color-ink: var(--ds-color-ink);
  --color-ink-muted: var(--ds-color-ink-muted);
  --color-action: var(--ds-color-action);
  --color-fill-confirm: var(--ds-color-fill-confirm);
  --color-line: var(--ds-color-line);
  --color-focus: var(--ds-color-focus);
  /* 其余第 2 节颜色角色按同一规则逐一映射 */
  --shadow-low: var(--ds-shadow-low);
  --shadow-hover: var(--ds-shadow-hover);
  --shadow-dialog: var(--ds-shadow-dialog);
}
```

`tokens.css` 锁定层级示意：

```css
:root {
  color-scheme: light;
  --ds-ref-navy: #2d4c72;
  --ds-ref-cyan: #72daff;
  --ds-color-canvas: #eaf4fb;
  --ds-color-shell: #b7e0f6;
  --ds-color-action: var(--ds-ref-cyan);
  --ds-color-focus: var(--ds-ref-navy);
  --ds-shadow-low: 0 2px 6px rgb(45 76 114 / 0.08);
  --ds-bg-breathe-min: 0.2;
  --ds-bg-breathe-max: 0.5;
  --ds-layout-topbar-mobile: 60px;
  --ds-layout-topbar: 72px;
  --ds-layout-sidebar: 280px;
  --ds-layout-toc: 220px;
  --ds-layout-bottom-nav: 78px;
  --ds-ai-summary-min-mobile: 184px;
  --ds-ai-summary-min: 160px;
  --ds-z-backdrop: -1;
  --ds-z-sidebar: 30;
  --ds-z-header: 40;
  --ds-z-bottom-nav: 60;
  --ds-z-skip-link: 100;
}

:root.dark {
  color-scheme: dark;
  --ds-color-canvas: #08182b;
  --ds-color-shell: #08182b;
  --ds-color-focus: #8fe4ff;
  --ds-bg-breathe-min: 0.12;
  --ds-bg-breathe-max: 0.32;
  /* 其余暗色语义值按第 2 节表覆盖 */
}
```

布局变量不进入 `--spacing-*` 工具缩放，布局与组件通过 CSS 变量简写或专用工具引用，例如 `h-(--ds-layout-topbar-mobile) lg:h-(--ds-layout-topbar)`、`w-(--ds-layout-sidebar)`、`max-w-toc`、`z-(--ds-z-header)`；带安全区与组合偏移的值由 `@utility` 与组件类封装：`pt-header-safe`、`scroll-mt-anchor`、`pb-nav-safe`、`focus-ring`、`focus-ring-compact`。`z-index` 没有 Tailwind 默认主题命名空间，只允许通过 `z-(--ds-z-*)` 或组件类引用锁定值。

组件声明语言：

- 共享组件类统一使用 `ds-` 前缀并放在 `@layer components`，页面模板不直接书写多状态视觉效果组合：`.ds-shell-backdrop`、`.ds-topbar`、`.ds-brand`、`.ds-sidebar`、`.ds-bottom-nav`、`.ds-nav-item`、`.ds-btn`（`--primary`、`--secondary`、`--ghost`、`--outline`、`--confirm`、`--sm`、`--lg`、`--icon`、`--block`、`--loading`）、`.ds-icon-btn`、`.ds-dialog`（`--wide`、`__header`、`__body`、`__footer`、`__close`）、`.ds-card-link`、`.ds-row`、`.ds-empty-state`、`.ds-input`、`.ds-segmented`、`.ds-switch`、`.ds-tag`、`.ds-chip`、`.ds-prose`。
- 组件文件按职责拆分：`components/shell.css`、`components/button.css`、`components/dialog.css`、`components/content.css`、`components/form.css`、`components/feedback.css`；每个文件只引用 `--ds-*` 语义变量，禁止直接引用 `--ds-ref-*` 或写入裸色值与像素魔法数（`1px` 边框、`0` 与 `100%` 除外）。
- 状态由语义属性驱动：`.ds-btn[aria-pressed="true"]`、`.ds-btn[aria-busy="true"]`、`.ds-btn:disabled`、`.ds-nav-item[aria-current="page"]`、`.ds-dialog[open]`、`.ds-switch input:checked`、`.ds-input[aria-invalid="true"]`；不再使用 `.is-active`、`.is-open` 等独立状态类与脚本切换样式类。
- 细指针悬停、按下、弹窗进入、背景呼吸、开关滑块与旋转环全部在组件层以锁定动效变量声明；`hover` 位移包在 `@media (hover: hover) and (pointer: fine)` 内，`prefers-reduced-motion: reduce` 在 `base.css` 与组件层同时停止动画与过渡。
- 模板声明规则：布局与间距使用批准刻度上的工具类（`flex`、`grid`、`gap-4`、`p-4`、`lg:px-6`、`max-w-main`）；语义颜色使用主题工具类（`bg-surface-1`、`text-ink`、`border-line`、`bg-action`、`text-on-fill`）；排版使用 `font-display`、`text-h1 sm:text-h1-lg`、`text-article`、`tracking-title`；交互组件使用 `.ds-*` 类并附加布局工具。禁止在模板中拼接类名字符串、使用默认 Tailwind 色板名称、写入 `[#hex]`、`[13px]` 等任意值、使用 `transition-all` 或在表单与内容组件中重复定义状态配色。
- 动态值与一次性内联样式只允许传入 CSS 自定义属性（例如搜索结果动画延迟 `style="--stagger: 55ms"` 并在组件 CSS 中使用 `animation-delay: var(--stagger)`），禁止通过内联 `style` 写入颜色、字号、间距或布局尺寸；页面级局部样式只允许用于内容生成的坐标或比例，并必须引用语义变量。
- 构建与检查：`@tailwindcss/vite` 继续在 `astro.config.mjs` 中注册；不添加 `tailwind.config.js` 或 `@config`。新增静态检查（进入 `pnpm test`）扫描 `src/components`、`src/pages`、`src/layouts` 与 `src/style`（`tokens.css` 中的令牌定义除外；`src/style/sonnet.css` 豁免裸色值与令牌规则以维持音乐页 `.sonnet-root` 原有深色演出视觉，但必须校验其全部选择器严格限定在 `.sonnet-root` 作用域内），确认不存在裸色值、任意值工具、旧默认色板/圆角/字号类名、`transition: all` 和模板内联颜色尺寸；确认 `theme.css` 中存在锁定命名空间与关键声明。

### 16. 测试策略保持克制

复用现有测试基础设施：Vitest 四个项目、`tests/vrt/helpers/chrome.mjs` 的零依赖 CDP 客户端与 npm 脚本入口。不新增浏览器测试框架。

- 单元测试只覆盖带分支的纯逻辑：主题模式解析与系统回退、动态偏好与减少动态效果优先级、弹窗滚动锁计数、点击区域资格判断；图片尺寸读取逻辑如有纯函数则覆盖本地/远程分支。避免为 CSS 类名和纯展示标记编写测试。
- 集成测试继续验证现有构建产物契约，并补充结构化断言：Markdown 本地图片输出 `width`/`height`，既有图片懒加载与 `decoding` 属性保留，搜索索引与 llms 输出不变。
- 浏览器交互测试合并为少量流程用例：打开/关闭搜索（按钮、Escape、遮罩、内部点击）与焦点恢复、搜索输入与结果打开、移动目录导航与分类按钮展开状态、外观设置修改主题与开关并刷新保持、原生 radio 方向键与开关空格操作、减少动态效果、跳到正文首个焦点、焦点不被固定顶栏与移动底栏遮挡、320px 与 390px 下 44px 热区与 8px 间距、页面缩放不被禁用与弹窗滚动锁。
- 点击光效浏览器流程：首次点击前无引擎请求与画布、首次点击只播放一次、加载期间释放不产生幽灵效果、弹窗打开时点击位于顶层且不夺焦点、触摸滚动触发取消且页面滚动正常、隐藏/减少动态效果/销毁后资源清理。
- 视觉回归基线保持少量代表场景：浅色桌面首页、浅色桌面文章页、暗色桌面首页、移动端首页、搜索弹窗与外观设置弹窗。截图前模拟减少动态效果、遮住动态时间与摘要文本，并等待字体加载；背景两层反相呼吸通过计算样式断言，不依赖截图时间相位。
- 无障碍使用 `axe-core` 注入首页、文章页、搜索弹窗与外观设置弹窗做浅色及暗色抽查，并保留键盘、焦点与名字断言；移动目录通过浏览器流程做语义断言，不逐页重复扫描全部路由。
- 资源检查验证新增图片、字体与脚本构建成功且无 404、各页面初始与后续界面资源不请求外部域名、点击前不加载光效分包、关于页头像本地返回成功；文章正文中作者显式引用的远程图床图片保持既有懒加载行为，测试中仅作为内容图片单独检查，不纳入界面资源外部域名断言。
- 性能验收不使用 Vitest 伪造指标，按第 14 节使用 Chrome DevTools MCP 对生产静态预览采集 LCP、CLS、INP、TBT、网络传输与请求列表，写入 `docs/performance-report.md`；既有集成测试只需对可静态检查的预算做辅助断言（如初始 HTML 不引用外部域名、字体预加载存在、图片宽高属性存在）。

## Risks / Trade-offs

- **`ba-click-fx` 的 Node 版本声明高于项目下限**：包声明 `engines.node >= 24`，项目声明 `>=22.12.0`。缓解：使用 pnpm 10.32.1 在项目实际支持的 Node 版本下安装、构建并运行浏览器验证；若安装策略阻断，再根据工具链证据调整处理方案。
- **深色主题保留浅色顶栏**：暗色页面顶部出现浅色横条，视觉明暗对比更强。缓解：这是保证双色主标题标志可读与参考顶栏形象一致的最稳妥方案；顶栏使用浅色纸面与清晰结构线，正文与侧栏保持深色，VRT 覆盖暗色首页评审实际观感。
- **白色与浅色背景上 `screen` 合成降低光效可见度**：这是参考仓库确认过的网页视觉近似。缓解：保持上游推荐配置与默认参数，不在浅色主题上私自调参；通过浏览器交互与人工查看确认可辨认度，并记录该近似边界。
- **原生 dialog 的 top layer 与光效 popover 顺序**：普通 z-index 无法越过后打开的模态弹窗。缓解：宿主使用手动 popover，在点击、弹窗打开或关闭后重新置顶，并通过“弹窗内点击”浏览器用例验证。
- **移动端目录与桌面目录重复渲染**：窄屏原生 `<details>` 与桌面固定目录共用同一份标题数据，可能产生重复锚点链接。缓解：通过 CSS 按断点隐藏其中一个，隐藏元素不进入可访问性树；无 `id` 冲突，不新增脚本。
- **文章图片尺寸读取增加构建复杂度**：`image-size` 需要解析源文件路径。缓解：只在构建期处理 `public/images` 下的本地源图，失败时保持原 `<img>` 输出并由现有图片引用检查告警，远程图片不处理；为其纯路径解析逻辑补充单元测试。
- **VRT 因背景动画与字体产生不稳定差异**：缓解：截图场景模拟减少动态效果、等待 `document.fonts.ready` 并遮住动态文本；背景动画单独通过计算样式验证。
- **字体自托管增加本地资源体积**：仅导入拉丁子集与有限字重，中文继续使用系统字体。缓解：资源断言检查分包与请求来源，不引入完整中文字体文件；预加载仅限两个关键圆润字体文件，Fira Code 不预加载。
- **Chrome DevTools MCP 测量受机器负载与外部函数影响波动**：缓解：统一使用本地静态生产预览、冷缓存、固定视口/节流配置与固定场景脚本，每场景连续采集 3 次取中位数并记录原始 trace；静态预览不调用外部 AI 摘要服务，避免第三方延迟进入指标；同一机器同一会话内完成同阶段对比。
- **AI 摘要成功态无法在静态预览中直接产生**：缓解：静态预览记录失败状态的布局表现，成功态通过锁定最小高度与计算样式/组件检查约束，摘要服务与请求路径保持原契约。
- **性能预算与功能需求冲突**：例如双字重预加载、背景几何纹理或点击光效增加请求。缓解：预算已为初始请求数、首屏图片与初始 JS 留出空间；点击光效与搜索引擎坚持按需加载，若某场景超预算，以简化资源或减少同步工作解决，不删除无障碍、焦点与输入保护要求。
- **五阶段边界模糊**：缓解：阶段 2 只做结构去重、解耦与不改变外观的性能优化；阶段 3 单独记录重构效果；阶段 4 按四批逐次替换视觉并每批核对；阶段 5 统一收口测试与最终性能采集。
- **文案基线过度脆弱**：整页文本全等比较会被新增控件文案打破。缓解：快照只记录既有页面可见文本，测试断言这些文本在改造后仍存在，新增文案与新增控件不导致失败。

## Migration Plan

1. 确认既有基线与性能基线：确认现有测试与构建状态，记录当前 VRT 基线、移动端与弹窗行为，生成既有界面文案快照；按第 14 节使用 Chrome DevTools MCP 采集基线并写入 `docs/performance-report.md`，保存 `.tmp/performance/baseline/` 原始 trace；本设计稿中的所有锁定值随变更一并生效。
2. 当前前端体系重构：引入语义令牌与样式分层，拆分应用外壳并迁移页面，迁移搜索模块与原生 dialog 语义，侧栏改用原生 `<details>`；保持当前配色与布局接近原状；同步完成不改变外观的性能优化：移除 CDN 字体并自托管 Fira Code、本地图片宽高、AI 摘要占位、静态界面图片尺寸与头像自托管、核对按需加载边界。
3. 核对重构效果：运行单元、集成、e2e、文案快照与 VRT 对比，按第 14 节采集重构后性能并更新报告；修复功能、视觉或性能回退后再次核对，通过后才开始风格迁移。
4. 新风格分步迁移：第一批替换基础视觉与外壳（最终令牌、字体、品牌标志、几何背景、顶栏、侧栏、移动底栏与目录弹窗）；第二批迁移文章列表与阅读页（列表、正文、AI 摘要、目录与移动可折叠目录）；第三批迁移关于页与音乐页；第四批加入外观设置与点击光效。每批完成后运行对应构建、文案基线、浏览器流程与关键性能快速复核，再进入下一批；全部完成后更新并人工评审视觉回归基线。
5. 测试验证与性能终验：运行单元、集成、e2e、VRT、覆盖率、无障碍、触控与输入保护检查，补充许可与来源文档，清理废弃样式类、旧搜索脚本、旧背景标记与外部头像引用，完成全部代码改动后再按第 14 节采集最终性能并完成基线/重构后/最终比对。

各阶段以文件编辑方式保持可回退：旧视觉重构阶段不删除旧资源引用直到新外壳验证完成；每批风格迁移完成并通过核对后再移除该批对应的废弃样式或标记。回退通过还原对应阶段的文件编辑完成，不使用版本控制命令回滚。
