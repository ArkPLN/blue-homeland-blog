import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    projects: [
      {
        test: {
          name: 'unit',
          include: ['tests/*.test.ts', 'tests/sonnet/**/*.test.ts'],
        },
      },
      {
        test: {
          name: 'integration',
          include: ['tests/integration/**/*.test.ts'],
        },
      },
      {
        test: {
          name: 'e2e',
          include: ['tests/e2e/*.e2e.test.ts'],
          testTimeout: 60000,
          hookTimeout: 120000,
        },
      },
      {
        test: {
          name: 'vrt',
          include: ['tests/vrt/*.vrt.test.ts'],
          testTimeout: 60000,
          hookTimeout: 120000,
        },
      },
    ],
    coverage: {
      provider: 'v8',
      reporter: ['text', 'lcov'],
      include: [
        'src/lib/post-date.ts',
        'src/lib/post-lookup.ts',
        'src/lib/search-text.ts',
        'src/lib/post-markdown.ts',
        'src/lib/local-image-dimensions.mjs',
        'src/lib/remark-image-cdn.mjs',
        'src/lib/remark-keep-html.mjs',
        'src/lib/remark-mermaid.mjs',
        'src/lib/remark-reading-time.mjs',
        'src/features/appearance/preferences.ts',
        'src/features/click-fx/eligibility.ts',
        'src/features/overlays/dialog-controller.ts',
        'src/integrations/llms-post-index.ts',
        'src/integrations/dev-image-fallback.ts',
        'src/integrations/content-watch.ts',
        'src/scripts/img-fallback-init.ts',
        'scripts/post-id-hash.mjs',
      ],
      thresholds: {
        lines: 70,
        functions: 70,
        branches: 70,
      },
    },
  },
});
