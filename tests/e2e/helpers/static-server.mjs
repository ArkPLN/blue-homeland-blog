import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';

const MIME = new Map([
  ['.html', 'text/html; charset=utf-8'],
  ['.json', 'application/json; charset=utf-8'],
  ['.txt', 'text/plain; charset=utf-8'],
  ['.md', 'text/plain; charset=utf-8'],
  ['.xml', 'application/xml; charset=utf-8'],
  ['.js', 'text/javascript; charset=utf-8'],
  ['.mjs', 'text/javascript; charset=utf-8'],
  ['.css', 'text/css; charset=utf-8'],
  ['.webp', 'image/webp'],
  ['.png', 'image/png'],
  ['.jpg', 'image/jpeg'],
  ['.jpeg', 'image/jpeg'],
  ['.gif', 'image/gif'],
  ['.svg', 'image/svg+xml'],
  ['.avif', 'image/avif'],
  ['.woff2', 'font/woff2'],
]);

/**
 * 与 `astro preview` 等价的纯静态文件服务（同一批 dist 文件），
 * 供 e2e/vrt 在无需 astro preview 进程的情况下验证产物。
 */
export async function startStaticServer(root) {
  const server = http.createServer((req, res) => {
    try {
      const pathname = decodeURIComponent((req.url ?? '/').split('?')[0]);
      const rel = pathname.replace(/^\/+/, '');
      let file = path.join(root, rel);
      if (pathname.endsWith('/')) file = path.join(file, 'index.html');
      let stat;
      try {
        stat = fs.statSync(file);
      } catch {
        res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
        res.end('Not Found');
        return;
      }
      if (stat.isDirectory()) file = path.join(file, 'index.html');
      let data;
      try {
        data = fs.readFileSync(file);
      } catch {
        res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
        res.end('Not Found');
        return;
      }
      const ext = path.extname(file).toLowerCase();
      res.writeHead(200, {
        'Content-Type': MIME.get(ext) ?? 'application/octet-stream',
      });
      res.end(data);
    } catch {
      res.writeHead(500, { 'Content-Type': 'text/plain; charset=utf-8' });
      res.end('Server Error');
    }
  });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const address = server.address();
  const port = typeof address === 'object' && address ? address.port : 0;
  return {
    url: `http://127.0.0.1:${port}`,
    async close() {
      await new Promise((resolve, reject) =>
        server.close((error) => (error ? reject(error) : resolve(undefined))),
      );
    },
  };
}
