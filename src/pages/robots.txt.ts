import type { APIRoute } from 'astro';
import {
  buildRobotsTxt,
  resolveSiteOrigin,
} from '@/shared/utils/sitemapXml';

export const GET: APIRoute = async ({ url }) => {
  const origin = resolveSiteOrigin(url);
  const body = buildRobotsTxt(origin);

  return new Response(body, {
    status: 200,
    headers: {
      'Content-Type': 'text/plain; charset=utf-8',
      'Cache-Control': 'public, max-age=3600',
    },
  });
};
