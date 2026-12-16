import { describe, expect, it } from 'vitest';
import { buildGiscusThemeCss, resolveSiteColorTokens } from '../src/lib/giscus-theme';
import { GET, getStaticPaths } from '../src/pages/giscus/[theme].css';

describe('giscus 自定义主题 CSS 生成', () => {
  it('从 tokens.css 解析浅色与暗色语义令牌且无 var(--ds-*) 残留', () => {
    const light = resolveSiteColorTokens('light');
    const dark = resolveSiteColorTokens('dark');

    expect(light['--ds-color-surface-1']).toBe('#ffffff');
    expect(light['--ds-color-ink']).toBe('#2d4664');
    expect(light['--ds-color-action']).toBe('#72daff');

    expect(dark['--ds-color-surface-1']).toBe('#10263f');
    expect(dark['--ds-color-ink']).toBe('#edf7ff');
    expect(dark['--ds-color-link']).toBe('#8fe4ff');

    for (const val of [...Object.values(light), ...Object.values(dark)]) {
      expect(val).not.toContain('var(--ds-');
    }
  });

  it('生成浅色与暗色 giscus CSS 映射，不含未解析站点变量', () => {
    const lightCss = buildGiscusThemeCss('light');
    const darkCss = buildGiscusThemeCss('dark');

    expect(lightCss).toContain('--color-canvas-default: #ffffff;');
    expect(lightCss).toContain('--color-fg-default: #2d4664;');
    expect(lightCss).toContain('--color-btn-primary-bg: #72daff;');
    expect(lightCss).not.toContain('var(--ds-');

    expect(darkCss).toContain('--color-canvas-default: #10263f;');
    expect(darkCss).toContain('--color-fg-default: #edf7ff;');
    expect(darkCss).toContain('--color-accent-fg: #8fe4ff;');
    expect(darkCss).not.toContain('var(--ds-');
  });

  it('静态端点导出 light/dark 路径并附带 CORS 与 CSS 响应头', async () => {
    const paths = getStaticPaths().map((p) => p.params.theme);
    expect(paths).toEqual(['light', 'dark']);

    const res = await GET({ params: { theme: 'dark' } } as Parameters<typeof GET>[0]);
    expect(res.status).toBe(200);
    expect(res.headers.get('Content-Type')).toBe('text/css; charset=utf-8');
    expect(res.headers.get('Access-Control-Allow-Origin')).toBe('*');
    const body = await res.text();
    expect(body).toContain('--color-canvas-default: #10263f;');

    const notFound = await GET({ params: { theme: 'invalid' } } as Parameters<typeof GET>[0]);
    expect(notFound.status).toBe(404);
  });
});
