const path = require('node:path');
const sharp = require('sharp');

const outDir = path.join(__dirname, '..', 'public', 'images', 'about');

async function build(src, name) {
  const image = sharp(src);
  const meta = await image.metadata();
  console.log(name, meta.width + 'x' + meta.height, meta.format);
  await image
    .resize({ width: 640, withoutEnlargement: true })
    .webp({ quality: 82 })
    .toFile(path.join(outDir, name + '.webp'));
  console.log('wrote', name + '.webp');
}

(async () => {
  await require('node:fs/promises').mkdir(outDir, { recursive: true });
  await build('E:\\project\\deepseek-tool-mcp\\assets\\banner.png', 'deepseek-tool-mcp-banner');
  await build('E:\\project\\take-pills-on-time\\assets\\images\\Banner.jpg', 'pillping-banner');
})().catch((err) => {
  console.error(err);
  process.exit(1);
});
