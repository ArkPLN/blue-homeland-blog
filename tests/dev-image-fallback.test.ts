import { describe, expect, it, vi } from 'vitest';
import { devImageFallback } from '../src/integrations/dev-image-fallback';

type Handler = (req: unknown, res: unknown, next: () => void) => void;

function captureMiddleware() {
  const handlers: Handler[] = [];
  const integration = devImageFallback();
  const hook = integration.hooks?.['astro:server:setup'];
  expect(hook).toBeDefined();
  (hook as (options: unknown) => void)({
    server: { middlewares: { use: (handler: Handler) => handlers.push(handler) } },
  });
  expect(handlers).toHaveLength(1);
  return handlers[0];
}

function mockRes() {
  const headers: Record<string, string> = {};
  return {
    headers,
    body: null as unknown,
    setHeader: vi.fn((key: string, value: string) => {
      headers[key] = value;
    }),
    end: vi.fn(function (this: { body: unknown }, data: unknown) {
      (this as { body: unknown }).body = data;
    }),
  };
}

describe('devImageFallback', () => {
  it('集成名为 dev-image-fallback', () => {
    expect(devImageFallback().name).toBe('dev-image-fallback');
  });

  it('/cdn-img/ 请求回退到 public/images 同路径', async () => {
    const handler = captureMiddleware();
    const res = mockRes();
    const next = vi.fn();
    await handler(
      { url: '/cdn-img/trae-work-reimburse/01-pain-point.webp' },
      res,
      next,
    );
    expect(next).not.toHaveBeenCalled();
    expect(res.headers['Content-Type']).toBe('image/webp');
    expect(res.body).not.toBeNull();
  });

  it('非 /cdn-img/ 请求透传', async () => {
    const handler = captureMiddleware();
    const next = vi.fn();
    await handler({ url: '/posts/a/' }, mockRes(), next);
    expect(next).toHaveBeenCalledTimes(1);
  });

  it('缺失文件回退 next', async () => {
    const handler = captureMiddleware();
    const next = vi.fn();
    await handler({ url: '/cdn-img/not-exist-zzz.webp' }, mockRes(), next);
    expect(next).toHaveBeenCalledTimes(1);
  });

  it('../ 穿透被拒绝', async () => {
    const handler = captureMiddleware();
    const next = vi.fn();
    await handler({ url: '/cdn-img/../package.json' }, mockRes(), next);
    expect(next).toHaveBeenCalledTimes(1);
  });
});
