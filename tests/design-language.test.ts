import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

const ROOT = fileURLToPath(new URL('..', import.meta.url));

function walkFiles(dir: string, exts: string[]): string[] {
  if (!fs.existsSync(dir)) return [];
  const entries = fs.readdirSync(dir, { withFileTypes: true });
  const files: string[] = [];
  for (const entry of entries) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      files.push(...walkFiles(full, exts));
    } else if (exts.some((ext) => entry.name.endsWith(ext))) {
      files.push(full);
    }
  }
  return files;
}

function stripCssComments(css: string): string {
  return css.replace(/\/\*[\s\S]*?\*\//g, '');
}

function stripAstroScriptsAndComments(source: string): string {
  return source
    .replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, '')
    .replace(/<!--[\s\S]*?-->/g, '');
}

function extractSonnetSelectors(css: string): string[] {
  const clean = stripCssComments(css);
  const selectors: string[] = [];
  let i = 0;
  const len = clean.length;

  function skipBlock() {
    let depth = 1;
    while (i < len && depth > 0) {
      if (clean[i] === '{') depth++;
      else if (clean[i] === '}') depth--;
      i++;
    }
  }

  function parseAtRule() {
    let header = '';
    while (i < len && clean[i] !== '{' && clean[i] !== ';') {
      header += clean[i++];
    }
    if (clean[i] === ';') {
      i++;
      return;
    }
    if (clean[i] === '{') {
      i++;
      const trimmed = header.trim();
      if (/^@(media|supports|layer|container)\b/i.test(trimmed)) {
        parseRulesUntilClose();
      } else {
        skipBlock();
      }
    }
  }

  function parseRulesUntilClose() {
    while (i < len) {
      while (i < len && /\s/.test(clean[i])) i++;
      if (i >= len) break;
      if (clean[i] === '}') {
        i++;
        return;
      }
      if (clean[i] === '@') {
        parseAtRule();
        continue;
      }
      let selectorText = '';
      while (i < len && clean[i] !== '{' && clean[i] !== '}') {
        selectorText += clean[i++];
      }
      if (clean[i] === '{') {
        i++;
        for (const part of selectorText.split(',')) {
          const s = part.trim();
          if (s) selectors.push(s);
        }
        skipBlock();
      }
    }
  }

  parseRulesUntilClose();
  return selectors;
}

