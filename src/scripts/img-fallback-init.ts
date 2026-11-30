/**
 * 文章正文图片加载失败兜底（与 `mermaid-init.ts` 同模式的客户端脚本）。
 * 监听范围限定 `.markdown-content img`，不碰头像与背景图；
 * `error` 事件不冒泡，用捕获阶段监听，并首屏扫描已缓存失败的图片。
 * 失败图替换为占位块（样式见 `index.css` 的 `.img-fallback`，仅复用现有 token），
 * 保留原 alt 文本，无 alt 时显示通用提示。
 */

const FALLBACK_TEXT = '图片加载失败';

function toFallback(img: HTMLImageElement): void {
  if (img.dataset.imgFallbackApplied === 'true') return;
  img.dataset.imgFallbackApplied = 'true';
  const alt = img.getAttribute('alt')?.trim() || FALLBACK_TEXT;
  const holder = document.createElement('div');
  holder.className = 'img-fallback';
  holder.setAttribute('role', 'img');
  holder.setAttribute('aria-label', alt);
  const label = document.createElement('span');
  label.textContent = alt;
  holder.appendChild(label);
  const width = img.getAttribute('width');
  if (width) holder.style.maxWidth = /^\d+$/.test(width) ? `${width}px` : width;
  img.replaceWith(holder);
}

function isFailed(img: HTMLImageElement): boolean {
  return img.complete && img.naturalWidth === 0;
}

export function scanImageFallbacks(root: ParentNode = document): void {
  root
    .querySelectorAll<HTMLImageElement>('.markdown-content img')
    .forEach((img) => {
      if (isFailed(img)) toFallback(img);
    });
}

export function initImageFallback(): void {
  document.addEventListener(
    'error',
    (event) => {
      const target = event.target;
      if (
        target instanceof HTMLImageElement &&
        target.closest('.markdown-content')
      ) {
        toFallback(target);
      }
    },
    true,
  );
  scanImageFallbacks(document);
}

if (typeof document !== 'undefined') {
  initImageFallback();
}
