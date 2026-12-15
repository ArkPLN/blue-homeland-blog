import type { BAClickFX, BAClickFXPointerInput, BAClickFXPointerType } from 'ba-click-fx';
import { isEligiblePointerDown, shouldPlayOnReady } from './eligibility';

export interface ClickFxController {
  setEnabled: (value: boolean) => void;
  raiseIfActive: () => void;
  clear: () => void;
  destroy: () => void;
  get engine(): BAClickFX | null;
  get canvas(): HTMLCanvasElement | OffscreenCanvas | null;
}

const instances = new WeakMap<Document, ClickFxController>();

function toPointerType(value: string): BAClickFXPointerType {
  if (value === 'touch' || value === 'pen') return value;
  return 'mouse';
}

export function installClickFx(options: { root?: Document; enabled?: boolean } = {}): ClickFxController {
  const doc = options.root ?? document;
  const existing = instances.get(doc);
  if (existing) return existing;

  const motionQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
  let enabled = options.enabled !== false;
  let dead = false;
  let engine: BAClickFX | null = null;
  let host: HTMLDivElement | null = null;
  let loading: Promise<BAClickFX | null> | null = null;
  let revision = 0;
  let activePointerId: number | null = null;
  let sequence = 0;
  let hideTimer = 0;
  const cleanupFns: Array<() => void> = [];

  const observe = (
    target: EventTarget,
    type: string,
    fn: EventListenerOrEventListenerObject,
    opts?: AddEventListenerOptions | boolean,
  ) => {
    target.addEventListener(type, fn, opts);
    cleanupFns.push(() => target.removeEventListener(type, fn, opts));
  };

  const isActive = () => enabled && !dead && !motionQuery.matches && !doc.hidden;

  const hideHost = () => {
    window.clearTimeout(hideTimer);
    hideTimer = 0;
    if (host?.matches(':popover-open')) {
      try {
        host.hidePopover();
      } catch {
        // 忽略脱离文档时的 popover 关闭异常
      }
    }
  };

  const raise = () => {
    if (!host?.isConnected || typeof host.showPopover !== 'function') return;
    try {
      if (host.matches(':popover-open')) host.hidePopover();
      host.showPopover();
    } catch {
      // 浏览器暂不支持或宿主演进中时保持安全降级
    }
  };

  const scheduleIdleHide = () => {
    window.clearTimeout(hideTimer);
    hideTimer = window.setTimeout(() => {
      if (!activePointerId) {
        engine?.clear();
        hideHost();
      }
    }, 950);
  };

  const clear = () => {
    engine?.clear();
    hideHost();
  };

  const release = () => {
    revision++;
    sequence++;
    activePointerId = null;
    hideHost();
    engine?.destroy();
    engine = null;
    host?.remove();
    host = null;
  };

  async function ensureReady(): Promise<BAClickFX | null> {
    if (!isActive()) return null;
    if (engine) return engine;
    if (loading) {
      await loading;
      return isActive() ? engine : null;
    }

    const ticket = revision;
    loading = (async () => {
      const { BAClickFX: EngineClass } = await import('ba-click-fx');
      if (!isActive() || ticket !== revision) return null;

      host = doc.createElement('div');
      host.className = 'ds-fx-host';
      host.setAttribute('aria-hidden', 'true');
      if (typeof host.showPopover === 'function') {
        host.setAttribute('popover', 'manual');
      }
      doc.body.append(host);
      raise();

      try {
        // 按规范保持上游默认参数，仅配置浏览器透明合成契约与手动输入源
        engine = new EngineClass({
          target: host,
          inputSource: 'manual',
          outputCompositing: 'browser-overlay',
          hostCompositing: 'screen',
          hostCompositingSurface: 'dom-backdrop',
        });
        engine.canvas.classList.add('ds-fx-canvas');
        hideHost();
        return engine;
      } catch {
        release();
        return null;
      }
    })();

    try {
      return await loading;
    } finally {
      loading = null;
    }
  }

  const isInScope = (el: Element | undefined): boolean =>
    Boolean(el && el.isConnected && el.closest('.ba-theme') && !el.closest('[data-ba-fx="off"]'));

  const toInput = (event: PointerEvent): BAClickFXPointerInput => ({
    x: event.clientX,
    y: event.clientY,
    pointerId: event.pointerId,
    pointerType: toPointerType(event.pointerType),
  });

  const handlePointerDown = async (event: Event) => {
    if (!(event instanceof PointerEvent)) return;
    const target = event.composedPath().find((node): node is Element => node instanceof Element);
    const eligible = isEligiblePointerDown({
      button: event.button,
      isPrimary: event.isPrimary,
      inThemeScope: Boolean(target?.isConnected && target.closest('.ba-theme')),
      inExcludedArea: Boolean(target?.closest('[data-ba-fx="off"]')),
      enabled,
      reducedMotion: motionQuery.matches,
      hidden: doc.hidden,
    });
    if (!eligible) return;

    const token = ++sequence;
    const input = toInput(event);
    activePointerId = event.pointerId;

    const fx = await ensureReady();
    const playback = shouldPlayOnReady({
      active: isActive(),
      tokenMatches: token === sequence && isInScope(target),
      pointerStillDown: activePointerId === event.pointerId,
    });

    if (!fx || playback === 'none') return;

    window.clearTimeout(hideTimer);
    raise();
    fx.pointerDown(input);
    if (playback === 'tap') {
      fx.pointerUp(event.pointerId);
      scheduleIdleHide();
    }
  };

  const handlePointerMove = (event: Event) => {
    if (!(event instanceof PointerEvent)) return;
    if (!isActive() || !engine || event.pointerId !== activePointerId || !event.buttons) return;
    engine.pointerMove(toInput(event));
  };

  const handlePointerUp = (event: Event) => {
    if (!(event instanceof PointerEvent)) return;
    if (event.pointerId !== activePointerId) return;
    activePointerId = null;
    if (engine) {
      engine.pointerUp(event.pointerId);
      scheduleIdleHide();
    }
  };

  const handleCancel = () => {
    sequence++;
    if (activePointerId !== null) {
      engine?.pointerCancel(activePointerId);
      activePointerId = null;
    }
    hideHost();
  };

  const sync = () => {
    doc.documentElement.dataset.pageHidden = doc.hidden ? 'true' : 'false';
    if (!isActive()) {
      handleCancel();
      release();
    }
  };

  observe(doc, 'pointerdown', handlePointerDown, { capture: true, passive: true });
  observe(doc, 'pointermove', handlePointerMove, { capture: true, passive: true });
  observe(window, 'pointerup', handlePointerUp, { capture: true, passive: true });
  observe(window, 'pointercancel', handleCancel, { capture: true, passive: true });
  observe(window, 'blur', handleCancel);
  observe(
    doc,
    'click',
    () => {
      if (engine && isActive() && host?.matches(':popover-open')) {
        queueMicrotask(() => {
          if (engine && isActive()) raise();
        });
      }
    },
    true,
  );
  observe(doc, 'visibilitychange', sync);
  observe(motionQuery, 'change', sync);

  const controller: ClickFxController = {
    setEnabled(value: boolean) {
      enabled = Boolean(value);
      sync();
    },
    raiseIfActive() {
      if (engine && isActive() && host?.matches(':popover-open')) {
        raise();
      }
    },
    clear,
    destroy() {
      dead = true;
      handleCancel();
      release();
      cleanupFns.forEach((fn) => fn());
      instances.delete(doc);
    },
    get engine() {
      return engine;
    },
    get canvas() {
      return engine?.canvas ?? null;
    },
  };

  instances.set(doc, controller);
  doc.documentElement.dataset.pageHidden = doc.hidden ? 'true' : 'false';
  return controller;
}
