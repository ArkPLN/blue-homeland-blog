import type { CollectionEntry } from 'astro:content';

type PostEntry = CollectionEntry<'posts'>;

/**
 * 站内文章默认链接：有合法 id 走短地址，无 id 回退 slug 地址。
 */
export function postUrl(post: { slug: string; id: string | number | null | undefined }): string {
  if (post.id !== null && post.id !== undefined) {
    return `/post/${post.id}`;
  }
  return `/posts/${encodeURIComponent(post.slug)}`;
}

/**
 * 按数字 id 字符串匹配查找文章。
 * 统一转字符串比较：数字 `1` 与字符串 `"1"` 等价，`"01"` 与 `"1"` 不等价；
 * 无 id 的文章永不命中。
 */
export function findPostById(
  entries: PostEntry[],
  id: string | number,
): PostEntry | undefined {
  const wanted = String(id);
  return entries.find(
    (entry) => entry.data.id !== undefined && String(entry.data.id) === wanted,
  );
}
