# ba-frontend-redesign 实施计划

按 `openspec/changes/ba-frontend-redesign/tasks.md` 的 39 项任务和五个阶段执行。开始写代码前切换到执行代理。

## 执行约束

- 工作区已有与本次变更无关的未提交改动，包括 `AGENTS.md`、`README.md`、`astro.config.mjs`、`package.json`、`pnpm-lock.yaml`、`src/lib/remark-image-cdn.mjs`、`tests/integration/pipeline.test.ts`、`tests/remark-plugins.test.ts`、`vitest.config.ts`、`src/pages/about/index.astro`、`public/images/about/` 与 `posts/`。每次编辑前重新读取相关文件，保留这些改动，不使用 Git 回滚。
- 每完成一项任务就更新 `openspec/changes/ba-frontend-redesign/tasks.md` 的复选框。前一阶段的退出条件未满足时，不进入下一阶段。
- 每次完成源码修改后，重新运行 `pnpm build`，再执行依赖 `dist/` 的 e2e 与 VRT。性能数据只使用 `pnpm build` 与 `pnpm preview --host 127.0.0.1 --port 4321` 的生产静态预览采集，并通过 Chrome DevTools MCP 执行。
- 当前 Node 为 `v26.13.1`，满足 `ba-click-fx@1.3.15` 的 `engines.node >= 24`；`pnpm` 为 `10.32.1`。

## 阶段 1：确认既有基线与性能基线

1. **1.1 运行现状检查**
   - 执行 `pnpm test`、`pnpm build`、`pnpm test:e2e`、`pnpm test:visual`。
   - 记录通过状态、失败项、构建产物中 JS/CSS 大小与已知问题；已有失败如实记录，不通过修改测试掩盖。
2. **1.2 建立文案快照**
   - 新增 `tests/fixtures/ui-copy-baseline.json`，记录首页、分类页、标签页、文章页、关于页、音乐页的可见文本、可访问名称与图片替代文本。
   - 复用现有静态服务器与 `tests/vrt/helpers/chrome.mjs` 的 Chrome CDP 能力采集，避免手写 HTML 解析。跳过旧主题切换按钮；站点名称通过品牌标志的替代文本保留。
   - 添加存在性测试，先用改造前构建运行通过。
3. **1.3 建立性能报告骨架**
   - 创建 `docs/performance-report.md`，写入锁定路由、移动端与桌面端配置、场景脚本、预算表和阶段列结构。
   - 将 `.tmp/` 加入 `.gitignore`，确定原始 trace 目录 `.tmp/performance/baseline/`。
4. **1.4 采集加载基线**
   - 路由：`/`、`/posts/Nextjs%E5%AD%A6%E4%B9%A0%E7%AC%94%E8%AE%B0/`、`/about/`。
   - 移动端：`390x844x3,mobile,touch`、Slow 4G、CPU 4x、浅色、`prefers-reduced-motion: no-preference`；桌面端：`1440x900x1`、不节流、CPU 1x、浅色、同动态偏好。
   - 每个场景使用 `performance_start_trace`（`reload: true`、`autoStop: true`、`ignoreCache: true`）连续采集 3 次，取中位数；用 `performance_analyze_insight`、`list_network_requests`、`get_network_request`、`list_console_messages` 记录 LCP、CLS、TBT、传输量、请求数与主要 Insight。静态预览下 `/api/summary` 的预期不可用响应单独登记。
5. **1.5 采集交互基线**
   - 使用 `autoStop: false` 的 trace 执行现有搜索打开与输入、主题切换、首屏点击和现有导航操作，保存到 `.tmp/performance/baseline/`，把基线结果写入报告。当前尚不存在的交互项留到风格迁移后采集。

## 阶段 2：当前前端体系重构

