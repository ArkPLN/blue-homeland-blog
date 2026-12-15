import { collection, config, fields } from '@keystatic/core';

// 复刻 scripts/create-post.mjs 的 sanitizeFileBaseName：保留中文标题，
// 替换 Windows 非法字符并处理保留名；额外过滤 % 与 #，避免文件名触发开发服务器 URI 解码错误。
const INVALID_FILENAME_CHARS = /[<>:"/\\|?*%#\u0000-\u001F]/g;
const WINDOWS_RESERVED_BASENAMES = /^(con|prn|aux|nul|com[1-9]|lpt[1-9])$/i;

function generateSlug(name: string): string {
  const sanitized = name
    .replace(INVALID_FILENAME_CHARS, '-')
    .trim()
    .replace(/[. ]+$/g, '');
  if (!sanitized) return 'untitled';
  if (WINDOWS_RESERVED_BASENAMES.test(sanitized)) return `${sanitized}-post`;
  return sanitized;
}

export default config({
  storage: {
    kind: 'local',
  },
  collections: {
    posts: collection({
      label: '文章',
      slugField: 'title',
      path: 'posts/*',
      format: { contentField: 'content' },
      previewUrl: 'http://127.0.0.1:4321/posts/{slug}',
      columns: ['date', 'tags'],
      schema: {
        title: fields.slug({
          name: {
            label: '标题',
            validation: { isRequired: true },
          },
          slug: {
            label: '文件名 (slug)',
            generate: generateSlug,
          },
        }),
        id: fields.integer({
          label: '文章 ID',
          description: '短地址与站内链接使用。保持留空或原值，由 pnpm post:backfill-ids 按文件名哈希生成，手改会改变地址。',
          validation: { min: 100000000, max: 999999999 },
        }),
        date: fields.datetime({
          label: '日期',
          defaultValue: { kind: 'now' },
          validation: { isRequired: true },
        }),
        description: fields.text({
          label: '描述',
          multiline: true,
        }),
        categories: fields.array(fields.text({ label: '分类' }), {
          label: '分类',
          validation: { length: { min: 1 } },
        }),
        tags: fields.array(fields.text({ label: '标签' }), {
          label: '标签',
          validation: { length: { min: 1 } },
        }),
        // 存量 7 篇的 keywords 均是逗号分隔字符串，内容模式也接受该形态，因此用文本字段承接。
        keywords: fields.text({
          label: '关键词',
          description: '逗号分隔，例：astro, 静态站点',
        }),
        cover: fields.image({
          label: '封面',
          directory: 'public/images/covers',
          publicPath: '/images/covers/',
        }),
        banner_img: fields.image({
          label: '横幅图',
          directory: 'public/images/covers',
          publicPath: '/images/covers/',
        }),
        content: fields.markdoc({
          label: '正文',
          extension: 'md',
          options: {
            // 表格由 Markdoc 序列化为 `{% table %}` 标签，本项目 remark 管线无法渲染，
            // 因此关闭界面内的表格按钮，需要表格时在外部编辑器补写 GFM 表格。
            table: false,
            image: {
              // 目录与引用前缀都用 ASCII，避免 Keystatic 对图片 src 调用 encodeURI 后
              // 中文路径变成百分号编码，导致现有图片改写规则找不到源图。
              directory: 'public/images/posts',
              publicPath: './posts/',
            },
          },
        }),
      },
    }),
  },
});
