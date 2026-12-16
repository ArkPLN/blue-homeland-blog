import { describe, expect, it } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import matter from 'gray-matter';
import type { CollectionEntry } from 'astro:content';
import { formatPostMarkdown } from '../../src/lib/post-markdown';
import { sanitizeMarkdownForSearch } from '../../src/lib/search-text';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const FIXTURES = path.join(ROOT, 'tests', 'fixtures');
const DIST = path.join(ROOT, 'dist');
const POST_FILES = fs.readdirSync(path.join(ROOT, 'posts')).filter((f) => f.endsWith('.md'));

// schema 本体（zod + .strict()）由 `pnpm build` 保证：非法键直接构建失败（见 2.5）。
// 此处回归数据侧：全量历史文件满足收敛后契约。

function loadFixture(name: string) {
  const raw = fs.readFileSync(path.join(FIXTURES, name), 'utf8');
  return matter(raw);
}

function fakeEntry(data: Record<string, unknown>, body: string) {
  return { id: 'fixture', data, body } as unknown as CollectionEntry<'posts'>;
}

describe('fixture 全链路', () => {
  it('分隔线文章正文完整（含火焰图一节）', () => {
    const parsed = loadFixture('separators.md');
    const output = formatPostMarkdown(fakeEntry(parsed.data, parsed.content));
    expect(output).toContain('## 2. 火焰图分析');
    expect(output).toContain('## 3. 堆栈排查');
  });

  it('多媒体清洗无围栏/图片/链接/HTML', () => {
    const parsed = loadFixture('media.md');
    const content = sanitizeMarkdownForSearch(parsed.content);
    expect(content).not.toContain('```');
    expect(content).not.toContain('![');
    expect(content).not.toContain('https://');
    expect(content).not.toContain('<div');
    expect(content).not.toContain('graph TD');
    expect(content).toContain('正文结尾');
  });

  it('普通文章形状为标题/描述/日期/正文', () => {
    const parsed = loadFixture('normal.md');
    const output = formatPostMarkdown(fakeEntry(parsed.data, parsed.content));
    const parts = output.split('\n\n');
    expect(parts[0]).toBe('# 集成夹具：普通文章');
    expect(parts[1]).toBe('> 普通夹具描述');
    expect(parts[2]).toMatch(/^Published: /);
  });
});

describe('历史文件收敛', () => {
  const BANNED = ['tgs', 'dat', 'index_img', 'abbrlink', 'category', 'tag'];

  it('全部文章均有合法 id 且全量唯一', () => {
    const files = POST_FILES;
    expect(files.length).toBeGreaterThan(0);
    const ids = new Set<number>();
    for (const file of files) {
      const { data } = matter(fs.readFileSync(path.join(ROOT, 'posts', file), 'utf8'));
      expect(typeof data.id).toBe('number');
      expect(data.id).toBeGreaterThan(0);
      ids.add(data.id as number);
    }
    expect(ids.size).toBe(files.length);
  });

  it('无拼写错误与废弃键', () => {
    const files = fs.readdirSync(path.join(ROOT, 'posts')).filter((f) => f.endsWith('.md'));
    for (const file of files) {
      const { data } = matter(fs.readFileSync(path.join(ROOT, 'posts', file), 'utf8'));
      for (const key of BANNED) {
        expect(data, `${file} 不应含 ${key}`).not.toHaveProperty(key);
      }
      expect(typeof data.title).toBe('string');
      expect(String(data.title)).not.toHaveLength(0);
    }
  });
});

