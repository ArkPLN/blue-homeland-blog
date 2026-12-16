import type { APIRoute } from 'astro';
import { buildGiscusThemeCss, type GiscusThemeMode } from '../../lib/giscus-theme';

const THEMES: readonly GiscusThemeMode[] = ['light', 'dark'];

export function getStaticPaths() {
  return THEMES.map((theme) => ({
    params: { theme },
  }));
}

export const GET: APIRoute = async ({ params }) => {
  const theme = params.theme;
  if (theme !== 'light' && theme !== 'dark') {
    return new Response('Not found', { status: 404 });
  }

  return new Response(buildGiscusThemeCss(theme), {
    headers: {
      'Content-Type': 'text/css; charset=utf-8',
      'Access-Control-Allow-Origin': '*',
      'Cache-Control': 'public, max-age=3600, must-revalidate',
    },
  });
};
