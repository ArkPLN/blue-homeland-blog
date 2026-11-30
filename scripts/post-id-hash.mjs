/**
 * 文章数字 id 的稳定 hash 生成，与 `scripts/backfill-post-ids.mjs` 共享。
 * 输入固定用 slug（文件名派生值），标题、日期等易变字段不用。
 */

export function cyrb53(str, seed = 0) {
  let h1 = 0xdeadbeef ^ seed;
  let h2 = 0x41c6ce57 ^ seed;
  for (let i = 0; i < str.length; i++) {
    const ch = str.charCodeAt(i);
    h1 = Math.imul(h1 ^ ch, 2654435761);
    h2 = Math.imul(h2 ^ ch, 1597334677);
  }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  return 4294967296 * (2097151 & h2) + (h1 >>> 0);
}

/**
 * 与 `src/content.config.ts` 的 generateId 保持一致：
 * 取文件名 → 去 .md → decodeURIComponent → % 替换为 -。
 */
export function slugFromFileName(fileName) {
  let name = fileName.replace(/\.md$/i, '');
  try {
    name = decodeURIComponent(name);
  } catch {
    // 已是解码形式，保持原样
  }
  return name.replace(/%/g, '-');
}

const MIN_ID = 100000000;
const MAX_ID = 999999999;

/**
 * 由 slug 生成 9 位十进制 id（无前导零）。
 * `used` 为全量已占用 id 集合，冲突时 seed 递增重算直至唯一。
 */
export function generatePostId(slug, used = new Set(), seed = 0) {
  let current = seed;
  while (true) {
    const id = MIN_ID + (cyrb53(slug, current) % (MAX_ID - MIN_ID + 1));
    if (!used.has(id)) return { id, seed: current };
    current += 1;
  }
}
