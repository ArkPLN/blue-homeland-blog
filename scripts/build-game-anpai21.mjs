import esbuild from 'esbuild';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const GAME_SRC = process.env.ANPAI21_SRC ?? 'E:\\project\\暗牌21';
const OUT_DIR = path.join(ROOT, 'public', 'game', 'anpai21');
const MEDIA_DIR = path.join(OUT_DIR, 'media');

if (!fs.existsSync(path.join(GAME_SRC, 'src', 'main.ts'))) {
  throw new Error(`Game source not found at ${GAME_SRC}`);
}

fs.mkdirSync(MEDIA_DIR, { recursive: true });

// 1. Copy stylesheet and raw OGG music tracks (avoid 3.24 MB base64 in JS).
fs.copyFileSync(path.join(GAME_SRC, 'src', 'ui', 'style.css'), path.join(OUT_DIR, 'style.css'));
fs.copyFileSync(
  path.join(GAME_SRC, 'src', 'assets', 'music', 'adventure.ogg'),
  path.join(MEDIA_DIR, 'adventure.ogg'),
);
fs.copyFileSync(
  path.join(GAME_SRC, 'src', 'assets', 'music', 'casual.ogg'),
  path.join(MEDIA_DIR, 'casual.ogg'),
);

// 2. Build lazy-loaded expressions chunk (~1.1 MB) separately.
await esbuild.build({
  entryPoints: [path.join(GAME_SRC, 'src', 'ui', 'expression-assets.ts')],
  bundle: true,
  format: 'esm',
  target: ['es2020'],
  minify: true,
  legalComments: 'none',
  outfile: path.join(OUT_DIR, 'expressions.js'),
});

// 3. Build slim main.js (~900 KB) with async expressions & streamed OGG music.
const splitAssetsPlugin = {
  name: 'anpai21-split-assets',
  setup(build) {
    build.onResolve({ filter: /music-assets\.js$/ }, () => ({
      path: 'virtual:music-assets',
      namespace: 'anpai21-virtual',
    }));
    build.onResolve({ filter: /expression-assets\.js$/ }, () => ({
      path: 'virtual:expression-assets',
      namespace: 'anpai21-virtual',
    }));

    build.onLoad({ filter: /^virtual:music-assets$/, namespace: 'anpai21-virtual' }, () => ({
      contents: `
        export const MUSIC_ASSETS = {
          adventure: './media/adventure.ogg',
          casual: './media/casual.ogg',
        };
        export const MUSIC_TRACKS = {
          adventure: { title: 'Interface Hard Arrange', label: '冒险模式', source: 'Interface Hard Arrange（冒险模式）.ogg' },
          casual: { title: 'Romantic Smile', label: '休闲模式', source: 'Romantic Smile（休闲模式）.ogg' },
        };
      `,
      loader: 'js',
    }));

    build.onLoad({ filter: /^virtual:expression-assets$/, namespace: 'anpai21-virtual' }, () => ({
      contents: `
        export const EXPRESSION_ASSETS = {};
        import('./expressions.js')
          .then((mod) => {
            if (mod && mod.EXPRESSION_ASSETS) {
              Object.assign(EXPRESSION_ASSETS, mod.EXPRESSION_ASSETS);
            }
          })
          .catch(() => {});
      `,
      loader: 'js',
    }));
  },
};

await esbuild.build({
  entryPoints: [path.join(GAME_SRC, 'src', 'main.ts')],
  bundle: true,
  format: 'esm',
  target: ['es2020'],
  minify: true,
  legalComments: 'none',
  plugins: [splitAssetsPlugin],
  outfile: path.join(OUT_DIR, 'main.js'),
});

for (const file of ['style.css', 'main.js', 'expressions.js', 'media/adventure.ogg', 'media/casual.ogg']) {
  const sizeKb = (fs.statSync(path.join(OUT_DIR, file)).size / 1024).toFixed(1);
  console.log(`built ${file} -> ${sizeKb} KB`);
}
