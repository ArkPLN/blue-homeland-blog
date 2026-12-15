# Third-Party Notices

本仓库界面重构、点击光效、字体与音频演示使用了以下开源项目或公开许可资源。

## 1. BA Frontend Style

- Repository: `https://github.com/Tommhy0/ba-frontend-style`
- Pinned Commit: `83607316954eb7e6ee77c19f879aa5e1debad87c`
- License: MIT (`Copyright (c) 2026 Tommhy0`)
- Usage in this repo:
  - 几何背景与界面装饰纹理（已复制至 `src/assets/ba/`）：`Scenario_Bg.png`、`UITex_BGPoliLight_1.png`、`UITex_BGPoliLight_4.png`、`Common_Top_Menu_Bg.png`、`Popup_Img_Deco_1.png`、`Popup_Img_Deco_2.png`。
  - 参考颜色、圆角、动效节奏与开关/顶栏/弹窗结构规范。

## 2. bluearchive-logo (Adapted Generator & Halo/Cross Assets)

- Upstream Repository: `https://github.com/nulla2011/bluearchive-logo`
- Upstream Commit Referenced by BA Frontend Style: `08ae82cb5670aa5aeab6b4f9c1073149ab454b2e`
- License: MIT (`Copyright (c) 2023 nulla`)
- Usage in this repo:
  - 使用上游 Canvas 合成算法、`halo.png` 与 `cross.png` 离线生成 `public/brand/site-title.png`（“蔚蓝之家” 2x 透明 PNG）。
  - 渲染时使用系统安装的 **Noto Sans SC**（SIL Open Font License 1.1），未将中文字体文件随仓库发布。

## 3. ba-click-fx

- Package: `ba-click-fx@1.3.15` (`https://github.com/CialloKing/ba-click-fx`)
- License: MIT (`Copyright (c) 2026 CialloKing`)
- Upstream / Bundled Attribution retained per `node_modules/ba-click-fx/THIRD_PARTY_NOTICES.md`:
  - **BASpark** (`DoomVoss/BASpark`) — MIT (`Copyright (c) 2026 Doom`)
  - **BA-Spark-Cursor** (`VanillaNahida/BA-Spark-Cursor`) — MIT (`Copyright (c) 2026 Doom`)
  - **fflate** — MIT (`Copyright (c) 2026 Arjun Barrett`)

## 4. Self-Hosted Fonts (Fontsource)

- `@fontsource/m-plus-rounded-1c` (`^5.3.1`) — Font data licensed under SIL Open Font License 1.1; packaging MIT. Only Latin 700/800 subsets are imported and preloaded.
- `@fontsource/fira-code` (`^5.3.1`) — Font data licensed under SIL Open Font License 1.1; packaging MIT. Only Latin 400/500 subsets are imported.

## 5. Icons & Content Rendering Libraries

- `@lucide/astro` — ISC License.
- `simple-icons` — CC0-1.0.
- `mermaid` / `flexsearch` / `image-size` — respective open-source licenses in `package.json` / `node_modules`.

## 6. Music Page (/music) Audio Notice

- `/music` 页动态字幕引擎源自 Sonnet WebGL Demo（MIT），详见页面与 [license.ts](src/features/sonnet/license.ts)。
- 演示音频 `public/media/qingmingshanghetu`（《清明上河图（同花顺进行曲）》）为第三方版权作品，不在 MIT 许可范围内。
