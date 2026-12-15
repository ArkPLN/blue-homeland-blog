import { createDialogController } from '../overlays/dialog-controller';
import { installClickFx, type ClickFxController } from '../click-fx/runtime';
import {
  BG_MOTION_STORAGE_KEY,
  CLICK_FX_STORAGE_KEY,
  parseMotionPreference,
  parseThemePreference,
  resolveEffectiveMotion,
  resolveEffectiveTheme,
  resolveThemeColor,
  serializeMotionPreference,
  THEME_STORAGE_KEY,
  type ThemeMode,
} from './preferences';

function safeGetStorage(key: string): string | null {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

function safeSetStorage(key: string, value: string): void {
  try {
    localStorage.setItem(key, value);
  } catch {
    // 隐私模式或存储受限时忽略持久化错误
  }
}

function safeRemoveStorage(key: string): void {
  try {
    localStorage.removeItem(key);
  } catch {
    // 忽略存储移除异常
  }
}

export function initShellAppearance(): () => void {
  const root = document.documentElement;
  const darkQuery = window.matchMedia('(prefers-color-scheme: dark)');
  const reducedMotionQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
  const themeColorMeta = document.querySelector('meta[name="theme-color"]');

  let themeMode: ThemeMode = parseThemePreference(safeGetStorage(THEME_STORAGE_KEY));
  let bgMotionPref = parseMotionPreference(safeGetStorage(BG_MOTION_STORAGE_KEY));
  let clickFxPref = parseMotionPreference(safeGetStorage(CLICK_FX_STORAGE_KEY));

  const clickFx: ClickFxController = installClickFx({
    root: document,
    enabled: resolveEffectiveMotion(clickFxPref, reducedMotionQuery.matches),
  });

  const appearanceDialog = document.querySelector('[data-appearance-dialog]');
  const appearanceOpenBtns = [...document.querySelectorAll('[data-appearance-open]')];
  const appearanceCloseBtn = document.querySelector('[data-appearance-close]');
  const appearanceDoneBtn = document.querySelector('[data-appearance-done]');
  const themeRadios = [...document.querySelectorAll<HTMLInputElement>('input[name="theme-mode"]')];
  const clickFxSwitch = document.querySelector<HTMLInputElement>('[data-click-fx-switch]');
  const bgMotionSwitch = document.querySelector<HTMLInputElement>('[data-bg-motion-switch]');
  const reducedMotionNote = document.querySelector<HTMLElement>('[data-reduced-motion-note]');

  const mobileNavDialog = document.querySelector('[data-mobile-nav-dialog]');
  const mobileNavOpenBtn = document.querySelector('[data-mobile-nav-open]');
  const mobileNavCloseBtn = document.querySelector('[data-mobile-nav-close]');

  function syncTheme() {
    const effective = resolveEffectiveTheme(themeMode, darkQuery.matches);
    root.classList.toggle('dark', effective === 'dark');
    root.style.colorScheme = effective;
    if (themeColorMeta instanceof HTMLMetaElement) {
      themeColorMeta.content = resolveThemeColor(effective);
    }
    for (const radio of themeRadios) {
      radio.checked = radio.value === themeMode;
    }
  }

  function syncMotion() {
    const reduced = reducedMotionQuery.matches;
    const effectiveBg = resolveEffectiveMotion(bgMotionPref, reduced);
    const effectiveFx = resolveEffectiveMotion(clickFxPref, reduced);

    root.dataset.bgMotion = effectiveBg ? 'on' : 'off';
    clickFx.setEnabled(effectiveFx);

    if (clickFxSwitch) {
      clickFxSwitch.checked = effectiveFx;
      clickFxSwitch.disabled = reduced;
      clickFxSwitch.setAttribute('aria-checked', String(effectiveFx));
      clickFxSwitch.setAttribute(
        'aria-describedby',
        reduced ? 'appearance-click-fx-desc appearance-reduced-motion-note' : 'appearance-click-fx-desc',
      );
    }

    if (bgMotionSwitch) {
      bgMotionSwitch.checked = effectiveBg;
      bgMotionSwitch.disabled = reduced;
      bgMotionSwitch.setAttribute('aria-checked', String(effectiveBg));
      bgMotionSwitch.setAttribute(
        'aria-describedby',
        reduced ? 'appearance-bg-motion-desc appearance-reduced-motion-note' : 'appearance-bg-motion-desc',
      );
    }

    if (reducedMotionNote) {
      reducedMotionNote.hidden = !reduced;
    }
  }

  syncTheme();
  syncMotion();

  const cleanups: Array<() => void> = [];
  const on = (
    target: EventTarget | null,
    type: string,
    handler: EventListenerOrEventListenerObject,
  ) => {
    if (!target) return;
    target.addEventListener(type, handler);
    cleanups.push(() => target.removeEventListener(type, handler));
  };

  for (const radio of themeRadios) {
    on(radio, 'change', () => {
      if (!radio.checked) return;
      themeMode = parseThemePreference(radio.value);
      if (themeMode === 'system') {
        safeRemoveStorage(THEME_STORAGE_KEY);
      } else {
        safeSetStorage(THEME_STORAGE_KEY, themeMode);
      }
      syncTheme();
    });
  }

  on(clickFxSwitch, 'change', () => {
    if (!clickFxSwitch) return;
    clickFxPref = clickFxSwitch.checked;
    safeSetStorage(CLICK_FX_STORAGE_KEY, serializeMotionPreference(clickFxPref));
    syncMotion();
  });

  on(bgMotionSwitch, 'change', () => {
    if (!bgMotionSwitch) return;
    bgMotionPref = bgMotionSwitch.checked;
    safeSetStorage(BG_MOTION_STORAGE_KEY, serializeMotionPreference(bgMotionPref));
    syncMotion();
  });

  on(darkQuery, 'change', syncTheme);
  on(reducedMotionQuery, 'change', syncMotion);
  on(window, 'storage', (event) => {
    if (!(event instanceof StorageEvent)) return;
    if (event.key === THEME_STORAGE_KEY || event.key === null) {
      themeMode = parseThemePreference(safeGetStorage(THEME_STORAGE_KEY));
      syncTheme();
    }
    if (event.key === BG_MOTION_STORAGE_KEY || event.key === CLICK_FX_STORAGE_KEY || event.key === null) {
      bgMotionPref = parseMotionPreference(safeGetStorage(BG_MOTION_STORAGE_KEY));
      clickFxPref = parseMotionPreference(safeGetStorage(CLICK_FX_STORAGE_KEY));
      syncMotion();
    }
  });

  if (appearanceDialog instanceof HTMLDialogElement) {
    const syncExpanded = (open: boolean) => {
      for (const btn of appearanceOpenBtns) {
        btn.setAttribute('aria-expanded', String(open));
      }
    };

    const appearanceCtrl = createDialogController({
      dialog: appearanceDialog,
      initialFocus: () =>
        themeRadios.find((r) => r.checked) ?? themeRadios[0] ?? (appearanceCloseBtn as HTMLElement | null),
      onOpen: () => {
        syncExpanded(true);
        clickFx.raiseIfActive();
      },
      onClose: () => {
        syncExpanded(false);
        clickFx.raiseIfActive();
      },
    });
    cleanups.push(() => appearanceCtrl.destroy());

    for (const btn of appearanceOpenBtns) {
      on(btn, 'click', (event) => {
        const trigger = event.currentTarget instanceof HTMLElement ? event.currentTarget : null;
        appearanceCtrl.open(trigger);
      });
    }
    on(appearanceCloseBtn, 'click', () => appearanceCtrl.close());
    on(appearanceDoneBtn, 'click', () => appearanceCtrl.close());
  }

  if (mobileNavDialog instanceof HTMLDialogElement) {
    const mobileNavCtrl = createDialogController({
      dialog: mobileNavDialog,
      initialFocus: () =>
        mobileNavDialog.querySelector<HTMLElement>('.ds-dialog__body a[href], .ds-dialog__body summary') ??
        (mobileNavCloseBtn as HTMLElement | null),
      onOpen: () => {
        mobileNavOpenBtn?.setAttribute('aria-expanded', 'true');
        clickFx.raiseIfActive();
      },
      onClose: () => {
        mobileNavOpenBtn?.setAttribute('aria-expanded', 'false');
        clickFx.raiseIfActive();
      },
    });
    cleanups.push(() => mobileNavCtrl.destroy());

    on(mobileNavOpenBtn, 'click', (event) => {
      const trigger = event.currentTarget instanceof HTMLElement ? event.currentTarget : null;
      mobileNavCtrl.open(trigger);
    });
    on(mobileNavCloseBtn, 'click', () => mobileNavCtrl.close());
    on(mobileNavDialog, 'click', (event) => {
      const target = event.target instanceof Element ? event.target.closest('a[href]') : null;
      if (target) mobileNavCtrl.close({ restoreFocus: false });
    });
  }

  return () => {
    cleanups.forEach((fn) => fn());
    clickFx.destroy();
  };
}
