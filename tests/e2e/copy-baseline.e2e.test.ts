import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { startStaticServer } from './helpers/static-server.mjs';
import { launchChrome } from '../vrt/helpers/chrome.mjs';
import { extractRouteCopy } from './helpers/copy-extractor.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const DIST = path.resolve(HERE, '..', '..', 'dist');
const BASELINE_PATH = path.resolve(HERE, '..', 'fixtures', 'ui-copy-baseline.json');

const baseline = JSON.parse(fs.readFileSync(BASELINE_PATH, 'utf8'));

let base = '';
let closeServer = async () => {};
let closeChrome = async () => {};
let client = null;

beforeAll(async () => {
  if (!fs.existsSync(path.join(DIST, 'index.html'))) {
    throw new Error('dist 缺失，请先运行 pnpm build');
  }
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

// remarkKeepImageAsHtml 注入本地图片 width/height 属性会使其后运行的 remarkReadingTime 数值略增，此处放行字数芯片的具体数值
function matchesExpectedText(combinedPool: string, expectedText: string): boolean {
  if (/^总字数：\d+$/.test(expectedText)) {
    return /总字数：\d+/.test(combinedPool);
  }
  return combinedPool.includes(expectedText);
}

describe('e2e: 既有页面文案与可访问名称基线', () => {
  for (const [route, expected] of Object.entries(baseline.routes)) {
    it(`${route} 保留既有可见文案、可访问名称与图片替代文本`, async () => {
      const current = await extractRouteCopy(client, `${base}${route}`);
      const combinedPool = [
        current.fullNormalizedText,
        ...current.accessibleNames,
        ...current.imageAlts,
      ].join(' ');

      const missingTexts = expected.visibleTexts.filter(
        (text) => !matchesExpectedText(combinedPool, text),
      );
      expect(missingTexts, `缺失可见文案: ${missingTexts.slice(0, 5).join(', ')}`).toEqual([]);

      const missingNames = expected.accessibleNames.filter(
        (name) => !current.accessibleNames.includes(name) && !combinedPool.includes(name),
      );
      expect(missingNames, `缺失可访问名称: ${missingNames.join(', ')}`).toEqual([]);

      const missingAlts = expected.imageAlts.filter((alt) => !current.imageAlts.includes(alt));
      expect(missingAlts, `缺失图片 alt: ${missingAlts.join(', ')}`).toEqual([]);
    }, 60000);
  }
});
