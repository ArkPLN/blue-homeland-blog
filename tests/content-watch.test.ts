import path from 'node:path';
import { describe, expect, it, vi } from 'vitest';
import { contentWatch } from '../src/integrations/content-watch';

describe('contentWatch', () => {
  it('集成名为 content-watch', () => {
    expect(contentWatch().name).toBe('content-watch');
  });

  it('开发服务器启动时把 posts 目录加入 watcher', () => {
    const add = vi.fn();
    const hook = contentWatch().hooks?.['astro:server:setup'];
    expect(hook).toBeDefined();
    (hook as (options: unknown) => void)({ server: { watcher: { add } } });
    expect(add).toHaveBeenCalledWith(path.resolve(process.cwd(), 'posts'));
  });
});
