export type ThemeMode = 'system' | 'light' | 'dark';
export type EffectiveTheme = 'light' | 'dark';

export const THEME_STORAGE_KEY = 'theme';
export const BG_MOTION_STORAGE_KEY = 'ba-bg-motion';
export const CLICK_FX_STORAGE_KEY = 'ba-click-fx';

export const THEME_COLOR_LIGHT = '#FFFFFF';
export const THEME_COLOR_DARK = '#F0F6FB';

export function parseThemePreference(raw: string | null | undefined): ThemeMode {
  if (raw === 'light' || raw === 'dark') return raw;
  return 'system';
}

export function resolveEffectiveTheme(mode: ThemeMode, systemPrefersDark: boolean): EffectiveTheme {
  if (mode === 'light' || mode === 'dark') return mode;
  return systemPrefersDark ? 'dark' : 'light';
}

export function resolveThemeColor(effective: EffectiveTheme): string {
  return effective === 'dark' ? THEME_COLOR_DARK : THEME_COLOR_LIGHT;
}

export function parseMotionPreference(raw: string | null | undefined): boolean {
  return raw !== 'off';
}

export function serializeMotionPreference(enabled: boolean): 'on' | 'off' {
  return enabled ? 'on' : 'off';
}

export function resolveEffectiveMotion(userEnabled: boolean, prefersReducedMotion: boolean): boolean {
  return Boolean(userEnabled && !prefersReducedMotion);
}
