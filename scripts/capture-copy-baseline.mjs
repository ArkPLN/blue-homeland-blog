import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { startStaticServer } from '../tests/e2e/helpers/static-server.mjs';
import { launchChrome } from '../tests/vrt/helpers/chrome.mjs';
import { COPY_BASELINE_ROUTES, extractRouteCopy } from '../tests/e2e/helpers/copy-extractor.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const DIST = path.join(ROOT, 'dist');
const OUT = path.join(ROOT, 'tests', 'fixtures', 'ui-copy-baseline.json');

async function main() {
  if (!fs.existsSync(path.join(DIST, 'index.html'))) {
    throw new Error('dist 缺失，请先运行 pnpm build');
  }

  const server = await startStaticServer(DIST);
  const chrome = await launchChrome();

  try {
    const routes = {};
    for (const route of COPY_BASELINE_ROUTES) {
      const snapshot = await extractRouteCopy(chrome.client, `${server.url}${route}`);
      routes[route] = {
        visibleTexts: snapshot.visibleTexts,
        accessibleNames: snapshot.accessibleNames,
        imageAlts: snapshot.imageAlts,
      };
    }

    const payload = {
      generatedAt: new Date().toISOString(),
      note: '改造前既有页面可见文案、可访问名称与图片替代文本基线（排除旧主题切换按钮与异步 AI 摘要状态）',
      routes,
    };

    fs.mkdirSync(path.dirname(OUT), { recursive: true });
    fs.writeFileSync(OUT, `${JSON.stringify(payload, null, 2)}\n`, 'utf8');
    console.log(`已写入文案基线: ${OUT} (${Object.keys(routes).length} 条路由)`);
  } finally {
    await chrome.close();
    await server.close();
  }
}

await main();