1. **2.1 建立 Tailwind CSS v4 分层与原子化配置**
   - 将 `src/style/index.css` 改为入口，仅导入 Tailwind 与分层样式。
   - 新增 `tokens.css`、`theme.css`、`base.css`、`prose.css` 与 `components/{shell,button,dialog,content,form,feedback}.css`。
   - `tokens.css` 使用 `--ds-ref-*` 与 `--ds-*` 建立完整令牌角色，浅色值放在 `:root`，暗色覆盖放在 `:root.dark`。本阶段先按当前外观值填充，保持与现有截图接近；令牌最终值在 4.1 替换。
   - `theme.css` 使用 `@custom-variant dark`、`@theme` 重置命名空间并声明字体、字号、字重、字距、行高、断点、容器、圆角、曲线与关键帧，使用 `@theme inline` 映射颜色与阴影，使用 `@utility` 声明焦点环、安全区与锚点工具。不创建 `tailwind.config.js`，不使用 `@config`。
   - 迁移 `src/components`、`src/pages`、`src/layouts` 中的模板类名，把组件内联 `<style>` 迁入 `components/*.css`，将旧 `surface-panel` 等视觉类替换为语义组件类。
   - 为 VRT 涉及的文章正文、首页列表和分类列表增加稳定语义钩子或 `data-vrt` 属性，更新 `tests/vrt/articles.vrt.test.ts` 选择器。
   - 检查 `astro.config.mjs` 中 llms 的 `ignoreSelectors`，类名变更后同步更新，保证 llms 输出保持原有内容。
   - 执行 `pnpm build`，检查生成样式中存在语义工具类且不再生成未使用的默认色板、圆角、字号和 `2xl`；运行 `pnpm test:visual`。
2. **2.2 统一应用外壳**
   - 改造 `src/layouts/BaseLayout.astro`，承载背景层、跳到正文链接、顶栏、桌面侧栏、主内容区与主题初始化脚本；页面不再自行渲染导航与页面级背景包装。
   - 添加 `viewport-fit=cover`、首个 Tab 可见的“跳到正文”链接，目标为 `<main id="main-content" tabindex="-1">`。
   - 首页、分类页、标签页、关于页、文章页与音乐页迁移到新外壳；音乐页通过属性关闭侧栏。
   - 现有背景的页面差异先通过外壳属性或变体保持接近原状，阶段 4 再替换为统一几何背景。
   - 更新 `tests/e2e/site.e2e.test.ts` 的图片断言，限定到文章正文中的 `.markdown-content img`，首屏品牌标志不纳入懒加载断言。
3. **2.3 精简页面与数据装配**
   - 在 `BaseLayout` 中统一通过现有 `getAllPosts`、`groupPostsByCategory`、`groupPostsByTag` 生成导航条目，按路由和 `activeCategory`、`activeTag` 判定高亮。
   - 移除 `ArticleView.astro` 的完整分类与标签条目参数，移除各页面重复的背景标记、顶部偏移包装、侧栏与导航传参。
   - 构建后检查每页仅有一处外壳背景结构。
4. **2.4 侧栏改用原生折叠**
   - `SidebarNav.astro` 的分类与标签分组改为原生 `<details>`/`<summary>`，当前项所在分组默认带 `open`。
   - 删除折叠脚本与 `grid-rows` 状态类，高亮改用 `aria-current="page"`，删除 `.is-active` 依赖。
   - 验证默认展开、高亮与无脚本交互。
5. **2.5 原生 dialog 与搜索迁移**
   - 新增 `src/features/overlays/dialog-controller.ts`，管理 `showModal()`、`close()`、`cancel`、遮罩点击、滚动锁计数、焦点恢复与触发按钮的 `aria-expanded`。
   - 将 `src/scripts/global-search.js` 迁移为 `src/features/search/global-search.ts`，保留搜索索引路径、`searchPosts`、`Ctrl/Cmd+K`、`/` 快捷键（输入控件内不触发）、`Enter` 打开首条结果与 `160ms` 防抖。
   - `GlobalSearch.astro` 改用原生 `<dialog>` 骨架，补齐 `aria-labelledby`、结果状态实时区域、加载中 `aria-busy` 与关闭按钮可访问名称。
   - 保留旧脚本到 5.7 再删除，5.7 之前确保没有任何引用。
6. **2.6 自托管 Fira Code**
   - 引入 Fontsource 的 Fira Code 拉丁子集 400 与 500 字重，不预加载。
   - 从 `BaseLayout.astro` 删除 `cdnjs.cloudflare.com` 的预连接与样式表，改为本地字体导入与 `--font-mono` 令牌。
   - 验证页面不再请求外部样式与字体。
