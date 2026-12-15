import { describe, expect, it } from 'vitest';
import config from '../keystatic.config';

type AnyField = Record<string, unknown>;
const schema = config.collections.posts.schema as unknown as Record<string, AnyField>;

describe('keystatic config', () => {
  it('本地存储且集合指向 posts/*', () => {
    expect(config.storage).toEqual({ kind: 'local' });
    expect(config.collections.posts.path).toBe('posts/*');
    expect(config.collections.posts.format).toEqual({ contentField: 'content' });
  });

  it('集合字段与严格内容模式一一对应', () => {
    expect(Object.keys(schema).sort()).toEqual(
      [
        'banner_img',
        'categories',
        'content',
        'cover',
        'date',
        'description',
        'id',
        'keywords',
        'tags',
        'title',
      ].sort(),
    );
  });

  it('标题与日期必填，关键词为逗号字符串文本字段', () => {
    expect(schema.title.formKind).toBe('slug');
    const dateField = schema.date as unknown as {
      defaultValue: () => string;
      validate: (value: unknown) => unknown;
    };
    expect(dateField.defaultValue()).toMatch(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/);
    expect(() => dateField.validate(null)).toThrow(/日期 is required/);
    const keywords = schema.keywords as unknown as {
      label: string;
      parse: (value: string) => string;
    };
    expect(keywords.label).toBe('关键词');
    expect(keywords.parse('astro, 静态站点')).toBe('astro, 静态站点');
  });

  it('分类与标签为至少一项的数组字段', () => {
    expect(schema.categories.kind).toBe('array');
    expect(schema.tags.kind).toBe('array');
    expect(schema.categories.validation).toEqual({ length: { min: 1 } });
    expect(schema.tags.validation).toEqual({ length: { min: 1 } });
  });

  it('图片目录与公开路径遵循现有约定', () => {
    type ImageField = {
      directory: string;
      serialize: (value: unknown, args: { slug: string }) => { value: string };
    };
    const asset = { data: new Uint8Array([1]), filename: 'x.png', extension: 'png' };
    for (const key of ['cover', 'banner_img']) {
      const field = schema[key] as unknown as ImageField;
      expect(field.directory).toBe('public/images/covers');
      expect(field.serialize(asset, { slug: '测试文章' }).value).toBe(
        '/images/covers/测试文章/x.png',
      );
    }
    expect(schema.content.formKind).toBe('content');
    expect(schema.content.contentExtension).toBe('.md');
    expect(schema.content.directories).toEqual(['public/images/posts']);
  });

  it('列表列展示日期与标签，预览地址指向开发服务器', () => {
    expect(config.collections.posts.columns).toEqual(['date', 'tags']);
    expect(config.collections.posts.previewUrl).toBe('http://127.0.0.1:4321/posts/{slug}');
  });

  it('空标题回退 untitled 文件名', () => {
    const slugField = schema.title as unknown as { defaultValue: () => { slug: string } };
    expect(slugField.defaultValue().slug).toBe('untitled');
  });
});
