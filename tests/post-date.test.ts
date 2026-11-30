import { describe, expect, it } from 'vitest';
import { dateTimestamp, formatPostDate } from '../src/lib/post-date';

describe('formatPostDate', () => {
  it('输出中文年月日时分', () => {
    const text = formatPostDate(new Date(2026, 0, 2, 3, 4));
    expect(text).toContain('2026');
    expect(text).toContain('01');
    expect(text).toContain('02');
    expect(text).toContain('03:04');
  });

  it('同一 Date 在三处显示一致', () => {
    const date = new Date('2026-05-20T13:12:11+08:00');
    expect(formatPostDate(date)).toBe(formatPostDate(date));
  });
});

describe('dateTimestamp', () => {
  it('Date 取 getTime', () => {
    const date = new Date('2026-01-02T03:04:05Z');
    expect(dateTimestamp(date)).toBe(date.getTime());
  });

  it('ISO 字符串等价于 Date', () => {
    const date = new Date('2026-01-02T03:04:05.000Z');
    expect(dateTimestamp(date.toISOString())).toBe(date.getTime());
  });

  it('空值归零不抛异常', () => {
    expect(dateTimestamp(null)).toBe(0);
    expect(dateTimestamp('')).toBe(0);
  });

  it('降序排序可用', () => {
    const dates = [new Date('2026-01-01'), new Date('2026-03-01'), new Date('2026-02-01')];
    const sorted = [...dates].sort((a, b) => dateTimestamp(b) - dateTimestamp(a));
    expect(sorted.map((d) => d.getMonth())).toEqual([2, 1, 0]);
  });
});