7. **2.7 图片尺寸、摘要占位与头像自托管**
   - 新增构建期图片尺寸读取依赖 `image-size`，扩展 `src/lib/remark-image-cdn.mjs` 或新增配套 remark 插件，在改写为 `/cdn-img/...` 前读取 `public/images` 本地源图尺寸并写入 `<img>` 的原始 `width`/`height`；远程、`data:` 与无法解析的地址保持原行为。插件顺序保持 `remarkImageCdn → remarkKeepImageAsHtml → remarkMermaidToHtml → remarkReadingTime`。
   - 为关于页项目横幅、静态图片补充宽高或固定宽高比容器；头像下载为 `public/images/about/avatar.webp`，写入显示尺寸 `80px`/`96px` 与原有 `alt`；保留工作区已有的 `public/images/about/` 文件，先检查再使用。
   - 在 `tokens.css` 声明 AI 摘要最小高度 `--ds-ai-summary-min-mobile: 184px` 与 `--ds-ai-summary-min: 160px`，由摘要组件类应用。
   - 更新 remark 单元测试与集成断言，验证本地文章图片具备宽高且保留 `loading="lazy"`、`decoding="async"`。
8. **2.8 核对按需加载边界**
   - 确认搜索索引与 FlexSearch 仅在查询长度达到 2 后请求并缓存。
   - 确认 `mermaid-init.ts` 仅在存在 `pre.mermaid` 时动态导入 Mermaid。
   - 确认初始请求不含搜索索引、FlexSearch、Mermaid 与点击光效分包；点击光效在 4.11 接入后复核同一约束。
9. **2.9 添加设计语言静态检查测试**
   - 新增 `tests/design-language.test.ts` 并纳入 `pnpm test` 的 unit 项目，扫描 `src/components`、`src/pages`、`src/layouts` 与 `src/style`（`tokens.css` 令牌定义除外）。
   - 断言不存在裸色值、`[#hex]` 与像素任意值、Tailwind 默认色板/圆角/字号类、`transition: all`、`transition-all`、模板中的颜色尺寸内联样式与动态拼接类名；允许通过 `style="--stagger: ..."` 传入自定义属性。
   - 断言 `theme.css` 含锁定命名空间重置、字体、字号、断点、容器、圆角、曲线与关键帧声明。
   - 执行测试前先处理“需要确认的规划缺口”中的 `sonnet.css` 规则。

## 阶段 3：核对重构效果

1. **3.1 功能、文案与视觉核对**
   - 运行 `pnpm test`、`pnpm build`、`pnpm test:e2e`、文案基线测试、`pnpm test:visual`，记录统一外壳与原生 dialog 带来的预期视觉差异，确认功能与内容没有退化。
2. **3.2 采集重构后性能**
   - 用与阶段 1 相同的路由、配置、3 次中位数与 trace 协议采集，保存到 `.tmp/performance/refactor/`，更新报告中的重构后列。
   - 核对界面资源外部请求为 0、CLS ≤ 0.1、初始 JS ≤ 60KB gzip、CSS ≤ 30KB gzip、请求数 ≤ 20，并检查相对基线没有超过预算或 10% 的回退。
3. **3.3 修复回退并复测**
   - 对性能或行为回退先定位原因并修复，再按同一协议复测；在报告中记录复测结果与结论。
4. **3.4 重构效果确认**
   - 确认没有未解决回退、控制台错误与布局破损后，才开始第一批新风格迁移。

## 阶段 4：新风格分步迁移

1. **4.1 最终令牌与组件声明**
   - 按设计稿第 2 节与参考仓库映射表，将 `tokens.css` 的浅色/暗色最终色值、阴影、背景呼吸、焦点、布局与层级变量替换为锁定值。
   - 按设计稿第 15 节设置 `theme.css` 的最终字体、字号、字重、字距、行高、断点、容器、圆角、曲线与关键帧。
   - 在 `@layer components` 完成 `ds-*` 组件与状态样式：按钮、图标按钮、内容条、链接卡片、空状态、输入框、分段单选、开关、状态标签、目录链接、弹窗、外壳导航与正文。
   - 状态由 `aria-pressed`、`aria-current`、`aria-expanded`、`aria-busy`、`:disabled`、`[open]`、`[aria-invalid]` 驱动；内容容器与按钮保持 0° 平直圆角，不出现紫色强调，按钮填充仅限青蓝、浅蓝、白色、黄色四种。
   - 运行设计语言静态检查。
