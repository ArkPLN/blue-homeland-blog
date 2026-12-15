import { describe, expect, it } from 'vitest';
import {
  parseMotionPreference,
  parseThemePreference,
  resolveEffectiveMotion,
  resolveEffectiveTheme,
  resolveThemeColor,
  serializeMotionPreference,
  THEME_COLOR_DARK,
  THEME_COLOR_LIGHT,
} from '../src/features/appearance/preferences';

describe('外观与动态偏好解析', () => {
  it('主题键解析与系统回退', () => {
    expect(parseThemePreference(null)).toBe('system');
    expect(parseThemePreference('unknown')).toBe('system');
    expect(parseThemePreference('light')).toBe('light');
    expect(parseThemePreference('dark')).toBe('dark');

    expect(resolveEffectiveTheme('light', true)).toBe('light');
    expect(resolveEffectiveTheme('dark', false)).toBe('dark');
    expect(resolveEffectiveTheme('system', false)).toBe('light');
    expect(resolveEffectiveTheme('system', true)).toBe('dark');
  });

  it('theme-color 与浅色顶栏策略同步', () => {
    expect(resolveThemeColor('light')).toBe(THEME_COLOR_LIGHT);
    expect(resolveThemeColor('dark')).toBe(THEME_COLOR_DARK);
  });

  it('动态效果开关默认开启且减少动态效果优先', () => {
    expect(parseMotionPreference(null)).toBe(true);
    expect(parseMotionPreference('on')).toBe(true);
    expect(parseMotionPreference('off')).toBe(false);
    expect(serializeMotionPreference(true)).toBe('on');
    expect(serializeMotionPreference(false)).toBe('off');

    expect(resolveEffectiveMotion(true, false)).toBe(true);
    expect(resolveEffectiveMotion(false, false)).toBe(false);
    expect(resolveEffectiveMotion(true, true)).toBe(false);
    expect(resolveEffectiveMotion(false, true)).toBe(false);
  });
});
