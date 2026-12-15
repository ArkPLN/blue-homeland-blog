export interface ScrollLockTarget {
  clientWidth: number;
  dataset: Record<string, string | undefined>;
  style: {
    paddingRight: string;
  };
}

export interface ScrollLock {
  acquire(): void;
  release(): void;
  getCount(): number;
  isLocked(): boolean;
}

/**
 * 计数式根元素滚动锁：仅在首个弹窗打开时锁定滚动并补偿滚动条宽度，全部关闭后恢复原状态。
 */
export function createScrollLock(
  target: ScrollLockTarget,
  getViewportWidth: () => number,
): ScrollLock {
  let lockCount = 0;
  let previousDatasetValue: string | undefined;
  let previousPaddingRight = '';
  let appliedPadding = false;

  return {
    acquire() {
      if (lockCount === 0) {
        previousDatasetValue = target.dataset.scrollLocked;
        previousPaddingRight = target.style.paddingRight;
        const scrollbarWidth = Math.max(0, getViewportWidth() - target.clientWidth);
        if (scrollbarWidth > 0 && !previousPaddingRight) {
          target.style.paddingRight = `${scrollbarWidth}px`;
          appliedPadding = true;
        } else {
          appliedPadding = false;
        }
        target.dataset.scrollLocked = 'true';
      }
      lockCount += 1;
    },
    release() {
      if (lockCount === 0) return;
      lockCount -= 1;
      if (lockCount === 0) {
        if (previousDatasetValue === undefined) {
          delete target.dataset.scrollLocked;
        } else {
          target.dataset.scrollLocked = previousDatasetValue;
        }
        if (appliedPadding) {
          target.style.paddingRight = previousPaddingRight;
          appliedPadding = false;
        }
      }
    },
    getCount() {
      return lockCount;
    },
    isLocked() {
      return lockCount > 0;
    },
  };
}

let browserScrollLock: ScrollLock | null = null;

function getBrowserScrollLock(): ScrollLock {
  if (!browserScrollLock) {
    browserScrollLock = createScrollLock(document.documentElement, () => window.innerWidth);
  }
  return browserScrollLock;
}

export interface DialogControllerOptions {
  dialog: HTMLDialogElement;
  initialFocus?: HTMLElement | (() => HTMLElement | null) | null;
  fallbackFocus?: () => HTMLElement | null;
  onOpen?: () => void;
  onClose?: () => void;
  scrollLock?: ScrollLock;
}

export interface DialogController {
  open(trigger?: HTMLElement | null): void;
  close(): void;
  isOpen(): boolean;
  destroy(): void;
}

export function createDialogController(options: DialogControllerOptions): DialogController {
  const { dialog, initialFocus = null, fallbackFocus, onOpen, onClose } = options;
  const scrollLock = options.scrollLock ?? getBrowserScrollLock();

  let activeTrigger: HTMLElement | null = null;
  let holdingLock = false;
  let pointerDownOnBackdrop = false;

  function resolveInitialFocus(): HTMLElement | null {
    if (typeof initialFocus === 'function') return initialFocus();
    return initialFocus;
  }

  function restoreFocus() {
    if (activeTrigger && activeTrigger.isConnected) {
      activeTrigger.focus({ preventScroll: true });
      return;
    }
    const fallback = fallbackFocus?.() ?? document.getElementById('main-content');
    fallback?.focus({ preventScroll: true });
  }

  function handleNativeClose() {
    if (holdingLock) {
      scrollLock.release();
      holdingLock = false;
    }
    activeTrigger?.setAttribute('aria-expanded', 'false');
    restoreFocus();
    activeTrigger = null;
    onClose?.();
  }

  function handlePointerDown(event: PointerEvent) {
    pointerDownOnBackdrop = event.target === dialog;
  }

  function handleClick(event: MouseEvent) {
    if (event.target === dialog && pointerDownOnBackdrop) {
      close();
    }
    pointerDownOnBackdrop = false;
  }

  dialog.addEventListener('close', handleNativeClose);
  dialog.addEventListener('pointerdown', handlePointerDown);
  dialog.addEventListener('click', handleClick);

  function open(trigger?: HTMLElement | null) {
    if (dialog.open) return;

    // 先读取视口与根元素宽度再修改 DOM 属性，避免触发同步强制重排
    scrollLock.acquire();
    holdingLock = true;

    activeTrigger =
      trigger ?? (document.activeElement instanceof HTMLElement ? document.activeElement : null);
    activeTrigger?.setAttribute('aria-expanded', 'true');

    dialog.showModal();
    onOpen?.();

    const focusTarget = resolveInitialFocus();
    if (focusTarget) {
      focusTarget.focus({ preventScroll: true });
    }
  }

  function close() {
    if (!dialog.open) return;
    dialog.close();
  }

  return {
    open,
    close,
    isOpen: () => dialog.open,
    destroy() {
      dialog.removeEventListener('close', handleNativeClose);
      dialog.removeEventListener('pointerdown', handlePointerDown);
      dialog.removeEventListener('click', handleClick);
      if (holdingLock) {
        scrollLock.release();
        holdingLock = false;
      }
    },
  };
}
