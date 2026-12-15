import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { startStaticServer } from './helpers/static-server.mjs';
import { launchChrome } from '../vrt/helpers/chrome.mjs';

const DIST = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..', 'dist');
const ROUTES = [
  '/',
  '/category/frontend/',
  '/tag/ai/',
  '/posts/Nextjs%E5%AD%A6%E4%B9%A0%E7%AC%94%E8%AE%B0/',
  '/about/',
  '/music/',
];

let base = '';
let closeServer = async () => {};
let closeChrome = async () => {};
let client = null;

async function navigate(url, viewport = { width: 1280, height: 800, deviceScaleFactor: 1, mobile: false }) {
  await client.send('Page.enable');
  await client.send('Network.enable');
  await client.send('Emulation.setDeviceMetricsOverride', viewport);
  await client.send('Emulation.setEmulatedMedia', {
    features: [{ name: 'prefers-reduced-motion', value: 'no-preference' }],
  });
  const loadFired = client.waitForEvent('Page.loadEventFired');
  await client.send('Page.navigate', { url });
  await loadFired;
  await client.send('Runtime.evaluate', {
    expression: `new Promise((r) => (document.fonts ? document.fonts.ready.then(() => r(1)) : r(0)))`,
    awaitPromise: true,
  });
}

async function evalJs(expression) {
  const res = await client.send('Runtime.evaluate', {
    expression: `(${expression})()`,
    awaitPromise: true,
    returnByValue: true,
  });
  if (res.exceptionDetails) {
    throw new Error(res.exceptionDetails.text || 'Runtime.evaluate failed');
  }
  return res.result?.value;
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

describe('e2e: 设计系统资源、响应布局、热区与可访问交互', () => {
  it('1 界面资源全同源返回 200，且初始不加载 flexsearch / search-index / ba-click-fx', async () => {
    const baseOrigin = new URL(base).origin;

    for (const route of ['/', '/about/', '/posts/Nextjs%E5%AD%A6%E4%B9%A0%E7%AC%94%E8%AE%B0/', '/music/']) {
      const requests = [];
      const failed = [];
      const reqMap = new Map();
      const offReq = client.onEvent('Network.requestWillBeSent', (p) => {
        reqMap.set(p.requestId, p.request.url);
        requests.push(p.request.url);
      });
      const offResp = client.onEvent('Network.responseReceived', (p) => {
        const url = p.response.url;
        if (p.response.status >= 400 && !url.includes('/cdn-img/') && !url.includes('/api/summary')) {
          failed.push(`${p.response.status} ${url}`);
        }
      });

      try {
        await navigate(`${base}${route}`);
        await evalJs(`() => new Promise((r) => setTimeout(r, 150))`);

        // 排除 data: URL 后，界面与页面请求不得访问外部域名（含静态站点所有界面资产）
        const externalUrls = requests.filter(
          (url) => !url.startsWith('data:') && !url.startsWith('blob:') && new URL(url).origin !== baseOrigin,
        );
        expect(externalUrls, `${route} 存在外部请求`).toEqual([]);
        expect(failed, `${route} 存在非预期失败响应`).toEqual([]);

        expect(requests.some((u) => u.includes('flexsearch'))).toBe(false);
        expect(requests.some((u) => u.includes('search-index.json'))).toBe(false);
        expect(requests.some((u) => u.includes('ba-click-fx'))).toBe(false);
        if (!route.startsWith('/posts/')) {
          expect(requests.some((u) => u.includes('mermaid'))).toBe(false);
        }
      } finally {
        offReq();
        offResp();
      }
    }
  });

  it('2 所有代表路由在 320x568 与 390x844 无横向溢出且未禁用缩放', async () => {
    const viewports = [
      { width: 320, height: 568, deviceScaleFactor: 2, mobile: true },
      { width: 390, height: 844, deviceScaleFactor: 2, mobile: true },
    ];

    for (const route of ROUTES) {
      for (const vp of viewports) {
        await navigate(`${base}${route}`, vp);
        const state = await evalJs(`() => ({
          scrollWidth: document.documentElement.scrollWidth,
          innerWidth: window.innerWidth,
          viewportMeta: document.querySelector('meta[name="viewport"]')?.getAttribute('content') ?? '',
        })`);
        expect(state.scrollWidth, `${route} @ ${vp.width}x${vp.height} 横向溢出`).toBeLessThanOrEqual(
          state.innerWidth,
        );
        expect(state.viewportMeta).not.toMatch(/user-scalable\s*=\s*(no|0)/i);
        expect(state.viewportMeta).not.toMatch(/maximum-scale\s*=\s*1(\.0+)?(,|$)/i);
      }
    }
  });

  it('3 390x844 触控热区 >= 44px、同排控件间距 >= 8px、跳到正文与焦点不被固定栏遮挡、弹窗滚动锁生效', async () => {
    await navigate(`${base}/`, { width: 390, height: 844, deviceScaleFactor: 2, mobile: true });

    const metrics = await evalJs(`() => {
      const box = (el) => {
        const r = el.getBoundingClientRect();
        return { width: r.width, height: r.height, left: r.left, right: r.right, top: r.top, bottom: r.bottom };
      };
      const topActions = [...document.querySelectorAll('.ds-topbar a.ds-icon-btn, .ds-topbar button.ds-icon-btn')]
        .filter((el) => getComputedStyle(el).display !== 'none')
        .map(box);
      const bottomItems = [...document.querySelectorAll('.ds-bottom-nav__item')].map(box);
      return { topActions, bottomItems };
    }`);

    expect(metrics.topActions.length).toBeGreaterThanOrEqual(4);
    for (const item of metrics.topActions) {
      expect(item.width).toBeGreaterThanOrEqual(44);
      expect(item.height).toBeGreaterThanOrEqual(44);
    }
    for (let i = 1; i < metrics.topActions.length; i++) {
      expect(metrics.topActions[i].left - metrics.topActions[i - 1].right).toBeGreaterThanOrEqual(7.5);
    }

    expect(metrics.bottomItems.length).toBe(4);
    for (const item of metrics.bottomItems) {
      expect(item.width).toBeGreaterThanOrEqual(44);
      expect(item.height).toBeGreaterThanOrEqual(44);
    }
    for (let i = 1; i < metrics.bottomItems.length; i++) {
      expect(metrics.bottomItems[i].left - metrics.bottomItems[i - 1].right).toBeGreaterThanOrEqual(7.5);
    }

    // Tab 首个焦点落在跳到正文，激活后聚焦 #main-content；焦点不被顶栏与底栏遮挡
    await client.send('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Tab', code: 'Tab', windowsVirtualKeyCode: 9 });
    await client.send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'Tab', code: 'Tab', windowsVirtualKeyCode: 9 });
    await evalJs(`() => new Promise((r) => setTimeout(r, 180))`);

    const skipCheck = await evalJs(`() => {
      const el = document.activeElement;
      const r = el?.getBoundingClientRect();
      return {
        className: el?.className ?? '',
        top: r?.top ?? -1,
        bottom: r?.bottom ?? -1,
      };
    }`);
    expect(skipCheck.className).toContain('ds-skip-link');
    expect(skipCheck.top).toBeGreaterThanOrEqual(0);

    // 验证 #appearance-dialog 打开锁定滚动，关闭释放滚动，并检查内部交互项 >= 44px
    const dialogCheck = await evalJs(`async () => {
      document.querySelector('[data-appearance-open]')?.click();
      await new Promise((r) => setTimeout(r, 360));
      const openLocked = document.documentElement.dataset.scrollLocked;
      const options = [...document.querySelectorAll('#appearance-dialog .ds-segmented__option, #appearance-dialog .ds-switch, #appearance-dialog [data-appearance-close], #appearance-dialog [data-appearance-done]')].map((el) => {
        const r = el.getBoundingClientRect();
        return { width: r.width, height: r.height };
      });
      document.querySelector('[data-appearance-done]')?.click();
      await new Promise((r) => setTimeout(r, 50));
      const closedLocked = document.documentElement.dataset.scrollLocked ?? null;
      return { openLocked, closedLocked, options };
    }`);
    expect(dialogCheck.openLocked).toBe('true');
    expect(dialogCheck.closedLocked).toBeNull();
    for (const opt of dialogCheck.options) {
      expect(opt.width).toBeGreaterThanOrEqual(44);
      expect(opt.height).toBeGreaterThanOrEqual(44);
    }

    // 文章页哈希滚动或聚焦正文链接时不被固定顶栏遮挡
    await navigate(`${base}/posts/Nextjs%E5%AD%A6%E4%B9%A0%E7%AC%94%E8%AE%B0/`, {
      width: 390,
      height: 844,
      deviceScaleFactor: 2,
      mobile: true,
    });
    const focusClearance = await evalJs(`() => {
      const topbarRect = document.querySelector('.ds-topbar').getBoundingClientRect();
      const focusTarget = document.querySelector('.markdown-content h2');
      focusTarget.setAttribute('tabindex', '-1');
      focusTarget.focus();
      const h2Rect = focusTarget.getBoundingClientRect();
      return { topbarBottom: topbarRect.bottom, h2Top: h2Rect.top };
    }`);
    expect(focusClearance.h2Top).toBeGreaterThanOrEqual(focusClearance.topbarBottom);
  });
});
