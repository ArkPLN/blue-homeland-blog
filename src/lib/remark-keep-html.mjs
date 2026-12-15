/**
 * 将 Markdown 图片节点转成普通 HTML，绕过 Astro 对本地图片路径的解析与校验。
 * 统一加 loading="lazy" decoding="async"；空 alt 只警告不断构建。
 */
function docNameOf(file) {
  try {
    const raw = file?.history?.[0] ?? file?.path ?? '';
    if (!raw) return '<unknown>';
    return String(raw).split(/[\\/]/).pop() ?? '<unknown>';
  } catch {
    return '<unknown>';
  }
}

export function remarkKeepImageAsHtml() {
  return (tree, file) => {
    const docName = docNameOf(file);
    const walk = (node) => {
      if (!node || !node.children) return;
      for (const child of node.children) {
        if (child.type === 'image') {
          const alt = String(child.alt ?? '').replace(/"/g, '&quot;');
          const src = String(child.url ?? '');
          if (!alt) {
            console.warn(`[remark-keep-html] 空 alt: ${docName} 图片 ${src}`);
          }
          const title = child.title ? ` title="${String(child.title).replace(/"/g, '&quot;')}"` : '';
          const dims = child.data?.imageDimensions;
          const sizeAttrs =
            dims && typeof dims.width === 'number' && typeof dims.height === 'number'
              ? ` width="${dims.width}" height="${dims.height}"`
              : '';
          child.type = 'html';
          child.value = `<img src="${src}" alt="${alt}"${sizeAttrs} loading="lazy" decoding="async"${title} />`;
          delete child.url;
          delete child.alt;
          delete child.title;
          if (child.data?.imageDimensions) {
            delete child.data.imageDimensions;
          }
        }
        walk(child);
      }
    };

    walk(tree);
  };
}
