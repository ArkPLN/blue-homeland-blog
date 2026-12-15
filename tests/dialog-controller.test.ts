import { afterEach, describe, expect, it, vi } from 'vitest';
import { createDialogController, createScrollLock } from '../src/features/overlays/dialog-controller';

function createMockFocusable(connected = true) {
  const attrs = new Map<string, string>();
  return {
    isConnected: connected,
    focusCalls: 0,
    lastFocusOptions: undefined as unknown,
    focus(options?: unknown) {
      this.focusCalls += 1;
      this.lastFocusOptions = options;
    },
    setAttribute(name: string, value: string) {
      attrs.set(name, value);
    },
    getAttribute(name: string) {
      return attrs.get(name) ?? null;
    },
  };
}

function createMockDialog() {
  const listeners = new Map<string, Set<(event: unknown) => void>>();
  let open = false;
  return {
    get open() {
      return open;
    },
    addEventListener(type: string, listener: (event: unknown) => void) {
      if (!listeners.has(type)) listeners.set(type, new Set());
      listeners.get(type)?.add(listener);
    },
    removeEventListener(type: string, listener: (event: unknown) => void) {
      listeners.get(type)?.delete(listener);
    },
    emit(type: string, event: unknown = {}) {
      for (const listener of listeners.get(type) ?? []) {
        listener(event);
      }
    },
    showModal() {
      open = true;
    },
    close() {
      if (!open) return;
      open = false;
      this.emit('close');
    },
  };
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('createScrollLock', () => {
  it('嵌套加锁与解锁遵循引用计数并补偿滚动条宽度', () => {
    const target = {
      clientWidth: 1000,
      dataset: {} as Record<string, string | undefined>,
      style: { paddingRight: '' },
    };
    const lock = createScrollLock(target, () => 1015);

    lock.acquire();
    expect(lock.isLocked()).toBe(true);
    expect(lock.getCount()).toBe(1);
    expect(target.dataset.scrollLocked).toBe('true');
    expect(target.style.paddingRight).toBe('15px');

    lock.acquire();
    expect(lock.getCount()).toBe(2);

    lock.release();
    expect(lock.isLocked()).toBe(true);
    expect(target.dataset.scrollLocked).toBe('true');

    lock.release();
    expect(lock.isLocked()).toBe(false);
    expect(lock.getCount()).toBe(0);
    expect(target.dataset.scrollLocked).toBeUndefined();
    expect(target.style.paddingRight).toBe('');
  });

  it('未加锁时重复 release 不会下溢，并保留既有内联 paddingRight', () => {
    const target = {
      clientWidth: 390,
      dataset: {} as Record<string, string | undefined>,
      style: { paddingRight: '8px' },
    };
    const lock = createScrollLock(target, () => 405);

    lock.release();
    expect(lock.getCount()).toBe(0);
    expect(target.style.paddingRight).toBe('8px');

    lock.acquire();
    expect(target.style.paddingRight).toBe('8px');
    lock.release();
    expect(target.style.paddingRight).toBe('8px');
  });
});

describe('createDialogController', () => {
  it('open/close 管理 aria-expanded、滚动锁、初始焦点与返回触发器焦点', () => {
    const dialog = createMockDialog();
    const trigger = createMockFocusable(true);
    const initial = createMockFocusable(true);
    const lockTarget = {
      clientWidth: 1200,
      dataset: {} as Record<string, string | undefined>,
      style: { paddingRight: '' },
    };
    const scrollLock = createScrollLock(lockTarget, () => 1216);
    const onOpen = vi.fn();
    const onClose = vi.fn();

    const controller = createDialogController({
      dialog: dialog as unknown as HTMLDialogElement,
      initialFocus: () => initial as unknown as HTMLElement,
      onOpen,
      onClose,
      scrollLock,
    });

    controller.open(trigger as unknown as HTMLElement);
    expect(controller.isOpen()).toBe(true);
    expect(trigger.getAttribute('aria-expanded')).toBe('true');
    expect(scrollLock.isLocked()).toBe(true);
    expect(initial.focusCalls).toBe(1);
    expect(onOpen).toHaveBeenCalledTimes(1);

    // 重复 open 不重入
    controller.open(trigger as unknown as HTMLElement);
    expect(scrollLock.getCount()).toBe(1);

    controller.close();
    expect(controller.isOpen()).toBe(false);
    expect(trigger.getAttribute('aria-expanded')).toBe('false');
    expect(scrollLock.isLocked()).toBe(false);
    expect(trigger.focusCalls).toBe(1);
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('仅背景遮罩按压释放会关闭弹窗，触发器断开时回退焦点到 fallbackFocus', () => {
    const dialog = createMockDialog();
    const trigger = createMockFocusable(true);
    const fallback = createMockFocusable(true);
    const lockTarget = {
      clientWidth: 1000,
      dataset: {} as Record<string, string | undefined>,
      style: { paddingRight: '' },
    };
    const scrollLock = createScrollLock(lockTarget, () => 1000);

    const controller = createDialogController({
      dialog: dialog as unknown as HTMLDialogElement,
      initialFocus: null,
      fallbackFocus: () => fallback as unknown as HTMLElement,
      scrollLock,
    });

    controller.open(trigger as unknown as HTMLElement);
    expect(controller.isOpen()).toBe(true);

    // 内容区按下释放不关闭
    dialog.emit('pointerdown', { target: {} });
    dialog.emit('click', { target: dialog });
    expect(controller.isOpen()).toBe(true);

    // 触发器失效时从遮罩关闭走 fallbackFocus
    trigger.isConnected = false;
    dialog.emit('pointerdown', { target: dialog });
    dialog.emit('click', { target: dialog });
    expect(controller.isOpen()).toBe(false);
    expect(fallback.focusCalls).toBe(1);
    expect(scrollLock.isLocked()).toBe(false);
  });

  it('destroy 会移除监听并释放未关闭持有的滚动锁', () => {
    const dialog = createMockDialog();
    const lockTarget = {
      clientWidth: 1000,
      dataset: {} as Record<string, string | undefined>,
      style: { paddingRight: '' },
    };
    const scrollLock = createScrollLock(lockTarget, () => 1000);

    const controller = createDialogController({
      dialog: dialog as unknown as HTMLDialogElement,
      initialFocus: createMockFocusable(true) as unknown as HTMLElement,
      scrollLock,
    });

    controller.open(createMockFocusable(true) as unknown as HTMLElement);
    expect(scrollLock.isLocked()).toBe(true);

    controller.destroy();
    expect(scrollLock.isLocked()).toBe(false);
  });
});
