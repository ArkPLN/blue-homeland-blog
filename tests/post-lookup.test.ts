import { describe, expect, it } from 'vitest';
import type { CollectionEntry } from 'astro:content';
import { findPostById } from '../src/lib/post-lookup';

function fakeEntry(id: unknown, slug: string) {
  return { id: slug, data: { id } } as unknown as CollectionEntry<'posts'>;
}

const entries = [
  fakeEntry(3712793328, 'post-a'),
  fakeEntry('1331204612', 'post-b'),
  fakeEntry(undefined, 'post-no-id'),
];

describe('findPostById', () => {
  it('数字 id 可查到', () => {
    expect(findPostById(entries, 3712793328)?.id).toBe('post-a');
  });

  it('数字与字符串等价', () => {
    expect(findPostById(entries, '3712793328')?.id).toBe('post-a');
    expect(findPostById(entries, 1331204612)?.id).toBe('post-b');
  });

  it('`01` 与 `1` 不等价', () => {
    const single = [fakeEntry(1, 'post-one')];
    expect(findPostById(single, '01')).toBeUndefined();
    expect(findPostById(single, 1)?.id).toBe('post-one');
  });

  it('不存在的 id 返回空', () => {
    expect(findPostById(entries, 99999999)).toBeUndefined();
  });

  it('无 id 的文章永不命中', () => {
    expect(findPostById(entries, 'post-no-id')).toBeUndefined();
  });
});