2. **4.2 素材、字体、标志与依赖**
   - 先核对参考仓库提交：`ba-frontend-style` `8360731` 与 `ba-click-fx` `a803ab2`，读取 `assets/ba.css`、`ba-content.css`、`ba-variants.css`、`bottom-nav-icons.svg`、`brand-logo/generator.js`、`references/*.md` 与 `src/config.js`、`src/engine-config.js`。
   - 将几何背景、顶栏纹理、弹窗拼片与导航相关素材复制到 `src/assets/ba/`，确认引用文件名与设计映射一致。
   - 接入 Fontsource 的 M PLUS Rounded 1c 拉丁子集 700/800，仅预加载两个关键 WOFF2 并设置 `font-display: swap`；引入原创底部导航 SVG 图标资源。
   - 使用许可明确的圆润字体离线生成 `public/brand/site-title.png` 透明 PNG，两段文字为“蔚蓝 / 之家”，2x 导出并记录实际 `width`/`height`。
   - 添加 `ba-click-fx@1.3.15` 依赖；登记素材、生成器字体、点击光效与字体许可来源，形成 `THIRD_PARTY_NOTICES.md` 初稿。
   - 执行构建，检查新增资源齐全、无 404、页面界面资源不请求外部域名。
3. **4.3 外壳与弹窗风格实现**
   - 实现统一背景层：静态网格底图加两层几何纹理，`1080px × 1080px`、`mix-blend-mode: screen`、反相呼吸相位、`1.25s linear infinite alternate`，通过 `contain: strict` 或等效隔离避免整页重绘；支持页面隐藏暂停、背景动画开关与减少动态效果。
   - 实现顶栏：移动 `60px`、桌面 `72px`，另加安全区；两种主题保持浅色纸面表面与 `topbar-ink`；左侧 `Common_Top_Menu_Bg` 纹理、遮罩渐淡与 `opacity: 0.72`；品牌标志桌面 `40px`、移动 `36px`，图片 `alt="蔚蓝之家"` 加视觉隐藏“首页”组成可访问名称。
   - 实现侧栏：宽 `280px`，桌面断点 `1024px`，底色 `#C5EAFB`/暗色 `#0E2138`，独立滚动与 `overscroll-behavior: contain`，原生折叠与当前项高亮。
   - 实现移动底栏：高 `78px` 加安全区，四项首页、分类、音乐、关于，底栏底色与顶部青色线、选中黄线、图标尺寸 `30/27/25px`；分类按钮具备 `aria-haspopup="dialog"`、`aria-expanded`、`aria-controls` 与可访问名称。
   - 实现移动目录弹窗：底部面板、最大高度 `88dvh`、标题“分类与标签”、复用侧栏导航内容与既有文案。
   - 实现搜索弹窗宽窗 `1080px`、外观设置弹窗 `560px`、弹窗标题带 `72px/64px`、标题与操作区固定、正文区独立滚动与遮罩关闭规则。
   - 验证 `1440px`、`768px`、`390px` 与 `320px` 布局、导航高亮与焦点流程。
4. **4.4 首页移动端快速性能复核**
   - 使用 Chrome DevTools MCP 对首页执行快速 trace 与网络检查，核对 LCP、CLS、新增请求、背景几何纹理 ≤ 40KB、首屏图片 ≤ 120KB，并更新报告。
5. **4.5 文章列表、分类与标签页**
   - 将 `PostList.astro`、分类页与标签页迁移为平直圆角内容条：`surface-1` 底、`border` 描边、圆角 `10px`、内边距与序号列规则按设计稿执行；已访问或当前项使用语义属性。
   - 空状态、标签筛选 chip、分页或列表标题按组件类迁移，不修改既有文案。
   - 运行相关测试、文案基线与浏览器检查。
6. **4.6 文章页与阅读体验**
   - 迁移 `ArticleView.astro`、`AiSummary.astro`、`TableOfContents.astro` 与正文 `prose.css`：标题层级、正文 `17px/1.85`、测量宽 `40em`、代码与表格横向滚动、等宽数字、`text-wrap: balance`/`pretty`。
   - AI 摘要应用 `160px` 桌面、`184px` 手机最小高度与锁定组件样式；图片失败占位 `.img-fallback` 使用语义令牌。
   - 桌面宽屏右侧固定目录 `220px`、顶部偏移 `calc(var(--header-height) + env(safe-area-inset-top) + 24px)`，当前项高亮使用语义属性。
   - 验证文章页测试、文案基线与视觉检查。
