import { describe, expect, it } from 'vitest';
import { buildPostIndexLines, injectPostIndex } from '../src/integrations/llms-post-index';

describe('injectPostIndex', () => {
  it('含 Posts 块时替换该块', () => {
    const content = '# 站点\n\n## Posts\n\n- 旧索引\n\n## Notes\n\n备注\n';
    const updated = injectPostIndex(content, '- [新](https://example.com/a.md): 摘要');
    expect(updated).toContain('## Posts\n\n- [新](https://example.com/a.md): 摘要');
    expect(updated).not.toContain('旧索引');
    expect(updated).toContain('## Notes');
  });

  it('无 Posts 但有 Notes 时插入到 Notes 之前', () => {
    const content = '# 站点\n\n## Notes\n\n备注\n';
    const updated = injectPostIndex(content, '- [新](https://example.com/a.md): 摘要');
    expect(updated.indexOf('## Posts')).toBeLessThan(updated.indexOf('## Notes'));
  });

  it('两者皆无时追加到末尾', () => {
    const content = '# 站点\n';
    const updated = injectPostIndex(content, '- [新](https://example.com/a.md): 摘要');
    expect(updated.endsWith('## Posts\n\n- [新](https://example.com/a.md): 摘要')).toBe(true);
  });
});

describe('buildPostIndexLines', () => {
  it('无描述时回退为 HTML 地址', () => {
    const lines = buildPostIndexLines(
      [{ slug: 'a-b', title: '标题', description: null, date: null }],
      'https://example.com',
    );
    expect(lines).toBe('- [标题](https://example.com/posts/a-b.md): HTML: https://example.com/posts/a-b/');
  });

  it('slug 含中文时做编码', () => {
    const lines = buildPostIndexLines(
      [{ slug: '中文标题', title: '中文标题', description: '摘要', date: null }],
      'https://example.com',
    );
    expect(lines).toContain('/posts/%E4%B8%AD%E6%96%87%E6%A0%87%E9%A2%98.md');
  });
});
