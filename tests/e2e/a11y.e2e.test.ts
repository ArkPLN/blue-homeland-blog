import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { startStaticServer } from './helpers/static-server.mjs';
import { launchChrome } from '../vrt/helpers/chrome.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const DIST = path.resolve(HERE, '..', '..', 'dist');
const AXE_SOURCE = fs.readFileSync(path.resolve(HERE, '..', '..', 'node_modules', 'axe-core', 'axe.min.js'), 'utf8');

let base = '';
let closeServer = async () => {};
let closeChrome = async () => {};
let client = null;

async function openWithTheme(route, theme) {
  await client.send('Page.enable');
  await client.send('Emulation.setDeviceMetricsOverride', {
    width: 1280,
    height: 800,
    deviceScaleFactor: 1,
    mobile: false,
  });
  await client.send('Emulation.setEmulatedMedia', {
    features: [
      { name: 'prefers-reduced-motion', value: 'reduce' },
      { name: 'prefers-color-scheme', value: theme },
    ],
  });
  const { identifier } = await client.send('Page.addScriptToEvaluateOnNewDocument', {
    source: `try { localStorage.setItem('theme', ${JSON.stringify(theme)}); } catch (e) {}`,
  });
  try {
    const loadFired = client.waitForEvent('Page.loadEventFired');
    await client.send('Page.navigate', { url: `${base}${route}` });
    await loadFired;
    await client.send('Runtime.evaluate', {
      expression: `new Promise((r) => (document.fonts ? document.fonts.ready.then(() => r(1)) : r(0)))`,
      awaitPromise: true,
    });
  } finally {
    await client.send('Page.removeScriptToEvaluateOnNewDocument', { identifier }).catch(() => {});
  }
}

async function runAxe(excludeSelectors = []) {
  await client.send('Runtime.evaluate', { expression: AXE_SOURCE });
  const res = await client.send('Runtime.evaluate', {
    expression: `(async () => {
      const config = {
        runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'] },
      };
      const context = ${excludeSelectors.length > 0 ? `{ exclude: ${JSON.stringify(excludeSelectors)} }` : 'document'};
      const results = await window.axe.run(context, config);
      return results.violations.filter((v) => v.impact === 'critical' || v.impact === 'serious').map((v) => ({
        id: v.id,
        impact: v.impact,
        nodes: v.nodes.map((n) => ({ html: n.html, target: n.target, failureSummary: n.failureSummary })),
      }));
    })()`,
    awaitPromise: true,
    returnByValue: true,
  });
  if (res.exceptionDetails) {
    throw new Error(res.exceptionDetails.text || 'axe.run failed');
  }
  return res.result?.value ?? [];
}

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

describe('e2e: axe 无障碍抽查与键盘焦点断言', () => {
  for (const theme of ['light', 'dark']) {
    it(`首页 / (${theme}) 无 critical/serious axe 违规`, async () => {
      await openWithTheme('/', theme);
      const violations = await runAxe();
      expect(violations, JSON.stringify(violations, null, 2)).toEqual([]);
    });

    it(`文章页 (${theme}) 无 critical/serious axe 违规（排除第三方 Mermaid/Shiki 高亮块）`, async () => {
      await openWithTheme('/posts/Nextjs%E5%AD%A6%E4%B9%A0%E7%AC%94%E8%AE%B0/', theme);
      await client.send('Runtime.evaluate', {
        expression: `new Promise((resolve) => {
          const check = () => {
            const btn = document.querySelector('[data-summary-button]');
            if (!btn || !btn.disabled || btn.hidden) {
              setTimeout(resolve, 60);
            } else {
              setTimeout(check, 40);
            }
          };
          setTimeout(check, 40);
        })`,
        awaitPromise: true,
      });
      // 触发离屏 content-visibility: auto 块完成真实尺寸记录，避免未渲染占位与后续代码块产生测试误叠
      await client.send('Runtime.evaluate', {
        expression: `(async () => {
          for (let y = 0; y <= document.documentElement.scrollHeight; y += 500) {
            window.scrollTo({ top: y, behavior: 'instant' });
            await new Promise((r) => requestAnimationFrame(r));
          }
          window.scrollTo({ top: 0, behavior: 'instant' });
          await new Promise((r) => requestAnimationFrame(r));
        })()`,
        awaitPromise: true,
      });
      const violations = await runAxe(['.mermaid', '.astro-code']);
      expect(violations, JSON.stringify(violations, null, 2)).toEqual([]);
    });

    it(`搜索弹窗与外观设置弹窗 (${theme}) 无 critical/serious axe 违规`, async () => {
      await openWithTheme('/', theme);
      await client.send('Page.bringToFront');
      await client.send('Runtime.evaluate', {
        expression: `(() => {
          const btn = document.querySelector('[data-search-open]');
          btn?.focus();
          btn?.click();
        })()`,
      });
      await client.send('Runtime.evaluate', {
        expression: `new Promise((r) => setTimeout(r, 50))`,
        awaitPromise: true,
      });

      const searchViolations = await runAxe();
      expect(searchViolations, JSON.stringify(searchViolations, null, 2)).toEqual([]);

      await client.send('Runtime.evaluate', {
        expression: `document.querySelector('#global-search-input')?.focus()`,
      });
      await client.send('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27 });
      await client.send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27 });
      await client.send('Runtime.evaluate', {
        expression: `new Promise((r) => setTimeout(r, 80))`,
        awaitPromise: true,
      });
      const searchRestored = await client.send('Runtime.evaluate', {
        expression: `({ open: document.querySelector('#global-search-dialog')?.hasAttribute('open'), active: document.activeElement?.hasAttribute('data-search-open') })`,
        returnByValue: true,
      });
      expect(searchRestored.result.value).toEqual({ open: false, active: true });

      await client.send('Runtime.evaluate', {
        expression: `(() => {
          const btn = document.querySelector('[data-appearance-open]');
          btn?.focus();
          btn?.click();
        })()`,
      });
      await client.send('Runtime.evaluate', {
        expression: `new Promise((r) => setTimeout(r, 50))`,
        awaitPromise: true,
      });
      const appearanceViolations = await runAxe();
      expect(appearanceViolations, JSON.stringify(appearanceViolations, null, 2)).toEqual([]);

      await client.send('Runtime.evaluate', {
        expression: `document.querySelector('[data-appearance-close]')?.focus()`,
      });
      await client.send('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27 });
      await client.send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27 });
      await client.send('Runtime.evaluate', {
        expression: `new Promise((r) => setTimeout(r, 80))`,
        awaitPromise: true,
      });
      const appearanceRestored = await client.send('Runtime.evaluate', {
        expression: `({ open: document.querySelector('#appearance-dialog')?.hasAttribute('open'), active: document.activeElement?.hasAttribute('data-appearance-open') })`,
        returnByValue: true,
      });
      expect(appearanceRestored.result.value).toEqual({ open: false, active: true });
    });
  }

  it('品牌标志可访问名称包含蔚蓝之家', async () => {
    await openWithTheme('/', 'light');
    const brandName = await client.send('Runtime.evaluate', {
      expression: `(() => {
        const a = document.querySelector('.ds-brand');
        const img = a?.querySelector('img');
        return { imgAlt: img?.getAttribute('alt') ?? '', srText: a?.querySelector('.sr-only')?.textContent?.trim() ?? '' };
      })()`,
      returnByValue: true,
    });
    expect(brandName.result.value).toEqual({ imgAlt: '蔚蓝之家', srText: '首页' });
  });
});
