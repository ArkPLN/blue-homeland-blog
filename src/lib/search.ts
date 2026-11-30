import { getCollection } from 'astro:content';
import { sanitizeMarkdownForSearch } from './search-text';
import type { PostSummary } from './posts';

export type SearchDocument = {
  id: string;
  slug: string;
  title: string;
  description: string | null;
  date: string | null;
  content: string;
  url: string;
};

export type SearchIndexPayload = {
  generatedAt: string;
  total: number;
  items: SearchDocument[];
};

// 文本清洗实现位于 ./search-text（无框架依赖，可被 vitest 直接导入测试）
export { sanitizeMarkdownForSearch } from './search-text';

// 供 PostSummary 来源类型复用（避免循环依赖，类型引用）
export type { PostSummary };

/**
 * 基于 Content Collections，从 entry.body 取原始 markdown 正文构建搜索文档。
 * glob loader 默认保留 body，无需再 import.meta.glob('?raw')。
 */
export async function getSearchDocuments(): Promise<SearchDocument[]> {
  const entries = await getCollection('posts');
  return entries.map((entry) => {
    const data = entry.data;
    const slug = entry.id;
    const title = String(data.title ?? slug);
    const description = data.description ? String(data.description) : null;
    const date = data.date ? data.date.toISOString() : null;
    const body = entry.body ?? '';

    return {
      id: slug,
      slug,
      title,
      description,
      date,
      content: sanitizeMarkdownForSearch(body),
      url: data.id ? `/post/${data.id}` : `/posts/${encodeURIComponent(slug)}`,
    };
  });
}

export async function getSearchIndexPayload(): Promise<SearchIndexPayload> {
  const items = await getSearchDocuments();
  return {
    generatedAt: new Date().toISOString(),
    total: items.length,
    items,
  };
}