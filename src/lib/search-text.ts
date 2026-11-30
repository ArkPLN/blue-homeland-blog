import { unified } from 'unified';
import remarkParse from 'remark-parse';

type MdastNode = {
  type: string;
  value?: unknown;
  children?: MdastNode[];
};

/**
 * 复用 scripts/count-words.mjs 的 remarkParse + walk 模式：
 * 只取 text 节点，代码块/行内代码/图片/原始 HTML 不入索引。
 * 本模块无运行时框架依赖，可被 vitest 直接导入测试。
 */
function extractProseText(markdown: string): string {
  const tree = unified().use(remarkParse).parse(markdown) as unknown as MdastNode;
  const parts: string[] = [];

  const walk = (node: MdastNode): void => {
    switch (node.type) {
      case 'code':
      case 'inlineCode':
      case 'image':
      case 'html':
        return;
      case 'text':
        parts.push(String(node.value ?? ''));
        return;
      default:
        for (const child of node.children ?? []) walk(child);
    }
  };
  walk(tree);

  return parts.join(' ');
}

export function sanitizeMarkdownForSearch(markdown: string): string {
  return extractProseText(markdown)
    .replace(/\r/g, ' ')
    .replace(/\n+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}
