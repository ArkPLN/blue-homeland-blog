import fs from 'node:fs';
import path from 'node:path';
import tokensCssRaw from '../style/tokens.css?raw';

export type GiscusThemeMode = 'light' | 'dark';

function readDefaultTokensCss(): string {
  if (typeof tokensCssRaw === 'string' && tokensCssRaw.includes(':root')) {
    return tokensCssRaw;
  }
  return fs.readFileSync(path.resolve(process.cwd(), 'src/style/tokens.css'), 'utf8');
}

function stripCssComments(css: string): string {
  return css.replace(/\/\*[\s\S]*?\*\//g, '');
}

function extractBlockBody(css: string, selectorRegex: RegExp): string {
  const match = selectorRegex.exec(css);
  if (!match) return '';
  const openIndex = css.indexOf('{', match.index);
  if (openIndex === -1) return '';

  let depth = 1;
  let i = openIndex + 1;
  while (i < css.length && depth > 0) {
    if (css[i] === '{') depth++;
    else if (css[i] === '}') depth--;
    i++;
  }
  return css.slice(openIndex + 1, i - 1);
}

function parseCustomProperties(blockBody: string): Record<string, string> {
  const vars: Record<string, string> = {};
  const declRegex = /(--[a-z0-9-]+)\s*:\s*([^;]+);/gi;
  for (const match of blockBody.matchAll(declRegex)) {
    vars[match[1]] = match[2].trim();
  }
  return vars;
}

function resolveValue(
  value: string,
  vars: Record<string, string>,
  seen: Set<string> = new Set(),
): string {
  return value.replace(/var\(\s*(--[a-z0-9-]+)\s*\)/gi, (full, name: string) => {
    if (seen.has(name)) return full;
    const target = vars[name];
    if (!target) return full;
    const nextSeen = new Set(seen);
    nextSeen.add(name);
    return resolveValue(target, vars, nextSeen);
  });
}

/**
 * 从 `src/style/tokens.css` 解析浅色/暗色语义颜色令牌，消除 var(--ds-*) 引用。
 */
export function resolveSiteColorTokens(
  mode: GiscusThemeMode,
  tokensCss: string = readDefaultTokensCss(),
): Record<string, string> {
  const clean = stripCssComments(tokensCss);
  const rootBody = extractBlockBody(clean, /:root\s*\{/);
  const darkBody = extractBlockBody(clean, /:root\.dark\s*\{/);

  const baseVars = parseCustomProperties(rootBody);
  const merged =
    mode === 'dark' ? { ...baseVars, ...parseCustomProperties(darkBody) } : { ...baseVars };

  const resolved: Record<string, string> = {};
  for (const [key, val] of Object.entries(merged)) {
    resolved[key] = resolveValue(val, merged);
  }
  return resolved;
}

function requireToken(tokens: Record<string, string>, name: string): string {
  const value = tokens[name];
  if (!value || value.includes('var(--ds-')) {
    throw new Error(`Missing or unresolved design token: ${name}`);
  }
  return value;
}

function syntaxBlock(mode: GiscusThemeMode): string {
  if (mode === 'dark') {
    return `
  --color-prettylights-syntax-comment: #8b949e;
  --color-prettylights-syntax-constant: #79c0ff;
  --color-prettylights-syntax-entity: #d2a8ff;
  --color-prettylights-syntax-storage-modifier-import: #c9d1d9;
  --color-prettylights-syntax-entity-tag: #7ee787;
  --color-prettylights-syntax-keyword: #ff7b72;
  --color-prettylights-syntax-string: #a5d6ff;
  --color-prettylights-syntax-variable: #ffa657;
  --color-prettylights-syntax-brackethighlighter-unmatched: #f85149;
  --color-prettylights-syntax-invalid-illegal-text: #f0f6fc;
  --color-prettylights-syntax-invalid-illegal-bg: #8e1519;
  --color-prettylights-syntax-carriage-return-text: #f0f6fc;
  --color-prettylights-syntax-carriage-return-bg: #b62324;
  --color-prettylights-syntax-string-regexp: #7ee787;
  --color-prettylights-syntax-markup-list: #f2cc60;
  --color-prettylights-syntax-markup-heading: #1f6feb;
  --color-prettylights-syntax-markup-italic: #c9d1d9;
  --color-prettylights-syntax-markup-bold: #c9d1d9;
  --color-prettylights-syntax-markup-deleted-text: #ffdcd7;
  --color-prettylights-syntax-markup-deleted-bg: #67060c;
  --color-prettylights-syntax-markup-inserted-text: #aff5b4;
  --color-prettylights-syntax-markup-inserted-bg: #033a16;
  --color-prettylights-syntax-markup-changed-text: #ffdfb6;
  --color-prettylights-syntax-markup-changed-bg: #5a1e02;
  --color-prettylights-syntax-markup-ignored-text: #c9d1d9;
  --color-prettylights-syntax-markup-ignored-bg: #1158c7;
  --color-prettylights-syntax-meta-diff-range: #d2a8ff;
  --color-prettylights-syntax-brackethighlighter-angle: #8b949e;
  --color-prettylights-syntax-sublimelinter-gutter-mark: #484f58;
  --color-prettylights-syntax-constant-other-reference-link: #a5d6ff;`;
  }

  return `
  --color-prettylights-syntax-comment: #6e7781;
  --color-prettylights-syntax-constant: #0550ae;
  --color-prettylights-syntax-entity: #8250df;
  --color-prettylights-syntax-storage-modifier-import: #24292f;
  --color-prettylights-syntax-entity-tag: #116329;
  --color-prettylights-syntax-keyword: #cf222e;
  --color-prettylights-syntax-string: #0a3069;
  --color-prettylights-syntax-variable: #953800;
  --color-prettylights-syntax-brackethighlighter-unmatched: #82071e;
  --color-prettylights-syntax-invalid-illegal-text: #f6f8fa;
  --color-prettylights-syntax-invalid-illegal-bg: #82071e;
  --color-prettylights-syntax-carriage-return-text: #f6f8fa;
  --color-prettylights-syntax-carriage-return-bg: #cf222e;
  --color-prettylights-syntax-string-regexp: #116329;
  --color-prettylights-syntax-markup-list: #3b2300;
  --color-prettylights-syntax-markup-heading: #0550ae;
  --color-prettylights-syntax-markup-italic: #24292f;
  --color-prettylights-syntax-markup-bold: #24292f;
  --color-prettylights-syntax-markup-deleted-text: #82071e;
  --color-prettylights-syntax-markup-deleted-bg: #ffebe9;
  --color-prettylights-syntax-markup-inserted-text: #116329;
  --color-prettylights-syntax-markup-inserted-bg: #dafbe1;
  --color-prettylights-syntax-markup-changed-text: #953800;
  --color-prettylights-syntax-markup-changed-bg: #ffd8b5;
  --color-prettylights-syntax-markup-ignored-text: #eaeef2;
  --color-prettylights-syntax-markup-ignored-bg: #0550ae;
  --color-prettylights-syntax-meta-diff-range: #8250df;
  --color-prettylights-syntax-brackethighlighter-angle: #57606a;
  --color-prettylights-syntax-sublimelinter-gutter-mark: #8c959f;
  --color-prettylights-syntax-constant-other-reference-link: #0a3069;`;
}

/**
 * 基于站点 `tokens.css` 生成供 giscus iframe 加载的自定义主题 CSS。
 */
export function buildGiscusThemeCss(mode: GiscusThemeMode, tokensCss?: string): string {
  const t = resolveSiteColorTokens(mode, tokensCss);

  const surface1 = requireToken(t, '--ds-color-surface-1');
  const surface2 = requireToken(t, '--ds-color-surface-2');
  const surface3 = requireToken(t, '--ds-color-surface-3');
  const ink = requireToken(t, '--ds-color-ink');
  const inkSecondary = requireToken(t, '--ds-color-ink-secondary');
  const inkMuted = requireToken(t, '--ds-color-ink-muted');
  const line = requireToken(t, '--ds-color-line');
  const lineStrong = requireToken(t, '--ds-color-line-strong');
  const link = requireToken(t, '--ds-color-link');
  const action = requireToken(t, '--ds-color-action');
  const actionHover = requireToken(t, '--ds-color-action-hover');
  const onFill = requireToken(t, '--ds-color-on-fill');
  const fillPale = requireToken(t, '--ds-color-fill-pale');
  const fillPaleHover = requireToken(t, '--ds-color-fill-pale-hover');
  const brandSoft = requireToken(t, '--ds-color-brand-soft');
  const brandRing = requireToken(t, '--ds-color-brand-ring');
  const disabledSurface = requireToken(t, '--ds-color-disabled-surface');
  const disabledInk = requireToken(t, '--ds-color-disabled-ink');
  const danger = requireToken(t, '--ds-color-danger');
  const structure = requireToken(t, '--ds-color-structure');
  const fillConfirm = requireToken(t, '--ds-color-fill-confirm');

  const btnHoverBg = mode === 'dark' ? surface3 : fillPaleHover;
  const accentSubtle = mode === 'dark' ? surface3 : fillPale;
  const attentionSubtle = mode === 'dark' ? surface3 : fillPale;
  const dangerSubtle = mode === 'dark' ? surface3 : surface2;
  const shadow = requireToken(t, '--ds-shadow-low');
  const loaderSuffix = mode === 'dark' ? '-dark' : '';
  const loadingGif = mode === 'dark' ? 'mona-loading-dark.gif' : 'mona-loading-default.gif';

  return `/*!
 * Blue Archive theme for giscus, generated from src/style/tokens.css (${mode})
 * Syntax highlight tokens adapted from @primer/primitives (MIT License)
 */
html,
body {
  background-color: transparent;
}

main {
  font-family: "PingFang SC", "Microsoft YaHei UI", "Noto Sans SC", system-ui, -apple-system, sans-serif;
  color: ${ink};
${syntaxBlock(mode)}
  --color-btn-text: ${ink};
  --color-btn-bg: ${surface2};
  --color-btn-border: ${lineStrong};
  --color-btn-shadow: ${shadow};
  --color-btn-inset-shadow: 0 0 transparent;
  --color-btn-hover-bg: ${btnHoverBg};
  --color-btn-hover-border: ${action};
  --color-btn-active-bg: ${surface3};
  --color-btn-active-border: ${actionHover};
  --color-btn-selected-bg: ${surface3};
  --color-btn-primary-text: ${onFill};
  --color-btn-primary-bg: ${action};
  --color-btn-primary-border: ${action};
  --color-btn-primary-shadow: ${shadow};
  --color-btn-primary-inset-shadow: 0 0 transparent;
  --color-btn-primary-hover-bg: ${actionHover};
  --color-btn-primary-hover-border: ${actionHover};
  --color-btn-primary-selected-bg: ${actionHover};
  --color-btn-primary-selected-shadow: 0 0 transparent;
  --color-btn-primary-disabled-text: ${disabledInk};
  --color-btn-primary-disabled-bg: ${disabledSurface};
  --color-btn-primary-disabled-border: ${line};
  --color-action-list-item-default-hover-bg: ${brandSoft};
  --color-segmented-control-bg: ${surface3};
  --color-segmented-control-button-bg: ${surface1};
  --color-segmented-control-button-selected-border: ${action};
  --color-fg-default: ${ink};
  --color-fg-muted: ${inkSecondary};
  --color-fg-subtle: ${inkMuted};
  --color-canvas-default: ${surface1};
  --color-canvas-overlay: ${surface1};
  --color-canvas-inset: ${surface2};
  --color-canvas-subtle: ${surface3};
  --color-border-default: ${line};
  --color-border-muted: ${line};
  --color-neutral-muted: ${brandSoft};
  --color-accent-fg: ${link};
  --color-accent-emphasis: ${action};
  --color-accent-muted: ${brandRing};
  --color-accent-subtle: ${accentSubtle};
  --color-success-fg: ${link};
  --color-attention-fg: ${structure};
  --color-attention-muted: ${fillConfirm};
  --color-attention-subtle: ${attentionSubtle};
  --color-danger-fg: ${danger};
  --color-danger-muted: ${danger};
  --color-danger-subtle: ${dangerSubtle};
  --color-primer-shadow-inset: inset 0 1px 0 ${line};
  --color-scale-gray-1: ${surface3};
  --color-scale-blue-1: ${accentSubtle};
  --color-social-reaction-bg-hover: ${surface3};
  --color-social-reaction-bg-reacted-hover: ${brandSoft};
}

main .gsc-comment-box,
main .gsc-timeline .gsc-comment > div {
  border-color: ${line};
  border-radius: 10px;
  background-color: ${surface1};
  box-shadow: ${shadow};
}

main .gsc-comment-box-tabs {
  background-color: ${surface2};
  border-bottom-color: ${line};
  border-top-left-radius: 10px;
  border-top-right-radius: 10px;
}

main .gsc-comment-box-tabs button[aria-selected="true"] {
  background-color: ${surface1};
  border-color: ${line};
  border-bottom-color: ${surface1};
  color: ${ink};
  font-weight: 700;
}

main .gsc-comment-box-textarea {
  background-color: ${surface2};
  border-color: ${line};
  border-radius: 6px;
  color: ${ink};
}

main .gsc-comment-box-textarea:focus {
  background-color: ${surface1};
  border-color: ${action};
  box-shadow: 0 0 0 3px ${brandRing};
}

main .btn,
main .btn-primary {
  border-radius: 6px;
  font-weight: 700;
}

main .gsc-direct-reaction-button,
main .gsc-social-reaction-summary-item {
  border-radius: 999px;
  border-color: ${line};
  background-color: ${surface2};
}

main .gsc-direct-reaction-button.has-reacted,
main .gsc-social-reaction-summary-item.has-reacted {
  border-color: ${action};
  background-color: ${brandSoft};
  color: ${link};
}

main .pagination-loader-container {
  background-image: url("https://github.com/images/modules/pulls/progressive-disclosure-line${loaderSuffix}.svg");
}

main .gsc-loading-image {
  background-image: url("https://github.githubassets.com/images/${loadingGif}");
}
`;
}
