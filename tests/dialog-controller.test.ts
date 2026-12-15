import { describe, expect, it } from 'vitest';
import { createScrollLock } from '../src/features/overlays/dialog-controller';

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
