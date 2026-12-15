import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { startStaticServer } from '../e2e/helpers/static-server.mjs';
import { launchChrome, screenshotElement } from './helpers/chrome.mjs';
import { decodePng, mismatchRatio } from './helpers/png-compare.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const DIST = path.resolve(HERE, '..', '..', 'dist');
const BASELINES = path.join(HERE, '__screenshots__');
const UPDATE = process.env.VRT_UPDATE === '1';
const RATIO_THRESHOLD = 0.02;

const SCENARIOS = [
  {
    name: 'article-body',
    url: '/posts/%E5%A6%82%E4%BD%95%E8%AE%BE%E8%AE%A1%E4%B8%80%E4%B8%AA%E5%8F%AF%E9%9D%A0%E7%9A%84Redis%E7%BC%93%E5%AD%98%E7%B3%BB%E7%BB%9F%E2%80%94%E2%80%94%E5%BC%80%E5%8F%91%E7%BC%93%E5%AD%98%E7%B3%BB%E7%BB%9F%E7%9A%84%E5%BF%83%E5%BE%97/',
    selector: '[data-vrt="article-body"]',
  },
  {
    name: 'home-list',
    url: '/',
    selector: '[data-vrt="post-list"]',
  },
  {
    name: 'category-list',
    url: '/category/frontend/',
    selector: '[data-vrt="post-list"]',
  },
];

let base = '';
let closeServer = async () => {};
let closeChrome = async () => {};
let client = null;

beforeAll(async () => {
  fs.mkdirSync(BASELINES, { recursive: true });
  const server = await startStaticServer(DIST);
  base = server.url;
  closeServer = () => server.close();
  const launched = await launchChrome();
  client = launched.client;
  closeChrome = () => launched.close();
}, 120000);

afterAll(async () => {
  await closeChrome();
  await closeServer();
});

describe('vrt: 关键视觉面', () => {
  for (const scenario of SCENARIOS) {
    it(`${scenario.name} 与基线一致`, async () => {
      // 时间 chips 与动态摘要文本不参与对比
      const shot = await screenshotElement(client, `${base}${scenario.url}`, scenario.selector, [
        '.ds-meta-chip',
        '.ds-card-meta',
        '[data-summary-status]',
        '[data-summary-content]',
      ]);
      const file = path.join(BASELINES, `${scenario.name}.png`);
      if (UPDATE || !fs.existsSync(file)) {
        fs.writeFileSync(file, shot);
      }
      expect(fs.existsSync(file), `基线缺失: ${file}（用 VRT_UPDATE=1 生成后评审提交）`).toBe(true);
      const ratio = mismatchRatio(decodePng(shot), decodePng(fs.readFileSync(file)));
      expect(ratio).toBeLessThanOrEqual(RATIO_THRESHOLD);
    }, 60000);
  }
});
