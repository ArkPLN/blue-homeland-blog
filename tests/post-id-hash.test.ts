import { describe, expect, it } from 'vitest';
import { cyrb53, generatePostId } from '../scripts/post-id-hash.mjs';

describe('cyrb53', () => {
  it('同一输入稳定输出', () => {
    expect(cyrb53('卡顿减少50-：公司内部前端项目的一次性能排查实录')).toBe(
      cyrb53('卡顿减少50-：公司内部前端项目的一次性能排查实录'),
    );
  });

  it('不同 seed 输出不同', () => {
    expect(cyrb53('abc', 0)).not.toBe(cyrb53('abc', 1));
  });
});

describe('generatePostId', () => {
  it('同一 slug 稳定输出 9 位数，无前导零', () => {
    const first = generatePostId('some-slug');
    const second = generatePostId('some-slug');
    expect(first).toEqual(second);
    expect(first.id).toBeGreaterThanOrEqual(100000000);
    expect(first.id).toBeLessThanOrEqual(999999999);
    expect(String(first.id)).toHaveLength(9);
  });

  it('中文 slug 同样稳定', () => {
    const first = generatePostId('卡顿减少50-：公司内部前端项目的一次性能排查实录');
    expect(generatePostId('卡顿减少50-：公司内部前端项目的一次性能排查实录')).toEqual(first);
  });

  it('冲突时换 seed 重算直至唯一', () => {
    const first = generatePostId('conflict-slug');
    const used = new Set([first.id]);
    const second = generatePostId('conflict-slug', used);
    expect(second.id).not.toBe(first.id);
    expect(second.seed).toBeGreaterThan(first.seed);
  });
});
