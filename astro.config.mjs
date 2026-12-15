// @ts-check
import { defineConfig } from 'astro/config';
import tailwind from '@tailwindcss/vite';
import sitemap from '@astrojs/sitemap';
import astroLlmsTxt from '@4hse/astro-llms-txt';
import keystatic from '@keystatic/astro';
import react from '@astrojs/react';
import { llmsPostIndex } from './src/integrations/llms-post-index';
import { imageReferenceCheck } from './src/integrations/image-reference-check';
import { devImageFallback } from './src/integrations/dev-image-fallback';
import { devGameFallback } from './src/integrations/dev-game-fallback';
import { contentWatch } from './src/integrations/content-watch';
import rehypeSlug from 'rehype-slug';
import rehypeAutolinkHeadings from 'rehype-autolink-headings';
import { remarkReadingTime } from './src/lib/remark-reading-time.mjs';
import { remarkMermaidToHtml } from './src/lib/remark-mermaid.mjs';
import { remarkImageCdn } from './src/lib/remark-image-cdn.mjs';
import { remarkKeepImageAsHtml } from './src/lib/remark-keep-html.mjs';

/**
 * 将 Markdown 图片节点转成普通 HTML，见 src/lib/remark-keep-html.mjs。
 */

// Keystatic 集成会无条件注入服务端渲染路由，静态构建缺少适配器时会失败；
// 管理界面同时需要 React 渲染器。因此仅当 command 为 'dev' 时转发两个集成的
// 配置钩子，构建与预览命令不注册，生产静态构建保持原样。
const keystaticIntegration = keystatic();
const reactIntegration = react();
const keystaticDevOnly = {
  name: 'keystatic-dev-only',
  hooks: {
    'astro:config:setup': async (options) => {
      if (options.command !== 'dev') return;
      await reactIntegration.hooks['astro:config:setup']?.(options);
      return keystaticIntegration.hooks['astro:config:setup']?.(options);
    },
  },
};

// https://astro.build/config
export default defineConfig({
  site: process.env.SITE_URL ?? 'https://arkpln.netlify.app',
  markdown: {
    remarkPlugins: [remarkImageCdn, remarkKeepImageAsHtml, remarkMermaidToHtml, remarkReadingTime],
    shikiConfig: {
      theme: 'github-dark',
      wrap: true,
    },
    rehypePlugins: [
      rehypeSlug,
      [rehypeAutolinkHeadings, { behavior: 'append' }],
      () => (tree) => {
        const visit = (node) => {
          if (!node || typeof node !== 'object') return;
          if (node.type === 'element' && node.tagName === 'table') {
            node.properties = { ...(node.properties ?? {}), tabIndex: 0 };
          }
          if (Array.isArray(node.children)) {
            for (const child of node.children) visit(child);
          }
        };
        visit(tree);
      },
    ],
  },
  integrations: [
    keystaticDevOnly,
    sitemap({
      serialize(item) {
        // 短地址页只做分享跳转，不参与收录
        if (item.url.includes('/post/')) {
          return undefined;
        }
        // 首页
        if (/^https?:\/\/[^/]+\/?$/.test(item.url)) {
          item.changefreq = 'daily';
          item.priority = 1.0;
          return item;
        }
        // 文章详情页
        if (item.url.includes('/posts/')) {
          item.changefreq = 'weekly';
          item.priority = 0.8;
          return item;
        }
        // 分类页
        if (item.url.includes('/category/')) {
          item.changefreq = 'weekly';
          item.priority = 0.7;
          return item;
        }
        // 标签页
        if (item.url.includes('/tag/')) {
          item.changefreq = 'weekly';
          item.priority = 0.6;
          return item;
        }
        // 关于页
        if (item.url.endsWith('/about')) {
          item.changefreq = 'monthly';
          item.priority = 0.6;
          return item;
        }
        // 音乐 / 动态字幕实验页
        if (item.url.endsWith('/music')) {
          item.changefreq = 'monthly';
          item.priority = 0.6;
          return item;
        }
        // 小游戏一览页
        if (item.url.endsWith('/game')) {
          item.changefreq = 'monthly';
          item.priority = 0.6;
          return item;
        }
        return item;
      },
    }),
    astroLlmsTxt({
      title: '蔚蓝之家',
      description:
        '蔚蓝之家是一个以前端开发、全栈实践与 AI 应用探索为主题的中文技术博客。',
      details:
        '建议先阅读 /llms.txt 获取站点索引（含每篇文章的 .md 链接）；单篇 Markdown 位于 /posts/{slug}.md；需要完整正文时使用 /llms-full.txt；token 预算有限时使用 /llms-small.txt。',
      notes: '- 内容由构建时从站点 HTML 自动提取生成。',
      optionalLinks: [
        {
          label: 'About',
          url: 'https://arkpln.netlify.app/about/',
          description: '作者简介与精选仓库',
        },
        {
          label: '音乐 / Sonnet 动态字幕',
          url: 'https://arkpln.netlify.app/music/',
          description: 'MP3 歌词 → WebGL2 动态字幕实验，含许可与第三方声明',
        },
        {
          label: 'GitHub',
          url: 'https://github.com/ArkPLN',
          description: 'ArkPLN 的 GitHub 主页',
        },
        {
          label: 'Sitemap',
          url: 'https://arkpln.netlify.app/sitemap-index.xml',
          description: '站点地图索引',
        },
      ],
      docSet: [
        {
          title: '博客文章全文',
          description: '全部文章与 About 页的完整 Markdown 正文',
          url: '/llms-full.txt',
          include: ['posts/**', 'about/**'],
          promote: ['posts/**'],
          mainSelector: 'main',
          ignoreSelectors: [
            'header',
            '.ds-sidebar',
            '.ds-shell-backdrop',
            '.ds-skip-link',
            '.content-sidebar',
            '[data-toc-nav]',
            '.post-bg-wrap',
            '.page-bg-wrap',
            '.home-bg-wrap',
            '[data-global-search-root]',
          ],
        },
        {
          title: '博客文章结构索引',
          description: '仅保留标题与列表结构的精简版，适合低 token 场景',
          url: '/llms-small.txt',
          include: ['posts/**'],
          promote: ['posts/**'],
          onlyStructure: true,
          mainSelector: 'main',
          ignoreSelectors: [
            'header',
            '.ds-sidebar',
            '.ds-shell-backdrop',
            '.ds-skip-link',
            '.content-sidebar',
            '[data-toc-nav]',
            '.post-bg-wrap',
            '.page-bg-wrap',
            '.home-bg-wrap',
            '[data-global-search-root]',
          ],
        },
      ],
      pageSeparator: '\n\n---\n\n',
    }),
    llmsPostIndex(),
    imageReferenceCheck(),
    devImageFallback(),
    devGameFallback(),
    contentWatch(),
  ],
  vite: {
    plugins: [tailwind()],
  },
});
