// @vitest-environment jsdom
import { beforeEach, describe, expect, it } from 'vitest';
import { initImageFallback, scanImageFallbacks } from '../src/scripts/img-fallback-init';

function addArticleImage(attrs: Record<string, string> = {}): HTMLImageElement {
  document.body.innerHTML =
    '<article class="markdown-content"><img id="probe"></article><img id="outside">';
  const img = document.getElementById('probe') as HTMLImageElement;
  for (const [key, value] of Object.entries(attrs)) {
    img.setAttribute(key, value);
  }
  return img;
}

beforeEach(() => {
  document.body.innerHTML = '';
});

describe('scanImageFallbacks', () => {
  it('失败图替换为含 alt 文本的占位块', () => {
    const img = addArticleImage({ alt: '示意图', src: 'https://example.com/missing.png' });
    Object.defineProperty(img, 'complete', { value: true, configurable: true });
    Object.defineProperty(img, 'naturalWidth', { value: 0, configurable: true });
    scanImageFallbacks(document);
    const holder = document.querySelector('.markdown-content .img-fallback');
    expect(holder?.textContent).toBe('示意图');
    expect(holder?.getAttribute('role')).toBe('img');
    expect(document.getElementById('probe')).toBeNull();
  });

  it('无 alt 时显示通用提示', () => {
    const img = addArticleImage({ src: 'https://example.com/missing.png' });
    Object.defineProperty(img, 'complete', { value: true, configurable: true });
    Object.defineProperty(img, 'naturalWidth', { value: 0, configurable: true });
    scanImageFallbacks(document);
    expect(document.querySelector('.img-fallback')?.textContent).toBe('图片加载失败');
  });

  it('正常图与正文外图片不受影响', () => {
    const img = addArticleImage({ alt: '正常图', src: 'https://example.com/ok.png' });
    Object.defineProperty(img, 'complete', { value: true, configurable: true });
    Object.defineProperty(img, 'naturalWidth', { value: 120, configurable: true });
    scanImageFallbacks(document);
    expect(document.getElementById('probe')).not.toBeNull();
    expect(document.querySelector('.img-fallback')).toBeNull();
  });
});

describe('initImageFallback', () => {
  it('捕获阶段 error 事件触发替换', () => {
    const img = addArticleImage({ alt: '延迟失败', src: 'https://example.com/late.png' });
    initImageFallback();
    img.dispatchEvent(new Event('error'));
    expect(document.querySelector('.img-fallback')?.textContent).toBe('延迟失败');
  });
});
