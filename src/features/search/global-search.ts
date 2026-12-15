import { MIN_QUERY_LENGTH, searchPosts, type SearchResultItem } from '../../lib/client-search';
import { createDialogController } from '../overlays/dialog-controller';

function initGlobalSearch(): void {
  const root = document.querySelector('[data-global-search-root]');
  if (!(root instanceof HTMLElement)) {
    throw new Error('Search root failed to initialize.');
  }

  const endpoint = root.dataset.searchEndpoint ?? '/search-index.json';
  const openButton = root.querySelector('[data-search-open]');
  const dialog = root.querySelector('[data-search-dialog]');
  const closeButton = root.querySelector('[data-search-close]');
  const input = root.querySelector('[data-search-input]');
  const body = root.querySelector('[data-search-body]');
  const liveStatus = root.querySelector('[data-search-live]');
  const idleState = root.querySelector('[data-search-idle]');
  const loadingState = root.querySelector('[data-search-loading]');
  const emptyState = root.querySelector('[data-search-empty]');
  const resultsWrap = root.querySelector('[data-search-results-wrap]');
  const resultsContainer = root.querySelector('[data-search-results]');
  const meta = root.querySelector('[data-search-meta]');

  if (
    !(openButton instanceof HTMLButtonElement) ||
    !(dialog instanceof HTMLDialogElement) ||
    !(closeButton instanceof HTMLButtonElement) ||
    !(input instanceof HTMLInputElement) ||
    !(body instanceof HTMLElement) ||
    !(liveStatus instanceof HTMLElement) ||
    !(idleState instanceof HTMLElement) ||
    !(loadingState instanceof HTMLElement) ||
    !(emptyState instanceof HTMLElement) ||
    !(resultsWrap instanceof HTMLElement) ||
    !(resultsContainer instanceof HTMLElement) ||
    !(meta instanceof HTMLParagraphElement)
  ) {
    throw new Error('Search UI failed to initialize.');
  }

  let activeQuery = '';
  let debounceTimer = 0;
  let lastResults: SearchResultItem[] = [];

  const controller = createDialogController({
    dialog,
    initialFocus: input,
    onOpen: () => {
      void runSearch(input.value);
    },
  });

  function setBusy(busy: boolean) {
    const value = String(busy);
    body.setAttribute('aria-busy', value);
    input.setAttribute('aria-busy', value);
  }

  function setState(state: 'idle' | 'loading' | 'empty' | 'results') {
    idleState.classList.toggle('hidden', state !== 'idle');
    loadingState.classList.toggle('hidden', state !== 'loading');
    emptyState.classList.toggle('hidden', state !== 'empty');
    resultsWrap.classList.toggle('hidden', state !== 'results');
    setBusy(state === 'loading');
  }

  function createBadge(label: 'title' | 'body'): HTMLSpanElement {
    const badge = document.createElement('span');
    badge.className = 'ds-search-result__badge';
    badge.textContent = label === 'title' ? '标题命中' : '正文命中';
    badge.classList.add(
      label === 'title' ? 'ds-search-result__badge--title' : 'ds-search-result__badge--body',
    );
    return badge;
  }

  function renderResults(results: SearchResultItem[], query: string) {
    lastResults = results;
    resultsContainer.innerHTML = '';
    const summary = `关键词 “${query}” 找到 ${results.length} 条结果`;
    meta.textContent = summary;
    liveStatus.textContent = summary;

    results.forEach((item, index) => {
      const link = document.createElement('a');
      link.href = item.url;
      link.className = 'ds-search-result';
      link.style.setProperty('--stagger', `${index * 55}ms`);

      const topRow = document.createElement('div');
      topRow.className = 'flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between';

      const textWrap = document.createElement('div');
      textWrap.className = 'min-w-0 flex-1';

      const title = document.createElement('h3');
      title.className = 'ds-search-result__title break-words text-card font-bold';
      title.textContent = item.title;

      const excerpt = document.createElement('p');
      excerpt.className = 'ds-search-result__excerpt mt-3 break-words text-small';
      excerpt.textContent = item.excerpt;

      textWrap.append(title, excerpt);

      const metaWrap = document.createElement('div');
      metaWrap.className = 'flex flex-wrap items-center gap-2 text-meta sm:justify-end';
      if (item.date) {
        const date = document.createElement('span');
        date.className = 'ds-search-result__date';
        date.textContent = item.date;
        metaWrap.appendChild(date);
      }
      for (const field of item.matchedFields) {
        metaWrap.appendChild(createBadge(field));
      }

      topRow.append(textWrap, metaWrap);
      link.appendChild(topRow);
      link.addEventListener('click', () => controller.close());
      resultsContainer.appendChild(link);
    });
  }

  async function runSearch(query: string) {
    const trimmed = query.trim();
    activeQuery = trimmed;

    if (trimmed.length < MIN_QUERY_LENGTH) {
      lastResults = [];
      setState('idle');
      resultsContainer.innerHTML = '';
      meta.textContent = '';
      liveStatus.textContent = '输入至少 2 个字符开始搜索';
      return;
    }

    setState('loading');
    liveStatus.textContent = '正在构建搜索索引';

    try {
      const results = await searchPosts(trimmed, {
        endpoint,
        limit: 8,
      });

      if (activeQuery !== trimmed) {
        return;
      }

      if (results.length === 0) {
        lastResults = [];
        setState('empty');
        resultsContainer.innerHTML = '';
        meta.textContent = '';
        liveStatus.textContent = '没有找到匹配结果';
        return;
      }

      setState('results');
      renderResults(results, trimmed);
    } catch (error) {
      console.error(error);
      lastResults = [];
      setState('empty');
      resultsContainer.innerHTML = '';
      meta.textContent = '';
      liveStatus.textContent = '搜索索引加载失败，请稍后重试。';
    }
  }

  openButton.addEventListener('click', () => controller.open(openButton));
  closeButton.addEventListener('click', () => controller.close());

  input.addEventListener('input', () => {
    window.clearTimeout(debounceTimer);
    debounceTimer = window.setTimeout(() => {
      void runSearch(input.value);
    }, 160);
  });

  input.addEventListener('keydown', (event) => {
    if (event.key === 'Enter' && lastResults[0]) {
      window.location.href = lastResults[0].url;
    }
  });

  document.addEventListener('keydown', (event) => {
    const target = event.target;
    const isTypingTarget =
      target instanceof HTMLInputElement ||
      target instanceof HTMLTextAreaElement ||
      (target instanceof HTMLElement && target.isContentEditable);

    if (
      (event.key === 'k' && (event.ctrlKey || event.metaKey)) ||
      (!isTypingTarget && event.key === '/')
    ) {
      event.preventDefault();
      if (controller.isOpen()) {
        controller.close();
      } else {
        controller.open(openButton);
      }
    }
  });
}

initGlobalSearch();
