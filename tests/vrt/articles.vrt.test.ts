import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { startStaticServer } from '../e2e/helpers/static-server.mjs';
import { captureScenario, launchChrome } from './helpers/chrome.mjs';
import { decodePng, mismatchRatio } from './helpers/png-compare.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const DIST = path.resolve(HERE, '..', '..', 'dist');
const BASELINES = path.join(HERE, '__screenshots__');
const UPDATE = process.env.VRT_UPDATE === '1';
const RATIO_THRESHOLD = 0.02;

const DYNAMIC_MASKS = ['.ds-meta-chip', '.ds-card-meta', '[data-summary-status]', '[data-summary-content]'];

const SCENARIOS = [
  {
    name: 'home-desktop-light',
    url: '/',
    theme: 'light',
    viewport: { width: 1280, height: 800, deviceScaleFactor: 1, mobile: false },
  },
  {
    name: 'article-desktop-light',
    url: '/posts/%E5%A6%82%E4%BD%95%E8%AE%BE%E8%AE%A1%E4%B8%80%E4%B8%AA%E5%8F%AF%E9%9D%A0%E7%9A%84Redis%E7%BC%93%E5%AD%98%E7%B3%BB%E7%BB%9F%E2%80%94%E2%80%94%E5%BC%80%E5%8F%91%E7%BC%93%E5%AD%98%E7%B3%BB%E7%BB%9F%E7%9A%84%E5%BF%83%E5%BE%97/',
    theme: 'light',
    viewport: { width: 1280, height: 800, deviceScaleFactor: 1, mobile: false },
  },
  {
    name: 'home-desktop-dark',
    url: '/',
    theme: 'dark',
    viewport: { width: 1280, height: 800, deviceScaleFactor: 1, mobile: false },
  },
  {
    name: 'home-mobile-light',
    url: '/',
    theme: 'light',
    viewport: { width: 390, height: 844, deviceScaleFactor: 1, mobile: true },
  },
  {
    name: 'dialog-search',
    url: '/',
    theme: 'light',
    viewport: { width: 1280, height: 800, deviceScaleFactor: 1, mobile: false },
    beforeCapture: () => {
      document.querySelector('[data-search-open]')?.click();
      return new Promise((r) => setTimeout(r, 80));
    },
  },
  {
    name: 'dialog-appearance',
    url: '/',
    theme: 'light',
    viewport: { width: 1280, height: 800, deviceScaleFactor: 1, mobile: false },
    beforeCapture: () => {
      document.querySelector('[data-appearance-open]')?.click();
      return new Promise((r) => setTimeout(r, 80));
    },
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

describe('vrt: 关键视觉面与背景动画计算样式', () => {
  for (const scenario of SCENARIOS) {
    it(`${scenario.name} 与基线一致`, async () => {
      const shot = await captureScenario(client, `${base}${scenario.url}`, {
        viewport: scenario.viewport,
        theme: scenario.theme,
        reducedMotion: 'reduce',
        selector: scenario.selector ?? null,
        maskSelectors: DYNAMIC_MASKS,
        beforeCapture: scenario.beforeCapture ?? null,
      });
      const file = path.join(BASELINES, `${scenario.name}.png`);
      if (UPDATE) {
        fs.writeFileSync(file, shot);
      }
      expect(fs.existsSync(file), `基线缺失: ${file}（用 VRT_UPDATE=1 生成后评审提交）`).toBe(true);
      const ratio = mismatchRatio(decodePng(shot), decodePng(fs.readFileSync(file)));
      expect(ratio).toBeLessThanOrEqual(RATIO_THRESHOLD);
    }, 60000);
  }

  it('背景两层纹理维持 1.25s 反相呼吸与 screen 混合模式', async () => {
    await client.send('Page.enable');
    await client.send('Emulation.setDeviceMetricsOverride', {
      width: 1280,
      height: 800,
      deviceScaleFactor: 1,
      mobile: false,
    });
    await client.send('Emulation.setEmulatedMedia', {
      features: [
        { name: 'prefers-reduced-motion', value: 'no-preference' },
        { name: 'prefers-color-scheme', value: 'light' },
      ],
    });
    const loadFired = client.waitForEvent('Page.loadEventFired');
    await client.send('Page.navigate', { url: `${base}/` });
    await loadFired;

    const styles = await client.send('Runtime.evaluate', {
      expression: `(() => {
        const el = document.querySelector('.ds-shell-backdrop');
        const before = getComputedStyle(el, '::before');
        const after = getComputedStyle(el, '::after');
        return {
          contain: getComputedStyle(el).contain,
          beforeDuration: before.animationDuration,
          beforeBlend: before.mixBlendMode,
          afterDuration: after.animationDuration,
          afterDirection: after.animationDirection,
          afterBlend: after.mixBlendMode,
        };
      })()`,
      returnByValue: true,
    });

    expect(styles.result.value).toEqual({
      contain: 'strict',
      beforeDuration: '1.25s',
      beforeBlend: 'screen',
      afterDuration: '1.25s',
      afterDirection: 'alternate-reverse',
      afterBlend: 'screen',
    });
  });
});
