// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  initGiscusComments,
  loadGiscusThemeValue,
  resolveGiscusThemeUrl,
} from '../src/scripts/giscus-init';

function mountCommentsMarkup(): HTMLElement {
  document.body.innerHTML = `
    <section class="ds-comments" data-giscus-comments>
      <giscus-widget id="giscus-comments-widget" theme="light"></giscus-widget>
    </section>
  `;
  return document.querySelector('giscus-widget') as HTMLElement;
}

describe('resolveGiscusThemeUrl & loadGiscusThemeValue', () => {
  it('HTTPS 环境直接返回同源自定义 CSS URL', () => {
    expect(
      resolveGiscusThemeUrl(false, {
        protocol: 'https:',
        hostname: 'arkpln.netlify.app',
        origin: 'https://arkpln.netlify.app',
      }),
    ).toBe('https://arkpln.netlify.app/giscus/light.css');

    expect(
      resolveGiscusThemeUrl(true, {
        protocol: 'https:',
        hostname: 'arkpln.netlify.app',
        origin: 'https://arkpln.netlify.app',
      }),
    ).toBe('https://arkpln.netlify.app/giscus/dark.css');
  });

  it('非 HTTPS 本地环境通过同源 fetch 转为 data URI，失败时回退内置主题', async () => {
    const fetchOk = vi.fn(
      async () =>
        new Response('main { --color-canvas-default: #ffffff; }', {
          status: 200,
        }),
    ) as unknown as typeof fetch;

    const dataUri = await loadGiscusThemeValue(
      false,
      {
        protocol: 'http:',
        hostname: 'localhost',
        origin: 'http://localhost:4321',
      },
      fetchOk,
    );
    expect(dataUri.startsWith('data:text/css;base64,')).toBe(true);
    expect(fetchOk).toHaveBeenCalledWith('http://localhost:4321/giscus/light.css');

    const fetchFail = vi.fn(async () => {
      throw new Error('network');
    }) as unknown as typeof fetch;

    const fallback = await loadGiscusThemeValue(
      true,
      {
        protocol: 'http:',
        hostname: 'localhost',
        origin: 'http://localhost:4321',
      },
      fetchFail,
    );
    expect(fallback).toBe('dark');
  });
});

describe('initGiscusComments', () => {
  const originalIO = globalThis.IntersectionObserver;

  beforeEach(() => {
    document.body.innerHTML = '';
    document.documentElement.className = '';
  });

  afterEach(() => {
    globalThis.IntersectionObserver = originalIO;
    vi.restoreAllMocks();
  });

  it('初始化主题并仅在接近视口时按需加载 giscus，且响应 .dark 切换', async () => {
    document.documentElement.classList.add('dark');
    const widget = mountCommentsMarkup();
    const loadWidget = vi.fn(async () => ({}));

    let triggerIntersect: ((entries: Array<{ isIntersecting: boolean }>) => void) | null = null;
    const disconnectMock = vi.fn();

    globalThis.IntersectionObserver = vi.fn(function MockIO(
      cb: (entries: Array<{ isIntersecting: boolean }>) => void,
    ) {
      triggerIntersect = cb;
      return {
        observe: vi.fn(),
        disconnect: disconnectMock,
        unobserve: vi.fn(),
        takeRecords: vi.fn(() => []),
        root: null,
        rootMargin: '240px 0px',
        thresholds: [0],
      };
    }) as unknown as typeof IntersectionObserver;

    const cleanup = initGiscusComments({
      locationObj: {
        protocol: 'https:',
        hostname: 'arkpln.netlify.app',
        origin: 'https://arkpln.netlify.app',
      },
      loadWidget,
    });

    await vi.waitFor(() => {
      expect(widget.getAttribute('theme')).toBe('https://arkpln.netlify.app/giscus/dark.css');
    });
    expect(loadWidget).not.toHaveBeenCalled();

    // 切换为浅色主题：MutationObserver 应同步更新 widget 的 theme 属性
    document.documentElement.classList.remove('dark');
    await vi.waitFor(() => {
      expect(widget.getAttribute('theme')).toBe('https://arkpln.netlify.app/giscus/light.css');
    });

    // 尚未进入视口时不触发加载
    triggerIntersect?.([{ isIntersecting: false }]);
    expect(loadWidget).not.toHaveBeenCalled();

    // 进入视口后触发按需加载，并断开 IntersectionObserver
    triggerIntersect?.([{ isIntersecting: true }]);
    await vi.waitFor(() => {
      expect(loadWidget).toHaveBeenCalledTimes(1);
    });
    expect(disconnectMock).toHaveBeenCalledTimes(1);

    cleanup();
  });
});
