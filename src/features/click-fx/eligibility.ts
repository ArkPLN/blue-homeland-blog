export interface PointerEligibilityContext {
  button: number;
  isPrimary?: boolean;
  inThemeScope: boolean;
  inExcludedArea: boolean;
  enabled: boolean;
  reducedMotion: boolean;
  hidden: boolean;
}

export interface ReadyPlaybackState {
  active: boolean;
  tokenMatches: boolean;
  pointerStillDown: boolean;
}

export function isEligiblePointerDown(ctx: PointerEligibilityContext): boolean {
  return (
    ctx.button === 0 &&
    ctx.isPrimary !== false &&
    ctx.inThemeScope &&
    !ctx.inExcludedArea &&
    ctx.enabled &&
    !ctx.reducedMotion &&
    !ctx.hidden
  );
}

export function shouldPlayOnReady(state: ReadyPlaybackState): 'press' | 'tap' | 'none' {
  if (!state.active || !state.tokenMatches) return 'none';
  return state.pointerStillDown ? 'press' : 'tap';
}
