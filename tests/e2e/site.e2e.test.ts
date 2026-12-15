import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { startStaticServer } from './helpers/static-server.mjs';
import { searchPosts } from '../../src/lib/client-search';

const DIST = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..', 'dist');
const POST_COUNT = fs
  .readdirSync(path.resolve(DIST, '..', 'posts'))
  .filter((name) => name.endsWith('.md')).length;

let base = '';
let closeServer = async () => {};

async function get(pathname) {
  const response = await fetch(`${base}${pathname}`);
  return { status: response.status, text: await response.text(), headers: response.headers };
}

beforeAll(async () => {
  if (!fs.existsSync(path.join(DIST, 'index.html'))) {
    throw new Error('dist 缺失，请先运行 pnpm build');
  }
  const server = await startStaticServer(DIST);
  base = server.url;
  closeServer = () => server.close();
});

afterAll(async () => {
  await closeServer();
});

describe('e2e: 站点 smoke', () => {
  it('1 slug 页 200 且标题正文齐全', async () => {
    const { status, text } = await get('/posts/Express-%E8%BD%BB%E9%87%8F%E5%8C%96%E7%9A%84Web%E5%BC%80%E5%8F%91%E6%A1%86%E6%9E%B6/');
    expect(status).toBe(200);
    expect(text).toContain('<h1');
    expect(text).toContain('<article');
  });

  it('2 短地址内容与 slug 页一致', async () => {
    const slug = await get('/posts/Express-%E8%BD%BB%E9%87%8F%E5%8C%96%E7%9A%84Web%E5%BC%80%E5%8F%91%E6%A1%86%E6%9E%B6/');
    const short = await get('/post/1742893792/');
    const articleOf = (html) => {
      const match = html.match(/<article[\s\S]*?<\/article>/);
      return (match ? match[0] : '').replace(/<[^>]+>/g, '').replace(/\s+/g, ' ').trim();
    };
    expect(short.status).toBe(200);
    expect(articleOf(short.text)).toBe(articleOf(slug.text));
  });

  it('3 短地址 canonical 指向 slug 绝对地址', async () => {
    const { text } = await get('/post/1742893792/');
    const match = text.match(/<link rel="canonical" href="([^"]+)"\s*\/?>/);
    expect(match?.[1]).toBe(
      'https://arkpln.netlify.app/posts/Express-%E8%BD%BB%E9%87%8F%E5%8C%96%E7%9A%84Web%E5%BC%80%E5%8F%91%E6%A1%86%E6%9E%B6/',
    );
  });

  it('4 未知 slug 与 id 返回 404', async () => {
    expect((await get('/posts/not-exist-zzz/')).status).toBe(404);
    expect((await get('/post/99999999/')).status).toBe(404);
  });

  it('5 .md 接口 text/plain 且含火焰图一节', async () => {
    const response = await fetch(
      `${base}/posts/%E5%8D%A1%E9%A1%BF%E5%87%8F%E5%B0%9150-%EF%BC%9A%E5%85%AC%E5%8F%B8%E5%86%85%E9%83%A8%E5%89%8D%E7%AB%AF%E9%A1%B9%E7%9B%AE%E7%9A%84%E4%B8%80%E6%AC%A1%E6%80%A7%E8%83%BD%E6%8E%92%E6%9F%A5%E5%AE%9E%E5%BD%95.md`,
    );
    expect(response.status).toBe(200);
    expect(response.headers.get('content-type')).toContain('text/plain');
    expect(await response.text()).toContain('## 2. 火焰图分析');
  });

  it('6 search-index.json 正常', async () => {
    const response = await fetch(`${base}/search-index.json`);
    expect(response.status).toBe(200);
    const payload = (await response.json()) as { total: number; items: Array<{ slug: string; url: string }> };
    expect(payload.total).toBe(POST_COUNT);
    expect(payload.items[0]).toHaveProperty('slug');
    expect(payload.items[0]).toHaveProperty('url');
  });

  it('7 sitemap 无短地址且 slug 齐全', async () => {
    const response = await fetch(`${base}/sitemap-index.xml`);
    expect(response.status).toBe(200);
    const index = await response.text();
    expect(index).toContain('sitemap-0.xml');
    const child = await fetch(`${base}/sitemap-0.xml`);
    expect(child.status).toBe(200);
    const sitemap = await child.text();
    expect(sitemap).not.toContain('/post/');
    expect(sitemap).toContain('/posts/');
    expect((sitemap.match(/\/posts\//g) || []).length).toBe(POST_COUNT);
  });

  it('8 文章 img 含 loading 与 decoding', async () => {
    const { text } = await get('/posts/Nextjs%E5%AD%A6%E4%B9%A0%E7%AC%94%E8%AE%B0/');
    const articleMatch = text.match(/<article[^>]*class="[^"]*markdown-content[^"]*"[^>]*>[\s\S]*?<\/article>/);
    expect(articleMatch).not.toBeNull();
    const imgs = [...(articleMatch?.[0] ?? '').matchAll(/<img[^>]*>/g)].map((m) => m[0]);
    expect(imgs.length).toBeGreaterThan(0);
    for (const img of imgs) {
      expect(img).toContain('loading="lazy"');
      expect(img).toContain('decoding="async"');
    }
  });

  it('9 站内搜索可用（真实索引 + 真实搜索栈）', async () => {
    const results = await searchPosts('缓存', { endpoint: `${base}/search-index.json` });
    expect(results.length).toBeGreaterThan(0);
    expect(results[0].url.startsWith('/post/')).toBe(true);
    expect(results[0].title.length).toBeGreaterThan(0);
  });

  it('10 /music 页与音频可 serving（JS 报错需手动控制台确认）', async () => {
    const page = await get('/music/');
    expect(page.status).toBe(200);
    expect(page.text).toContain('sonnet-root');
    const audio = await fetch(`${base}/media/qingmingshanghetu`);
    expect(audio.status).toBe(200);
    expect((audio.headers.get('content-type') || '').includes('octet-stream')).toBe(true);
  });
});
