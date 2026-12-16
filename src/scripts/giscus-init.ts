export type GiscusThemeMode = 'light' | 'dark';

export interface GiscusInitOptions {
  root?: ParentNode;
  docElement?: HTMLElement;
  locationObj?: Pick<Location, 'protocol' | 'hostname' | 'origin'>;
  loadWidget?: () => Promise<unknown>;
  fetchImpl?: typeof fetch;
}

function encodeCssDataUri(css: string): string {
  const bytes = new TextEncoder().encode(css);
  let binary = '';
  for (const byte of bytes) {
    binary += String.fromCharCode(byte);
  }
  return `data:text/css;base64,${btoa(binary)}`;
}

/**
 * 解析主题 URL：
 * - HTTPS 生产环境直接返回同源自定义 CSS URL；
 * - 非 HTTPS 本地开发环境（如 http://localhost:4321）由 Chrome Local Network Access 策略限制
 *   公网 https://giscus.app iframe 拉取本地资源，因此返回 null 走同源拉取转 data URI 路径。
 */
export function resolveGiscusThemeUrl(
  isDark: boolean,
  locationObj: Pick<Location, 'protocol' | 'hostname' | 'origin'> = window.location,
): string | null {
  const mode: GiscusThemeMode = isDark ? 'dark' : 'light';
  if (locationObj.protocol === 'https:') {
    return `${locationObj.origin}/giscus/${mode}.css`;
  }
  return null;
}

/**
 * 兼容本地非 HTTPS 开发的同步/异步主题解析器：
 * HTTPS 直接使用 `${origin}/giscus/${mode}.css`；
 * 非 HTTPS 环境下从同源 `/giscus/${mode}.css` 拉取并编码为 `data:text/css;base64,...`，
 * 失败时安全回退为 giscus 内置 `'light'` / `'dark'`。
 */
export async function loadGiscusThemeValue(
  isDark: boolean,
  locationObj: Pick<Location, 'protocol' | 'hostname' | 'origin'> = window.location,
  fetchImpl: typeof fetch = fetch,
  cache: Partial<Record<GiscusThemeMode, string>> = {},
): Promise<string> {
  const directUrl = resolveGiscusThemeUrl(isDark, locationObj);
  if (directUrl) return directUrl;

  const mode: GiscusThemeMode = isDark ? 'dark' : 'light';
  if (cache[mode]) return cache[mode]!;

  try {
    const res = await fetchImpl(`${locationObj.origin}/giscus/${mode}.css`);
    if (!res.ok) return mode;
    const css = (await res.text()).replace(/\s+/g, ' ').trim();
    if (!css) return mode;
    const dataUri = encodeCssDataUri(css);
    cache[mode] = dataUri;
    return dataUri;
  } catch {
    return mode;
  }
}

/**
 * 初始化文章页 giscus Web Component：
 * 1. 按需通过 IntersectionObserver 动态导入 `giscus`（不进入首屏初始 JS）
 * 2. 监听根元素 `.dark` 类切换，实时更新 `<giscus-widget>` 的 `theme` 属性
 */
export function initGiscusComments(options: GiscusInitOptions = {}): () => void {
  const root = options.root ?? document;
  const docElement = options.docElement ?? document.documentElement;
  const locationObj = options.locationObj ?? window.location;
  const loadWidget = options.loadWidget ?? (() => import('giscus'));
  const fetchImpl = options.fetchImpl ?? (typeof fetch === 'function' ? fetch.bind(globalThis) : undefined);

  const container = root.querySelector<HTMLElement>('[data-giscus-comments]');
  const widget = container?.querySelector<HTMLElement>('giscus-widget') ?? null;

  if (!container || !widget || container.dataset.initialized === 'true') {
    return () => {};
  }

  container.dataset.initialized = 'true';
  const themeCache: Partial<Record<GiscusThemeMode, string>> = {};
  let syncToken = 0;

  const syncTheme = async (): Promise<void> => {
    const token = ++syncToken;
    const isDark = docElement.classList.contains('dark');
    const directUrl = resolveGiscusThemeUrl(isDark, locationObj);
    const nextTheme =
      directUrl ??
      (fetchImpl
        ? await loadGiscusThemeValue(isDark, locationObj, fetchImpl, themeCache)
        : isDark
          ? 'dark'
          : 'light');

    if (token !== syncToken) return;
    if (widget.getAttribute('theme') !== nextTheme) {
      widget.setAttribute('theme', nextTheme);
    }
  };

  let widgetLoaded = false;
  const activateWidget = async () => {
    if (widgetLoaded) return;
    widgetLoaded = true;
    await syncTheme();
    void loadWidget();
  };

  void syncTheme();

  let intersectionObserver: IntersectionObserver | null = null;
  if (typeof IntersectionObserver !== 'undefined') {
    intersectionObserver = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          intersectionObserver?.disconnect();
          intersectionObserver = null;
          void activateWidget();
        }
      },
      { rootMargin: '240px 0px' },
    );
    intersectionObserver.observe(container);
  } else {
    void activateWidget();
  }

  const mutationObserver = new MutationObserver(() => {
    void syncTheme();
  });
  mutationObserver.observe(docElement, {
    attributes: true,
    attributeFilter: ['class'],
  });

  return () => {
    intersectionObserver?.disconnect();
    mutationObserver.disconnect();
  };
}

if (typeof document !== 'undefined') {
  initGiscusComments();
}
