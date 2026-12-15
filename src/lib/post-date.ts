/**
 * 全站唯一的日期显示与比较入口（L1 `z.coerce.date()` 已保证输入合法）。
 * 本模块无运行时框架依赖，可被 vitest 直接导入测试，
 * 也可被客户端脚本（`client-search.ts`）安全导入。
 */

export function formatPostDate(value: Date): string {
  return new Intl.DateTimeFormat('zh-CN', {
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).format(value);
}

export function formatPostDateShort(value: Date): string {
  const parts = new Intl.DateTimeFormat('zh-CN', {
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(value);
  const year = parts.find((part) => part.type === 'year')?.value ?? '';
  const month = parts.find((part) => part.type === 'month')?.value ?? '';
  const day = parts.find((part) => part.type === 'day')?.value ?? '';
  return `${year}-${month}-${day}`;
}

export function dateTimestamp(value: Date | string | null): number {
  if (value instanceof Date) return value.getTime();
  if (typeof value === 'string' && value) {
    const timestamp = Date.parse(value);
    return Number.isNaN(timestamp) ? 0 : timestamp;
  }
  return 0;
}
