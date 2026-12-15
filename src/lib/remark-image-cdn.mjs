/**
 * 把 Markdown 中的相对图片路径改写为 CDN 绝对路径。
 *
 * 约定：文章 Markdown 里用相对于 `public/images/` 的路径引用本地图片，
 * 例如 `![](./trae-work-reimburse/01-pain-point.webp)` 或 `![](trae-work-reimburse/01-pain-point.webp)`，
 * 对应源图统一放在 `public/images/<相对路径>`，与 Netlify Image CDN 的源图 `/images/<相对路径>` 一一对应。
 *
 * 构建产物恒输出 `/cdn-img/<相对路径>`，
 * 经 netlify.toml 重写到 `/.netlify/images?url=/images/<相对路径>&w=1280&q=80`，走 Netlify Image CDN。
 * 本机 `astro dev` 下的 `/cdn-img/*` 请求由开发期集成中间件回退到 `public/images` 同路径源图。
 *
 * 远程 URL（http(s)://）、`data:`、`mailto:` 以及已写死的绝对路径（以 `/` 开头）保持原样，
 * 交由后续 remarkKeepImageAsHtml 处理为 `<img>`。
 *
 * 本地相对路径同时校验 `public/images/` 下源图是否存在；缺失只警告不断构建
 * （作者可能先提交文字后补图），文件名取自当前处理的 Markdown 文件。
 *
 * 必须排在 remarkKeepImageAsHtml 之前：本插件改写 image 节点的 url，
 * remarkKeepImageAsHtml 再把改写后的 url 原样写入 `<img src>`。
 */
import fs from 'node:fs';
import path from 'node:path';
import { readLocalImageDimensions, resolvePublicImagePath } from './local-image-dimensions.mjs';

function docNameOf(file) {
  try {
    const raw = file?.history?.[0] ?? file?.path ?? '';
    if (!raw) return '<unknown>';
    return path.basename(String(raw));
  } catch {
    return '<unknown>';
  }
}

function publicImageExists(rest) {
  const target = resolvePublicImagePath(rest);
  if (!target) return false;
  try {
    return fs.statSync(target).isFile();
  } catch {
    return false;
  }
}
function isRemoteOrSpecial(src) {
  return (
    /^(https?:)?\/\//.test(src) ||
    src.startsWith('data:') ||
    src.startsWith('mailto:') ||
    src.startsWith('/')
  );
}

export function remarkImageCdn() {
  return function (tree, file) {
    const prefix = '/cdn-img';
    const docName = docNameOf(file);
    const walk = (node) => {
      if (!node || !node.children) return;
      for (const child of node.children) {
        if (child.type === 'image' && child.url) {
          const src = String(child.url);
          if (isRemoteOrSpecial(src)) {
            walk(child);
            continue;
          }
          // 相对路径：去掉前导 ./ ./ / 等前缀，拼到 /images 或 /cdn-img 下
          // Keystatic 等编辑器会对中文文件名做百分号编码，先解码再查源图与输出地址。
          const rest = decodeURIComponent(src.replace(/^\.?\/+/, ''));
          if (!rest) {
            walk(child);
            continue;
          }
          if (!publicImageExists(rest)) {
            console.warn(
              `[remark-image-cdn] 缺失源图: ${docName} 引用 ${src}，public/images/${rest} 不存在`,
            );
          } else {
            const dimensions = readLocalImageDimensions(rest);
            if (dimensions) {
              child.data = { ...(child.data ?? {}), imageDimensions: dimensions };
            }
          }
          child.url = `${prefix}/${rest}`;
        }
        walk(child);
      }
    };
    walk(tree);
  };
}
