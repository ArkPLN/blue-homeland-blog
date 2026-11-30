import type { AstroIntegration } from 'astro';
import { readdir, readFile, stat } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import matter from 'gray-matter';

const CHECKED_KEYS = ['cover', 'banner_img'] as const;

/**
 * 构建期校验图片引用存在性（warn-only，不断构建）：
 * 1. frontmatter 图片（cover/banner_img）逐文件扫描；
 * 2. dist HTML 中 `/cdn-img/...` 图片回查 `public/images` 源图
 *    （remark 插件的同类校验受内容缓存影响，仅变更文件会触发，
 *    此处全量扫描保证每次构建结论完整）。
 */
export function imageReferenceCheck(): AstroIntegration {
  return {
    name: 'image-reference-check',
    hooks: {
      'astro:build:done': async ({ dir }) => {
        const frontmatterMissing = await checkFrontmatter();
        const distMissing = await checkDist(dir);
        for (const line of [...frontmatterMissing, ...distMissing]) {
          console.warn(line);
        }
      },
    },
  };
}

async function checkFrontmatter(): Promise<string[]> {
  const warnings: string[] = [];
  const dir = path.resolve('posts');
  const files = (await readdir(dir)).filter((f) => f.toLowerCase().endsWith('.md')).sort();
  for (const file of files) {
    const raw = await readFile(path.join(dir, file), 'utf8');
    const { data } = matter(raw);
    for (const key of CHECKED_KEYS) {
      const value = data[key];
      if (typeof value !== 'string' || !value) continue;
      if (!value.startsWith('/images/')) continue;
      const rel = value.slice('/images/'.length);
      if (!rel) continue;
      try {
        await stat(path.resolve('public/images', rel));
      } catch {
        warnings.push(`[image-reference-check] 缺失 frontmatter 图片: ${file} 字段 ${key} → ${value}`);
      }
    }
  }
  return warnings;
}

async function checkDist(dir: URL): Promise<string[]> {
  const warnings: string[] = [];
  const distRoot = fileURLToPath(dir);
  const htmlFiles = await collectHtml(distRoot);
  for (const htmlFile of htmlFiles) {
    const html = await readFile(htmlFile, 'utf8');
    const seen = new Set<string>();
    for (const match of html.matchAll(/<img[^>]+src="([^"]+)"/g)) {
      const src = match[1];
      if (seen.has(src)) continue;
      seen.add(src);
      const page = path.relative(distRoot, htmlFile);
      if (src.startsWith('/cdn-img/')) {
        const rel = decodeURIComponent(src.slice('/cdn-img/'.length));
        try {
          await stat(path.resolve('public/images', rel));
        } catch {
          warnings.push(`[image-reference-check] 缺失正文图片源图: ${page} 引用 ${src}`);
        }
      } else if (
        !src.startsWith('/') &&
        !src.startsWith('data:') &&
        !/^https?:\/\//.test(src)
      ) {
        warnings.push(`[image-reference-check] 相对路径图片（输出后无法解析）: ${page} 引用 ${src}`);
      }
    }
  }
  return warnings.sort();
}

async function collectHtml(root: string): Promise<string[]> {
  const out: string[] = [];
  for (const entry of await readdir(root, { withFileTypes: true })) {
    const full = path.join(root, entry.name);
    if (entry.isDirectory()) {
      out.push(...(await collectHtml(full)));
    } else if (entry.name.endsWith('.html')) {
      out.push(full);
    }
  }
  return out;
}
