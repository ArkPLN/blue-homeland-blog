import type { AstroIntegration } from 'astro';
import fs from 'node:fs/promises';
import path from 'node:path';

const MIME_BY_EXT: Record<string, string> = {
  '.webp': 'image/webp',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.gif': 'image/gif',
  '.svg': 'image/svg+xml',
  '.avif': 'image/avif',
};

export function devImageFallback(): AstroIntegration {
  return {
    name: 'dev-image-fallback',
    hooks: {
      'astro:server:setup': ({ server }) => {
        server.middlewares.use(async (req, res, next) => {
          const rawUrl = req.url ?? '';
          const pathname = rawUrl.split('?')[0];
          if (!pathname.startsWith('/cdn-img/')) {
            next();
            return;
          }
          const relative = decodeURIComponent(pathname.slice('/cdn-img/'.length));
          if (!relative || relative.includes('..')) {
            next();
            return;
          }
          const filePath = path.resolve(process.cwd(), 'public/images', relative);
          try {
            const data = await fs.readFile(filePath);
            const ext = path.extname(filePath).toLowerCase();
            res.setHeader('Content-Type', MIME_BY_EXT[ext] ?? 'application/octet-stream');
            res.setHeader('Cache-Control', 'no-store');
            res.end(data);
          } catch {
            next();
          }
        });
      },
    },
  };
}
