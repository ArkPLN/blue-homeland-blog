export const COPY_BASELINE_ROUTES = [
  '/',
  '/category/frontend/',
  '/tag/ai/',
  '/posts/Nextjs%E5%AD%A6%E4%B9%A0%E7%AC%94%E8%AE%B0/',
  '/about/',
  '/music/',
];

const EXCLUDED_CAPTURE_SELECTORS = [
  'script',
  'style',
  'noscript',
  'svg',
  'template',
  '[data-theme-toggle]',
  '[data-summary-button]',
  '[data-summary-status]',
  '[data-summary-content]',
  '[data-search-overlay]',
  'dialog:not([open])',
  '[aria-hidden="true"]',
  '[hidden]',
  '#audio-status',
  '#lyric-live',
  '#track-title',
  '#track-meta',
  '#audio-note',
  '.stage-loading',
  '.stage-status',
];

const EXCLUDED_DOM_SELECTORS = [
  'script',
  'style',
  'noscript',
  'svg',
  'template',
  '[data-theme-toggle]',
  '[data-summary-button]',
  '[data-summary-status]',
  '[data-summary-content]',
  '[data-search-overlay]',
  'dialog:not([open])',
];

/**
 * 通过已打开的 Chrome CDP 客户端在真实渲染 DOM 中采集路由可见文案、可访问名称与图片替代文本。
 */
export async function extractRouteCopy(client, url) {
  await client.send('Page.enable');
  const loadFired = client.waitForEvent('Page.loadEventFired');
  await client.send('Page.navigate', { url });
  await loadFired;
  await client.send('Runtime.evaluate', {
    expression: `new Promise((resolve) => {
      if (document.fonts && document.fonts.ready) {
        document.fonts.ready.then(() => resolve(1));
      } else {
        resolve(0);
      }
    })`,
    awaitPromise: true,
  });

  const excludedCaptureSelector = EXCLUDED_CAPTURE_SELECTORS.join(', ');
  const excludedDomSelector = EXCLUDED_DOM_SELECTORS.join(', ');
  const { result } = await client.send('Runtime.evaluate', {
    expression: `(() => {
      const normalize = (value) => String(value || '').replace(/\\s+/g, ' ').trim();
      const isExcludedCapture = (el) => Boolean(el && el.closest(${JSON.stringify(excludedCaptureSelector)}));
      const isVisible = (el) => {
        if (!el || el.nodeType !== 1) return false;
        if (isExcludedCapture(el)) return false;
        const style = getComputedStyle(el);
        if (style.display === 'none' || style.visibility === 'hidden') return false;
        return true;
      };

      const visibleTextsSet = new Set();
      const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
      let node;
      while ((node = walker.nextNode())) {
        const parent = node.parentElement;
        if (!parent || !isVisible(parent)) continue;
        let cur = parent;
        let hiddenAncestor = false;
        while (cur && cur !== document.body) {
          const st = getComputedStyle(cur);
          if (st.display === 'none' || st.visibility === 'hidden') {
            hiddenAncestor = true;
            break;
          }
          cur = cur.parentElement;
        }
        if (hiddenAncestor) continue;
        const text = normalize(node.nodeValue);
        if (text) visibleTextsSet.add(text);
      }

      // 构建用于跨阶段存在性校验的完整归一化文本池（保留未打开的原生 <details> 内已有文案）
      const domClone = document.body.cloneNode(true);
      domClone.querySelectorAll(${JSON.stringify(excludedDomSelector)}).forEach((el) => el.remove());
      const fullNormalizedText = normalize(domClone.textContent || '');

      const accessibleNames = Array.from(
        new Set(
          Array.from(document.querySelectorAll('a, button, input, nav, [aria-label]'))
            .filter((el) => isVisible(el))
            .map((el) => normalize(el.getAttribute('aria-label')))
            .filter(Boolean)
        )
      );

      const imageAlts = Array.from(
        new Set(
          Array.from(document.querySelectorAll('img'))
            .filter((el) => isVisible(el))
            .map((el) => normalize(el.getAttribute('alt')))
            .filter(Boolean)
        )
      );

      return {
        visibleTexts: Array.from(visibleTextsSet),
        fullNormalizedText,
        accessibleNames,
        imageAlts,
      };
    })()`,
    returnByValue: true,
  });

  return result.value;
}
