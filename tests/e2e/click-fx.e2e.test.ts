import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { startStaticServer } from './helpers/static-server.mjs';
import { launchChrome } from '../vrt/helpers/chrome.mjs';

const DIST = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..', 'dist');

let base = '';
let closeServer = async () => {};
let closeChrome = async () => {};
let client = null;

async function navigate(url, opts = {}) {
  const { reducedMotion = 'no-preference', initScript = '' } = opts;
  await client.send('Page.enable');
  await client.send('Network.enable');
  await client.send('Runtime.enable');
  await client.send('Emulation.setDeviceMetricsOverride', {
    width: 1280,
    height: 800,
    deviceScaleFactor: 1,
    mobile: false,
  });
  await client.send('Emulation.setEmulatedMedia', {
    features: [{ name: 'prefers-reduced-motion', value: reducedMotion }],
  });

  let scriptId = null;
  if (initScript) {
    const added = await client.send('Page.addScriptToEvaluateOnNewDocument', { source: initScript });
    scriptId = added.identifier;
  }

  try {
    const loadFired = client.waitForEvent('Page.loadEventFired');
    await client.send('Page.navigate', { url });
    await loadFired;
    await client.send('Runtime.evaluate', {
      expression: `new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(() => r(1))))`,
      awaitPromise: true,
    });
  } finally {
    if (scriptId) {
      await client.send('Page.removeScriptToEvaluateOnNewDocument', { identifier: scriptId }).catch(() => {});
    }
  }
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

beforeEach(async () => {
  await client.send('Emulation.setEmulatedMedia', {
    features: [{ name: 'prefers-reduced-motion', value: 'no-preference' }],
  });
});

describe('e2e: click-fx 懒加载、顶层挂载与输入保护', () => {
  it('1 首次操作前不请求引擎与创建画布，首次合规点击后懒加载挂载，弹窗内点击置顶不抢焦点', async () => {
    const requests = [];
    const exceptions = [];
    const offReq = client.onEvent('Network.requestWillBeSent', (params) => {
      requests.push(params.request.url);
    });
    const offErr = client.onEvent('Runtime.exceptionThrown', (params) => {
      exceptions.push(params.exceptionDetails?.text || 'exception');
    });

    try {
      await navigate(`${base}/`, {
        initScript: 'try { localStorage.clear(); } catch (e) {}',
      });

      const beforeClick = await evalJs(`() => ({
        hasFxHost: Boolean(document.querySelector('.ds-fx-host')),
        canvasCount: document.querySelectorAll('.ds-fx-canvas').length,
      })`);
      expect(beforeClick.hasFxHost).toBe(false);
      expect(beforeClick.canvasCount).toBe(0);
      expect(requests.some((url) => url.includes('ba-click-fx'))).toBe(false);

      const targetPoint = await evalJs(`() => {
        const el = document.querySelector('h2.ds-heading');
        const r = el.getBoundingClientRect();
        return { x: r.left + 20, y: r.top + 10 };
      }`);

      await client.send('Input.dispatchMouseEvent', {
        type: 'mousePressed',
        x: targetPoint.x,
        y: targetPoint.y,
        button: 'left',
        clickCount: 1,
      });
      await client.send('Input.dispatchMouseEvent', {
        type: 'mouseReleased',
        x: targetPoint.x,
        y: targetPoint.y,
        button: 'left',
        clickCount: 1,
      });

      await evalJs(`async () => {
        for (let i = 0; i < 40; i++) {
          if (document.querySelector('.ds-fx-host canvas')) return true;
          await new Promise((r) => setTimeout(r, 50));
        }
        return false;
      }`);

      const afterClick = await evalJs(`() => {
        const host = document.querySelector('.ds-fx-host');
        const style = host ? getComputedStyle(host) : null;
        return {
          hasFxHost: Boolean(host),
          ariaHidden: host?.getAttribute('aria-hidden') ?? null,
          popover: host?.getAttribute('popover') ?? null,
          pointerEvents: style?.pointerEvents ?? null,
          canvasCount: host ? host.querySelectorAll('canvas').length : 0,
        };
      }`);
      expect(afterClick.hasFxHost).toBe(true);
      expect(afterClick.ariaHidden).toBe('true');
      expect(afterClick.popover).toBe('manual');
      expect(afterClick.pointerEvents).toBe('none');
      expect(afterClick.canvasCount).toBeGreaterThanOrEqual(1);
      expect(requests.some((url) => url.includes('ba-click-fx'))).toBe(true);

      // 打开搜索弹窗并点击弹窗标题区，确认聚焦仍留在搜索框且不触发异常
      await evalJs(`() => document.querySelector('[data-search-open]')?.click()`);
      const dialogPoint = await evalJs(`() => {
        const title = document.querySelector('#global-search-title');
        const r = title.getBoundingClientRect();
        return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
      }`);
      await client.send('Input.dispatchMouseEvent', {
        type: 'mousePressed',
        x: dialogPoint.x,
        y: dialogPoint.y,
        button: 'left',
        clickCount: 1,
      });
      await client.send('Input.dispatchMouseEvent', {
        type: 'mouseReleased',
        x: dialogPoint.x,
        y: dialogPoint.y,
        button: 'left',
        clickCount: 1,
      });

      const dialogState = await evalJs(`() => {
        const dlg = document.querySelector('#global-search-dialog');
        return {
          dialogOpen: dlg?.hasAttribute('open') ?? false,
          focusInsideDialog: Boolean(dlg && document.activeElement && dlg.contains(document.activeElement)),
          hasHost: Boolean(document.querySelector('.ds-fx-host')),
        };
      }`);
      expect(dialogState.dialogOpen).toBe(true);
      expect(dialogState.focusInsideDialog).toBe(true);
      expect(dialogState.hasHost).toBe(true);
      expect(exceptions).toEqual([]);
    } finally {
      offReq();
      offErr();
    }
  });

  it('2 加载期间触发 pointercancel（或取消按下）不产生卡死/残留效果，滚动正常', async () => {
    const exceptions = [];
    const offErr = client.onEvent('Runtime.exceptionThrown', (params) => {
      exceptions.push(params.exceptionDetails?.text || 'exception');
    });

    try {
      await navigate(`${base}/`, {
        initScript: 'try { localStorage.clear(); } catch (e) {}',
      });

      const cancelResult = await evalJs(`async () => {
        const target = document.querySelector('h2.ds-heading');
        const rect = target.getBoundingClientRect();
        target.dispatchEvent(new PointerEvent('pointerdown', {
          bubbles: true,
          cancelable: true,
          button: 0,
          isPrimary: true,
          pointerId: 7,
          pointerType: 'touch',
          clientX: rect.left + 12,
          clientY: rect.top + 8,
        }));
        window.dispatchEvent(new PointerEvent('pointercancel', {
          bubbles: true,
          pointerId: 7,
          pointerType: 'touch',
        }));
        await new Promise((r) => setTimeout(r, 250));
        window.scrollTo({ top: 240, behavior: 'instant' });
        const scrollY = window.scrollY;
        const host = document.querySelector('.ds-fx-host');
        return {
          scrollY,
          popoverOpen: host ? host.matches(':popover-open') : false,
        };
      }`);

      expect(cancelResult.popoverOpen).toBe(false);
      expect(cancelResult.scrollY).toBeGreaterThan(0);
      expect(exceptions).toEqual([]);
    } finally {
      offErr();
    }
  });

  it('3 减少动态效果或开关关闭时，不加载并释放点击光效宿主', async () => {
    const requestsReduced = [];
    const offReq1 = client.onEvent('Network.requestWillBeSent', (params) => {
      requestsReduced.push(params.request.url);
    });
    try {
      await navigate(`${base}/`, {
        reducedMotion: 'reduce',
        initScript: 'try { localStorage.clear(); } catch (e) {}',
      });
      const pt = await evalJs(`() => {
        const r = document.querySelector('h2.ds-heading').getBoundingClientRect();
        return { x: r.left + 16, y: r.top + 8 };
      }`);
      await client.send('Input.dispatchMouseEvent', { type: 'mousePressed', x: pt.x, y: pt.y, button: 'left', clickCount: 1 });
      await client.send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: pt.x, y: pt.y, button: 'left', clickCount: 1 });
      await evalJs(`() => new Promise((r) => setTimeout(r, 200))`);

      const reducedHost = await evalJs(`() => Boolean(document.querySelector('.ds-fx-host'))`);
      expect(reducedHost).toBe(false);
      expect(requestsReduced.some((u) => u.includes('ba-click-fx'))).toBe(false);
    } finally {
      offReq1();
    }

    // 正常动效先触发挂载，再通过外观设置关闭开关后应立即清理宿主与画布
    await navigate(`${base}/`, {
      reducedMotion: 'no-preference',
      initScript: 'try { localStorage.clear(); } catch (e) {}',
    });
    const pt = await evalJs(`() => {
      const r = document.querySelector('h2.ds-heading').getBoundingClientRect();
      return { x: r.left + 16, y: r.top + 8 };
    }`);
    await client.send('Input.dispatchMouseEvent', { type: 'mousePressed', x: pt.x, y: pt.y, button: 'left', clickCount: 1 });
    await client.send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: pt.x, y: pt.y, button: 'left', clickCount: 1 });
    await evalJs(`async () => {
      for (let i = 0; i < 40; i++) {
        if (document.querySelector('.ds-fx-host canvas')) return true;
        await new Promise((r) => setTimeout(r, 50));
      }
      return false;
    }`);

    const afterDisable = await evalJs(`() => {
      document.querySelector('[data-appearance-open]')?.click();
      document.querySelector('[data-click-fx-switch]')?.click();
      return {
        stored: localStorage.getItem('ba-click-fx'),
        hasHost: Boolean(document.querySelector('.ds-fx-host')),
      };
    }`);
    expect(afterDisable.stored).toBe('off');
    expect(afterDisable.hasHost).toBe(false);
  });
});