describe('dist 门（需先 pnpm build）', () => {
  it('search-index.json 形状与短链口径', () => {
    const payload = JSON.parse(fs.readFileSync(path.join(DIST, 'search-index.json'), 'utf8')) as {
      total: number;
      items: Array<{ slug: string; url: string; content: string }>;
    };
    expect(payload.total).toBe(POST_FILES.length);
    for (const item of payload.items) {
      expect(item.url.startsWith('/post/')).toBe(true);
      expect(item.content).not.toContain('```');
      expect(item.content).not.toContain('![');
    }
  });

  it('卡顿篇 .md 含火焰图一节', () => {
    const md = fs.readFileSync(
      path.join(DIST, 'posts', '卡顿减少50-：公司内部前端项目的一次性能排查实录.md'),
      'utf8',
    );
    expect(md).toContain('## 2. 火焰图分析');
  });

  it('llms.txt Posts 块行数与文章数一致', () => {
    const lines = fs.readFileSync(path.join(DIST, 'llms.txt'), 'utf8').split('\n');
    const start = lines.findIndex((l) => l === '## Posts');
    const end = lines.findIndex((l, i) => i > start && /^## /.test(l));
    expect(lines.slice(start, end).filter((l) => l.startsWith('- [')).length).toBe(POST_FILES.length);
  });

  it('sitemap 无短地址、slug 齐全', () => {
    const index = fs.readFileSync(path.join(DIST, 'sitemap-index.xml'), 'utf8');
    const smFile = [...index.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1].split('/').pop());
    let postHits = 0;
    let slugHits = 0;
    for (const file of smFile) {
      const content = fs.readFileSync(path.join(DIST, file as string), 'utf8');
      postHits += (content.match(/\/post\//g) || []).length;
      slugHits += (content.match(/\/posts\//g) || []).length;
    }
    expect(postHits).toBe(0);
    expect(slugHits).toBe(POST_FILES.length);
  });

  it('文章 img 含 loading、decoding 与本地源图宽高属性', () => {
    const targets = [
      path.join(DIST, 'posts', 'Nextjs学习笔记', 'index.html'),
      path.join(DIST, 'posts', 'TRAE Work干点活：搭建自己的自动化报销填写工作流', 'index.html'),
    ];
    for (const file of targets) {
      const html = fs.readFileSync(file, 'utf8');
      const articleMatch = html.match(/<article[^>]*class="[^"]*markdown-content[^"]*"[^>]*>[\s\S]*?<\/article>/);
      expect(articleMatch).not.toBeNull();
      const imgs = [...(articleMatch?.[0] ?? '').matchAll(/<img[^>]*>/g)].map((m) => m[0]);
      expect(imgs.length).toBeGreaterThan(0);
      for (const img of imgs) {
        expect(img).toContain('loading="lazy"');
        expect(img).toContain('decoding="async"');
        expect(img).toMatch(/width="\d+"/);
        expect(img).toMatch(/height="\d+"/);
      }
    }
  });

  it('giscus 自定义主题 CSS 产物齐全且无未解析变量', () => {
    const lightCss = fs.readFileSync(path.join(DIST, 'giscus', 'light.css'), 'utf8');
    const darkCss = fs.readFileSync(path.join(DIST, 'giscus', 'dark.css'), 'utf8');

    expect(lightCss).toContain('--color-canvas-default: #ffffff;');
    expect(lightCss).toContain('--color-btn-primary-bg: #72daff;');
    expect(lightCss).not.toContain('var(--ds-');

    expect(darkCss).toContain('--color-canvas-default: #10263f;');
    expect(darkCss).toContain('--color-accent-fg: #8fe4ff;');
    expect(darkCss).not.toContain('var(--ds-');
  });

  it('文章页短链与长链共享相同 giscus term 与 canonical backlink，非文章页无评论区', () => {
    const slug = 'Nextjs学习笔记';
    const postMd = matter(fs.readFileSync(path.join(ROOT, 'posts', `${slug}.md`), 'utf8'));
    const postId = String(postMd.data.id);

    const slugHtml = fs.readFileSync(path.join(DIST, 'posts', slug, 'index.html'), 'utf8');
    const shortHtml = fs.readFileSync(path.join(DIST, 'post', postId, 'index.html'), 'utf8');

    for (const html of [slugHtml, shortHtml]) {
      expect(html).toContain('data-giscus-comments');
      expect(html).toContain('<giscus-widget');
      expect(html).toContain('mapping="specific"');
      expect(html).toContain(`term="${slug}"`);
      expect(html).toContain('loading="lazy"');
      expect(html).toContain(
        `<meta name="giscus:backlink" content="https://arkpln.netlify.app/posts/${encodeURIComponent(slug)}/">`,
      );
    }

    const nonArticlePages = [
      path.join(DIST, 'index.html'),
      path.join(DIST, 'about', 'index.html'),
      path.join(DIST, 'music', 'index.html'),
    ];
    for (const file of nonArticlePages) {
      const html = fs.readFileSync(file, 'utf8');
      expect(html).not.toContain('data-giscus-comments');
      expect(html).not.toContain('<giscus-widget');
    }
  });
});
