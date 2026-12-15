import { describe, expect, it } from 'vitest';
import { isEligiblePointerDown, shouldPlayOnReady } from '../src/features/click-fx/eligibility';

describe('点击光效资格与异步令牌判定', () => {
  const base = {
    button: 0,
    isPrimary: true,
    inThemeScope: true,
    inExcludedArea: false,
    enabled: true,
    reducedMotion: false,
    hidden: false,
  };

  it('仅主按钮且位于活动主题作用域内生效', () => {
    expect(isEligiblePointerDown(base)).toBe(true);
    expect(isEligiblePointerDown({ ...base, button: 2 })).toBe(false);
    expect(isEligiblePointerDown({ ...base, isPrimary: false })).toBe(false);
    expect(isEligiblePointerDown({ ...base, inThemeScope: false })).toBe(false);
    expect(isEligiblePointerDown({ ...base, inExcludedArea: true })).toBe(false);
    expect(isEligiblePointerDown({ ...base, enabled: false })).toBe(false);
    expect(isEligiblePointerDown({ ...base, reducedMotion: true })).toBe(false);
    expect(isEligiblePointerDown({ ...base, hidden: true })).toBe(false);
  });

  it('异步加载完成时按令牌与指针状态决定是否补发', () => {
    expect(shouldPlayOnReady({ active: true, tokenMatches: true, pointerStillDown: true })).toBe('press');
    expect(shouldPlayOnReady({ active: true, tokenMatches: true, pointerStillDown: false })).toBe('tap');
    expect(shouldPlayOnReady({ active: true, tokenMatches: false, pointerStillDown: true })).toBe('none');
    expect(shouldPlayOnReady({ active: false, tokenMatches: true, pointerStillDown: true })).toBe('none');
  });
});