describe('设计语言静态检查', () => {
  it('项目根目录无 tailwind.config.* 且样式层无 @config', () => {
    for (const ext of ['js', 'mjs', 'cjs', 'ts']) {
      expect(fs.existsSync(path.join(ROOT, `tailwind.config.${ext}`))).toBe(false);
    }

    const cssFiles = walkFiles(path.join(ROOT, 'src', 'style'), ['.css']);
    expect(cssFiles.length).toBeGreaterThan(0);
    for (const file of cssFiles) {
      const content = stripCssComments(fs.readFileSync(file, 'utf8'));
      expect(content, `${path.relative(ROOT, file)} 不得包含 @config`).not.toMatch(/@config\b/);
    }
  });

  it('theme.css 锁定 Tailwind v4 重置、@custom-variant、语义边界与 5 个 @utility', () => {
    const themeCss = stripCssComments(
      fs.readFileSync(path.join(ROOT, 'src', 'style', 'theme.css'), 'utf8'),
    );

    expect(themeCss).toMatch(/@custom-variant\s+dark\b/);
    expect(themeCss).toMatch(/@theme\s+inline\b/);

    const resets = [
      '--color-*: initial',
      '--font-*: initial',
      '--text-*: initial',
      '--font-weight-*: initial',
      '--tracking-*: initial',
      '--leading-*: initial',
      '--breakpoint-*: initial',
      '--container-*: initial',
      '--radius-*: initial',
      '--shadow-*: initial',
      '--inset-shadow-*: initial',
      '--drop-shadow-*: initial',
      '--text-shadow-*: initial',
      '--blur-*: initial',
      '--ease-*: initial',
      '--animate-*: initial',
      '--aspect-*: initial',
      '--perspective-*: initial',
    ];
    for (const reset of resets) {
      expect(themeCss, `缺少重置 ${reset}`).toContain(reset);
    }

    for (const bp of ['sm', 'md', 'lg', 'xl']) {
      expect(themeCss).toMatch(new RegExp(`--breakpoint-${bp}:`));
    }
    expect(themeCss).not.toMatch(/--breakpoint-2xl:/);

    for (const container of ['main', 'music', 'toc', 'dialog-sm', 'dialog-lg']) {
      expect(themeCss).toMatch(new RegExp(`--container-${container}:`));
    }

    for (const radius of ['control', 'card', 'dialog', 'pill']) {
      expect(themeCss).toMatch(new RegExp(`--radius-${radius}:`));
    }

    for (const keyframe of ['ds-backdrop-breathe', 'ds-popup-enter', 'ds-spin']) {
      expect(themeCss).toMatch(new RegExp(`@keyframes\\s+${keyframe}\\b`));
    }

    for (const utility of [
      'focus-ring',
      'focus-ring-compact',
      'pt-header-safe',
      'scroll-mt-anchor',
      'pb-nav-safe',
    ]) {
      expect(themeCss).toMatch(new RegExp(`@utility\\s+${utility}\\b`));
    }
  });

  it('src/style CSS（除 tokens.css 与 sonnet.css）不含裸色值、transition-all 与 --ds-ref-*', () => {
    const cssFiles = walkFiles(path.join(ROOT, 'src', 'style'), ['.css']);
    const rawColorRegex = /(#[0-9a-fA-F]{3,8}\b|\b(?:rgb|rgba|hsl|hsla|oklch)\s*\()/i;
    const rawCssFiles = cssFiles.filter((file) => {
      const base = path.basename(file);
      return base !== 'tokens.css' && base !== 'sonnet.css';
    });

    for (const file of rawCssFiles) {
      const rel = path.relative(ROOT, file);
      const clean = stripCssComments(fs.readFileSync(file, 'utf8')).replace(
        /@import\s+['"]@fontsource\/[^'"]+['"]\s*;/g,
        '',
      );
      expect(clean, `${rel} 不得包含裸色值`).not.toMatch(rawColorRegex);
      expect(clean, `${rel} 不得包含 transition: all`).not.toMatch(/transition\s*:\s*all\b/i);
      expect(clean, `${rel} 不得包含 transition-all`).not.toMatch(/\btransition-all\b/);

      if (path.basename(file) !== 'theme.css') {
        expect(clean, `${rel} 不得直接引用 --ds-ref-*`).not.toContain('--ds-ref-');
      }
    }
  });

  it('sonnet.css 豁免裸色检查但所有选择器必须以 .sonnet-root 开头', () => {
    const sonnetCss = fs.readFileSync(path.join(ROOT, 'src', 'style', 'sonnet.css'), 'utf8');
    const selectors = extractSonnetSelectors(sonnetCss);
    expect(selectors.length).toBeGreaterThan(0);
    for (const selector of selectors) {
      expect(
        selector.startsWith('.sonnet-root'),
        `sonnet.css 选择器未以 .sonnet-root 开头: ${selector}`,
      ).toBe(true);
    }
  });

  it('Astro 模板不含内联 <style>、任意值、旧默认类、transition-all、非变量 inline style 与禁用残留', () => {
    const dirs = ['components', 'pages', 'layouts'].map((d) => path.join(ROOT, 'src', d));
    const astroFiles = dirs.flatMap((dir) => walkFiles(dir, ['.astro']));
    expect(astroFiles.length).toBeGreaterThan(0);

    const paletteNames =
      'slate|gray|zinc|neutral|stone|red|orange|amber|yellow|lime|green|emerald|teal|cyan|sky|blue|indigo|violet|purple|fuchsia|pink|rose';
    const defaultPaletteRe = new RegExp(
      `(?:^|[\\s"'\\\`:])(?:bg|text|border|ring|from|to|via|divide|placeholder|decoration|accent|caret|fill|stroke)-(?:${paletteNames})-(?:\\d{2,3})(?=$|[\\s"'\\\`},])`,
    );
    const defaultScaleRe =
      /(?:^|[\s"'`:])(?:text-(?:xs|sm|base|lg|xl|2xl|3xl|4xl)(?=$|[\s"'`},])|rounded-(?:sm|md|lg|xl|2xl|3xl|full)(?=$|[\s"'`},])|font-semibold(?=$|[\s"'`},])|max-w-6xl(?=$|[\s"'`},])|2xl:)/;
    const arbitraryClassRe =
      /(?:^|[\s"'`:])(?:bg|text|border|ring|w|min-w|max-w|h|min-h|max-h|p|px|py|pt|pb|pl|pr|m|mx|my|mt|mb|ml|mr|gap|top|bottom|left|right|inset|rounded|shadow|tracking|leading|z)-\[[^\]]+\]/;

    for (const file of astroFiles) {
      const rel = path.relative(ROOT, file);
      const raw = fs.readFileSync(file, 'utf8');
      const markup = stripAstroScriptsAndComments(raw);

      expect(markup, `${rel} 不得包含 <style>`).not.toMatch(/<style\b/i);
      expect(raw, `${rel} 不得引用 global-search.js`).not.toContain('global-search.js');
      expect(markup, `${rel} 不得包含 transition-all`).not.toMatch(/\btransition-all\b/);
      expect(raw, `${rel} 不得使用 .is-active`).not.toMatch(/\bis-active\b/);
      expect(markup, `${rel} 不得包含默认调色盘类`).not.toMatch(defaultPaletteRe);
      expect(markup, `${rel} 不得包含旧默认尺寸/圆角/字重/容器类`).not.toMatch(defaultScaleRe);
      expect(markup, `${rel} 不得包含 Tailwind 任意值 [...]`).not.toMatch(arbitraryClassRe);

      // 检查静态/动态 class 属性拼接
      expect(markup, `${rel} 不得使用 + 拼接 class 字符串`).not.toMatch(/\bclass=\{[^}]*\+[^}]*\}/);
      expect(markup, `${rel} 不得使用模板字符串拼接 class`).not.toMatch(/\bclass=\{`[^}]*\$\{[^}]*\}`\}/);

      // inline style 仅允许设置 CSS 自定义属性 (--*)
      for (const match of markup.matchAll(/\bstyle=(?:"([^"]*)"|'([^']*)')/g)) {
        const styleVal = (match[1] ?? match[2] ?? '').trim();
        if (!styleVal) continue;
        const decls = styleVal
          .split(';')
          .map((d) => d.trim())
          .filter(Boolean);
        for (const decl of decls) {
          expect(decl, `${rel} inline style 仅允许 CSS 变量: ${decl}`).toMatch(/^--[a-z0-9-]+\s*:/i);
        }
      }
    }

    const tsUiFiles = ['features', 'scripts'].flatMap((d) => walkFiles(path.join(ROOT, 'src', d), ['.ts']));
    for (const file of tsUiFiles) {
      const rel = path.relative(ROOT, file);
      const raw = fs.readFileSync(file, 'utf8');
      expect(raw, `${rel} 不得使用 .is-active`).not.toMatch(/\bis-active\b/);
      expect(raw, `${rel} 不得包含 transition-all`).not.toMatch(/\btransition-all\b/);
      expect(raw, `${rel} 不得包含默认调色盘类`).not.toMatch(defaultPaletteRe);
      expect(raw, `${rel} 不得包含旧默认尺寸/圆角/字重/容器类`).not.toMatch(defaultScaleRe);
      expect(raw, `${rel} 不得包含 Tailwind 任意值 [...]`).not.toMatch(arbitraryClassRe);
    }
  });
});
