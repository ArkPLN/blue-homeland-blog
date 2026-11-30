import { describe, expect, it } from 'vitest';
import { postUrl } from '../src/lib/post-lookup';

describe('postUrl', () => {
  it('有 id 走短地址', () => {
    expect(postUrl({ slug: 'a-b', id: 3712793328 })).toBe('/post/3712793328');
  });

  it('无 id 回退 slug 地址并编码', () => {
    expect(postUrl({ slug: '中文标题', id: null })).toBe('/posts/%E4%B8%AD%E6%96%87%E6%A0%87%E9%A2%98');
  });

  it('undefined id 同样回退', () => {
    expect(postUrl({ slug: 'a-b', id: undefined as unknown as null })).toBe('/posts/a-b');
  });
});
