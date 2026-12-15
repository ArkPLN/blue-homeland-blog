import type { AstroIntegration } from 'astro';
import fs from 'node:fs/promises';
import path from 'node:path';

export function devGameFallback(): AstroIntegration {
  return {
    name: 'dev-game-fallback',
    hooks: {
      'astro:server:setup': ({ server }) => {
        server.middlewares.use(async (req, res, next) => {
          const rawUrl = req.url ?? '';
          const pathname = rawUrl.split('?')[0];
          if (!pathname.startsWith('/game/')) {
            next();
            return;
          }
          const slug = decodeURIComponent(pathname.slice('/game/'.length)).replace(/\/+$/, '');
          if (!slug || slug.includes('/') || slug.includes('..')) {
            next();
            return;
          }
          const filePath = path.resolve(process.cwd(), 'public/game', slug, 'index.html');
          try {
            const data = await fs.readFile(filePath);
            res.setHeader('Content-Type', 'text/html; charset=utf-8');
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
