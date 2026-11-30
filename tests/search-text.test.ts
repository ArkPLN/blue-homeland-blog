import { describe, expect, it } from 'vitest';
import { sanitizeMarkdownForSearch } from '../src/lib/search-text';

describe('sanitizeMarkdownForSearch', () => {
  it('剥离代码围栏与行内代码', () => {
    const output = sanitizeMarkdownForSearch(
      ['正文开始', '', '```js', 'const a = 1;', '```', '', '行内 `code` 结束'].join('\n'),
    );
    expect(output).not.toContain('const a = 1');
    expect(output).not.toContain('```');
    expect(output).not.toContain('`code`');
    expect(output).toContain('正文开始');
  });

  it('剥离图片语法与链接语法，保留链接文本', () => {
    const output = sanitizeMarkdownForSearch(
      '看图 ![说明](a.png) 与[文字](https://example.com/page) 结尾',
    );
    expect(output).not.toContain('![');
    expect(output).not.toContain('https://example.com/page');
    expect(output).toContain('文字');
    expect(output).not.toContain('说明');
  });

  it('剥离 HTML 标签，中文正文保留', () => {
    const output = sanitizeMarkdownForSearch('中文正文 <div class="x">块</div> 尾');
    expect(output).not.toContain('<div');
    expect(output).toContain('中文正文');
  });

  it('mermaid 代码块不入索引', () => {
    const output = sanitizeMarkdownForSearch('前言\n\n```mermaid\ngraph TD\n```\n\n后记');
    expect(output).not.toContain('graph TD');
    expect(output).toContain('前言');
    expect(output).toContain('后记');
  });

  it('标题与引用标记剥离、文本保留', () => {
    const output = sanitizeMarkdownForSearch('# 标题\n\n> 引用\n\n- 列表项');
    expect(output).toContain('标题');
    expect(output).toContain('引用');
    expect(output).toContain('列表项');
    expect(output).not.toContain('#');
  });
});
