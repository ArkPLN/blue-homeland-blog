import type { AstroIntegration } from 'astro';
import path from 'node:path';

/**
 * 开发期内容目录监听。
 *
 * Astro 的 glob 内容加载器在 `astro dev` 下只对已存在的文章文件调用 `watcher.add(file)`，
 * 目录本身不在监听范围内，因此新增或删除文件不会触发内容重载，
 * 表现为新建文章后访问其地址返回 404，直到重启开发服务器。
 *
 * 把整个 `posts/` 目录加入 Vite watcher，使新增、修改与删除都走内容加载器已注册的处理逻辑。
 * 仅在 `astro dev` 生效，构建阶段不注册。
 */
export function contentWatch(): AstroIntegration {
  return {
    name: 'content-watch',
    hooks: {
      'astro:server:setup': ({ server }) => {
        server.watcher.add(path.resolve(process.cwd(), 'posts'));
      },
    },
  };
}
