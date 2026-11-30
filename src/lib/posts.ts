import { getCollection, type CollectionEntry } from 'astro:content';

export type PostSummary = {
  slug: string;
  id: number | null;
  title: string;
  date: Date;
  description: string | null;
  categories: string[];
  tags: string[];
};

type PostEntry = CollectionEntry<'posts'>;

function toTimestamp(dateValue: Date | null): number {
  if (!dateValue) return 0;
  return dateValue.getTime();
}

/**
 * 返回全部文章摘要，按日期降序。
 * 基于 Content Collections getCollection，类型安全的 frontmatter。
 */
export async function getAllPosts(): Promise<PostSummary[]> {
  const entries = await getCollection('posts');
  return entries
    .map((entry) => {
      const data = entry.data;

      return {
        slug: entry.id,
        id: data.id ?? null,
        title: data.title,
        date: data.date,
        description: data.description ?? null,
        categories: data.categories,
        tags: data.tags,
      };
    })
    .sort((a, b) => toTimestamp(b.date) - toTimestamp(a.date));
}

export function groupPostsByCategory(posts: PostSummary[]): Map<string, PostSummary[]> {
  const grouped = new Map<string, PostSummary[]>();

  for (const post of posts) {
    for (const category of post.categories) {
      const current = grouped.get(category) ?? [];
      current.push(post);
      grouped.set(category, current);
    }
  }

  return new Map([...grouped.entries()].sort(([a], [b]) => a.localeCompare(b)));
}

export function groupPostsByTag(posts: PostSummary[]): Map<string, PostSummary[]> {
  const grouped = new Map<string, PostSummary[]>();

  for (const post of posts) {
    for (const tag of post.tags) {
      const current = grouped.get(tag) ?? [];
      current.push(post);
      grouped.set(tag, current);
    }
  }

  return new Map([...grouped.entries()].sort(([a], [b]) => a.localeCompare(b)));
}

export async function getPostCount(): Promise<number> {
  const entries = await getCollection('posts');
  return entries.length;
}