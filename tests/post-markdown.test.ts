import { describe, expect, it } from 'vitest';
import type { CollectionEntry } from 'astro:content';
import { formatPostMarkdown } from '../src/lib/post-markdown';

function fakeEntry(data: Record<string, unknown>, body: string) {
  return { id: 'test-slug', data, body } as unknown as CollectionEntry<'posts'>;
}

describe('formatPostMarkdown', () => {
  it('输出形状为标题、描述、日期、正文', () => {
    const entry = fakeEntry(
      { title: '演示标题', description: '演示描述', date: '2026-01-02 03:04:05' },
      '# 演示标题\n\n正文第一段。',
    );
    const output = formatPostMarkdown(entry);
    const parts = output.split('\n\n');
    expect(parts[0]).toBe('# 演示标题');
    expect(parts[1]).toBe('> 演示描述');
    expect(parts[2]).toBe('Published: 2026-01-02 03:04:05');
    expect(output).toContain('正文第一段。');
  });

  it('缺失描述与日期时只输出标题与正文', () => {
    const entry = fakeEntry({ title: '只有标题' }, '正文内容。');
    const output = formatPostMarkdown(entry);
    expect(output).toBe('# 只有标题\n\n正文内容。');
  });

  it('含行首分隔线的正文不受损（含火焰图分析一节）', () => {
    const body = [
      '# 卡顿排查实录',
      '',
      '## 背景',
      '正文开始。',
      '',
      '---',
      '',
      '## 2. 火焰图分析',
      '从 flamegraph 看，问题不是单点慢。',
      '',
      '---',
      '',
      '## 3. 堆栈排查',
      '后续结论。',
    ].join('\n');
    const output = formatPostMarkdown(
      fakeEntry({ title: '卡顿排查实录' }, body),
    );
    expect(output).toContain('## 2. 火焰图分析');
    expect(output).toContain('从 flamegraph 看');
  });
});