7. **4.7 窄屏原生可折叠目录**
   - 在 `1280px` 以下于文章信息区与 AI 摘要之间渲染原生 `<details>`，摘要文字“目录”，默认收起，内部链接与桌面目录共用锚点。
   - 无可用标题时两个目录形态都不渲染；通过断点样式隐藏对应形态，避免脚本控制。
   - 验证目录展开收起、锚点定位与移动端底部固定栏不遮挡锚点。
8. **4.8 含本地图片文章页移动端复核**
   - 对锁定文章路由执行快速性能 trace，检查图片宽高属性、LCP、CLS、请求数与图片传输预算，更新报告。
9. **4.9 关于页与音乐页**
   - 关于页迁移到新卡片、按钮、头像与项目横幅尺寸规则，保留全部既有资料文案与链接；本地头像显示 `80px`/`96px` 并保留原 `alt`。
   - 音乐页接入新顶栏与无侧栏全宽布局，最大宽度 `1440px`；`.sonnet-root` 的深色演出区域与 Sonnet 许可区域保持原视觉和交互，不移除作用域。
   - 验证页面测试、文案基线与视觉检查。
10. **4.10 外观设置与主题/动态偏好**
    - 新增 `src/features/appearance/` 主题模块，维护 `localStorage.theme` 的 `light`、`dark`、无键跟随系统三种状态；监听系统主题变化与跨标签 `storage` 同步，更新 `.dark`、`color-scheme`、`theme-color`。
    - 新增动态偏好模块，使用 `ba-bg-motion` 与 `ba-click-fx` 存储 `on`/`off`，默认开启；`prefers-reduced-motion: reduce` 优先并禁用开关，通过 `aria-describedby` 关联锁定说明。
    - 在 `BaseLayout` 保留最小首次绘制前脚本，按存储与系统主题设置根元素 `.dark`、`color-scheme` 与 `theme-color`。
    - 新增外观设置弹窗，使用原生 `<fieldset>`、`<legend>`、同名 radio、开关输入与锁定文案；移除旧主题切换按钮；修改即时生效，Escape、遮罩与“完成”关闭后保留设置并恢复焦点。
    - 验证主题持久化、系统变化、键盘操作、减少动态效果与开关保持。
11. **4.11 点击光效运行时**
    - 新增 `src/features/click-fx/runtime.ts`，模块入口随外壳脚本加载，引擎通过动态 `import('ba-click-fx')` 在首次合格指针操作时加载。
    - 引擎配置只包含 `target`、`inputSource: 'manual'`、`outputCompositing: 'browser-overlay'`、`hostCompositing: 'screen'`、`hostCompositingSurface: 'dom-backdrop'`，不覆盖上游视觉参数、主题色或时间倍率。
    - 宿主固定全视口、`aria-hidden="true"`、`pointer-events: none`、`popover="manual"` 并调用 `showPopover()`；根监听使用 `passive: true`，不调用 `preventDefault()`，不注册抢占滚动的触摸或滚轮监听。
    - 使用递增令牌处理异步加载与活动指针：加载期间抬起或取消使令牌失效，加载完成时仍在按下则补发一次按下与后续移动，已经抬起则只补发一次点击。
    - 接入 `data-ba-fx="off"` 排除、弹窗顶层置顶、触摸滚动 `pointercancel` 清理、页面隐藏与减少动态效果释放，以及 `destroy()` 移除监听、宿主与画布。
    - 验证开关、减少动态效果、页面可见性与销毁流程。
12. **4.12 逐页人工核对**
    - 在桌面与移动视口逐页检查首页、分类页、标签页、文章页、关于页、音乐页与各弹窗，记录布局破损、遮挡、遗漏换装区域与可读性问题；发现问题先修复再进入阶段 5。

## 阶段 5：测试验证与性能终验

1. **5.1 更新视觉回归基线**
   - 更新 VRT 场景：浅色桌面首页、浅色桌面文章页、暗色桌面首页、移动端首页、搜索弹窗、外观设置弹窗。
   - 截图前模拟减少动态效果、等待字体加载、遮住动态时间与摘要文本；背景两层反相呼吸通过计算样式断言。
   - 使用 `VRT_UPDATE=1` 生成基线并人工评审，再运行 `pnpm test:visual` 通过。
2. **5.2 点击光效与输入保护浏览器流程**
   - 在真实 Chrome 中验证：首次操作前后无引擎请求与画布、首次点击只播放一次、加载期间释放不产生残留效果、弹窗打开时点击显示在顶层且不夺取焦点、触摸滚动触发 `pointercancel` 后页面正常滚动、隐藏或减少动态效果或销毁后资源清理。
