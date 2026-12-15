import { describe, expect, it } from 'vitest';
import { unified } from 'unified';
import remarkParse from 'remark-parse';
import { remarkImageCdn } from '../src/lib/remark-image-cdn.mjs';
import { remarkKeepImageAsHtml } from '../src/lib/remark-keep-html.mjs';
import { remarkMermaidToHtml } from '../src/lib/remark-mermaid.mjs';
import { remarkReadingTime } from '../src/lib/remark-reading-time.mjs';
import { readLocalImageDimensions, resolvePublicImagePath } from '../src/lib/local-image-dimensions.mjs';

function parse(md: string) {
  return unified().use(remarkParse).parse(md) as unknown as {
    children: Array<Record<string, unknown>>;
  };
}

describe('remarkImageCdn', () => {
  it('相对路径恒加 /cdn-img 前缀', () => {
    const tree = parse('![说明](./topic/01.webp)');
    remarkImageCdn()(tree, { history: ['x.md'] });
    expect((tree.children[0] as { children: Array<{ url: string }> }).children[0].url).toBe(
      '/cdn-img/topic/01.webp',
    );
  });

  it('远程/data/绝对路径原样保留', () => {
    const tree = parse('![a](https://x.com/a.png)\n\n![b](data:image/png;base64,xx)\n\n![c](/abs.png)');
    remarkImageCdn()(tree, { history: ['x.md'] });
    type AnyNode = { url?: string; children?: AnyNode[] };
    const urls: string[] = [];
    const collect = (node: AnyNode) => {
      for (const child of node.children ?? []) {
        if (child.url) urls.push(child.url);
        collect(child);
      }
    };
    collect(tree as unknown as AnyNode);
    expect(urls).toEqual(['https://x.com/a.png', 'data:image/png;base64,xx', '/abs.png']);
  });

  it('缺失源图只警告不断构建', () => {
    const tree = parse('![例题](bench.webp)');
    expect(() => remarkImageCdn()(tree, { history: ['x.md'] })).not.toThrow();
  });

  it('百分号编码路径先解码再输出', () => {
    const tree = parse('![说明](./posts/%E4%B8%AD%E6%96%87/01.webp)');
    remarkImageCdn()(tree, { history: ['x.md'] });
    expect((tree.children[0] as { children: Array<{ url: string }> }).children[0].url).toBe(
      '/cdn-img/posts/中文/01.webp',
    );
  });

  it('存在的本地源图会传递宽高给 remarkKeepImageAsHtml', () => {
    const tree = parse('![头像](./about/avatar.webp)') as unknown as {
      children: Array<{ children: Array<Record<string, unknown>> }>;
    };
    remarkImageCdn()(tree, { history: ['x.md'] });
    remarkKeepImageAsHtml()(tree, { history: ['x.md'] });
    const html = tree.children[0].children[0].value as string;
    expect(html).toContain('src="/cdn-img/about/avatar.webp"');
    expect(html).toContain('width="192"');
    expect(html).toContain('height="192"');
    expect(html).toContain('loading="lazy"');
    expect(html).toContain('decoding="async"');
  });

  it('local-image-dimensions 处理非法路径与缺失文件返回 null', () => {
    expect(resolvePublicImagePath('../secret.png')).toBeNull();
    expect(resolvePublicImagePath('')).toBeNull();
    expect(readLocalImageDimensions('not-exist-xyz.webp')).toBeNull();
    expect(readLocalImageDimensions('about/avatar.webp')).toEqual({ width: 192, height: 192 });
  });
});

describe('remarkKeepImageAsHtml', () => {
  it('输出含 loading 与 decoding', () => {
    const tree = parse('![说明](./a.webp)') as unknown as {
      children: Array<{ children: Array<Record<string, unknown>> }>;
    };
    remarkKeepImageAsHtml()(tree, { history: ['x.md'] });
    const html = tree.children[0].children[0].value as string;
    expect(html).toContain('loading="lazy"');
    expect(html).toContain('decoding="async"');
    expect(html).toContain('alt="说明"');
  });

  it('引号转义', () => {
    const tree = parse('![a"b](./a.webp "t\\"t")') as never;
    remarkKeepImageAsHtml()(tree, { history: ['x.md'] });
    const paragraph = (tree as { children: Array<{ children: Array<{ value: string }> }> })
      .children[0].children[0].value;
    expect(paragraph).not.toContain('"a"b"');
  });
});

describe('remarkMermaidToHtml', () => {
  it('仅 mermaid 围栏转占位', () => {
    const tree = parse('```mermaid\ngraph TD\n```\n\n```js\nconst a = 1;\n```') as unknown as {
      children: Array<{ type: string; value?: string }>;
    };
    remarkMermaidToHtml()(tree);
    expect(tree.children[0].type).toBe('html');
    expect(tree.children[0].value).toContain('class="mermaid"');
    expect(tree.children[1].type).toBe('code');
  });
});

describe('remarkReadingTime', () => {
  it('注入字数与阅读分钟数', () => {
    const tree = parse('中文内容测试');
    const file = { data: { astro: { frontmatter: {} as Record<string, unknown> } } };
    remarkReadingTime()(tree, file);
    const frontmatter = file.data.astro.frontmatter;
    expect(frontmatter.totalWords).toBeGreaterThan(0);
    expect(frontmatter.minutesRead).toBeGreaterThanOrEqual(1);
  });
});
