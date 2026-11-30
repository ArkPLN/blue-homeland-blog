import { defineCollection } from 'astro:content';
import { z } from 'astro/zod';
import { glob } from 'astro/loaders';

/**
 * 空值归一：null → undefined（description/cover 存在空值写法）。
 */
function optionalString() {
  return z.preprocess((v) => v ?? undefined, z.string().optional());
}

/**
 * 数组归一：缺失 → []；数组 → 去空白去空；字符串 → 逗号切分。
 */
function stringArray() {
  return z.preprocess((v) => {
    if (v === undefined) return [];
    if (Array.isArray(v)) return v.map((x) => String(x).trim()).filter(Boolean);
    return String(v)
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
  }, z.array(z.string()));
}

/**
 * 复刻原 extractSlug 逻辑：取文件名 → 去 .md → decodeURIComponent → % 替换为 -
 * 保持迁移前后文章 URL 逐字一致（含中文文件名与含 % 的边界文章）。
 */
function generateId({ entry }: { entry: string }): string {
  let name = entry.split('/').pop() ?? entry.split('\\').pop() ?? entry;
  name = name.replace(/\.md$/i, '');
  try {
    name = decodeURIComponent(name);
  } catch {
    // 已是解码形式，保持原样
  }
  return name.replace(/%/g, '-');
}

const postsCollection = defineCollection({
  loader: glob({ pattern: '**/*.md', base: './posts', generateId }),
  // L1 归一：类型校验 + 逗号字符串归一 + 单数别名删除（非 strict 起步，2.5 再收紧）
  schema: z.object({
    title: z.string().min(1),
    date: z.coerce.date(),
    updated: z.coerce.date().optional(),
    description: optionalString(),
    cover: optionalString(),
    banner_img: optionalString(),
    keywords: stringArray(),
    categories: stringArray(),
    tags: stringArray(),
    id: z.number().int().positive().optional(),
  }).strict(),
});

export const collections = { posts: postsCollection };