3. **5.3 扩展端到端检查**
   - 补充文案基线、界面资源来源（排除文章正文作者引用的远程图床图片，单独检查本地图片文章页）、点击前不加载光效分包、新增资源返回成功、320px 与 390px 无横向滚动、44px 热区与 8px 间距、跳到正文首个焦点、焦点不被固定栏遮挡、页面缩放未被禁用与弹窗滚动锁。
   - 复用现有浏览器辅助与测试入口，不引入新的浏览器测试框架。
4. **5.4 无障碍抽查**
   - 添加 `axe-core` 开发依赖，对首页、文章页、搜索弹窗与外观设置弹窗在浅色和暗色主题下注入扫描；保留键盘、焦点与可访问名称断言，第三方组件例外单独记录。
5. **5.5 覆盖率门禁**
   - 将新增纯逻辑文件纳入 `vitest.config.ts` 的 coverage include 列表：主题模式解析、动态偏好与减少动态效果优先级、dialog 滚动锁计数、点击光效资格判断、图片尺寸读取辅助函数。
   - 运行 `pnpm test:coverage`，满足现有 70% 门禁。
6. **5.6 许可文档与关于页说明**
   - 完成 `THIRD_PARTY_NOTICES.md`，记录 `ba-frontend-style` MIT 素材、主标题生成器与字体来源、`ba-click-fx` MIT 与第三方声明、Fontsource 字体许可证。
   - 在关于页末尾加入锁定文案：`界面风格参考 BA Frontend Style 与 ba-click-fx（MIT 许可），第三方声明见仓库 THIRD_PARTY_NOTICES.md。`
   - 验证既有文案不变。
7. **5.7 清理废弃实现**
   - 删除废弃旧样式类、旧 `src/scripts/global-search.js`、旧背景结构、旧主题切换按钮标记与外部头像引用。
   - 不删除仍被文章、OG 图片或谱面资源引用的公开资源。
   - 构建并运行引用检查，确认无新增警告。清理必须发生在最终性能采集之前。
8. **5.8 最终性能采集与报告**
   - 使用生产静态预览按锁定协议采集全部移动端与桌面端加载场景，每个场景 3 次取中位数；采集交互场景：搜索打开并输入“缓存”后关闭、外观设置切换深色与开关、首次点击触发光效、移动目录打开分组后关闭。
   - 保存 `.tmp/performance/final/` 原始 trace，使用 `performance_analyze_insight`、`list_network_requests`、`get_network_request` 与 `list_console_messages` 核对指标、外部请求、按需分包与控制台状态。
   - 更新 `docs/performance-report.md`，并列展示基线、重构后、快速复核与最终结果，逐项核对移动端与桌面端 LCP、CLS、INP、TBT、初始 JS/CSS、请求数、首屏图片、首页背景传输与按需加载约束；列出已关闭与保留的 Insight。若预算未达标，先修复并重新采集。
9. **5.9 最终门禁与契约核对**
   - 运行 `pnpm test`、`pnpm build`、`pnpm test:e2e`、`pnpm test:visual`、`pnpm test:coverage`。
   - 核对 `posts/` 内容、frontmatter、路由、数字短地址、`canonical`、sitemap、`search-index.json`、`/posts/*.md`、llms 文本、`/api/summary` 请求路径与 `/music` 音频响应契约保持原样。
   - 运行 `openspec validate "ba-frontend-redesign" --strict`，确认任务全部勾选并记录遗留事项。

## 需要确认的规划缺口

`src/style/sonnet.css` 当前包含约 106 处裸色值，并且规范要求音乐页保留 `.sonnet-root` 的原有深色演出视觉与交互；同时任务 2.9 的静态检查要求扫描 `src/style`（仅排除 `tokens.css` 令牌定义）。如果直接执行，静态检查会与音乐页保留原视觉的要求冲突。

建议在进入 2.9 前把这条例外写入 `specs/frontend-visual-system/spec.md` 与 `design.md`：静态检查对 `src/style/sonnet.css` 豁免裸色值规则，要求其保持所有选择器限定在 `.sonnet-root` 作用域内，并继续通过构建与音乐页测试。另一种处理方式是将音乐页配色改为令牌变量，这需要扩大令牌范围并修改音乐页样式。需要确认采用豁免规则后再开始执行。
