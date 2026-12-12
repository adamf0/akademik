import type { APIRoute } from 'astro';
import { WORKSPACE_MODE_COOKIE_NAME } from '@/shared/constants/platform';
import { buildClearSessionCookieHeader } from '@/shared/infrastructure/security';
import { jsonResponse } from '@/presentation/httpHelpers';

export const POST: APIRoute = async ({ cookies, url }) => {
  const isSecure = url.protocol === 'https:';
  cookies.delete(WORKSPACE_MODE_COOKIE_NAME, {
    path: '/',
    secure: isSecure,
    sameSite: 'lax',
  });
  return jsonResponse(
    { ok: true },
    200,
    { 'Set-Cookie': buildClearSessionCookieHeader(isSecure) }
  );
};
