import { defineMiddleware } from 'astro:middleware';
import {
  SESSION_COOKIE_NAME,
  WORKSPACE_MODE_COOKIE_NAME,
  WORKSPACE_MODES,
  type WorkspaceMode,
} from '@/shared/constants/platform';
import { verifySessionToken } from '@/shared/infrastructure/security';
import { canManageCourses } from '@/modules/auth/domain/User';

export const onRequest = defineMiddleware(async (context, next) => {
  const token = context.cookies.get(SESSION_COOKIE_NAME)?.value;
  const user = verifySessionToken(token);
  context.locals.user = user;

  if (!user || !canManageCourses(user.role)) {
    context.locals.workspaceMode = WORKSPACE_MODES.LEARNER;
    return next();
  }

  const pathname = context.url.pathname;
  const savedMode = context.cookies.get(WORKSPACE_MODE_COOKIE_NAME)?.value;
  let mode: WorkspaceMode =
    savedMode === WORKSPACE_MODES.LEARNER
      ? WORKSPACE_MODES.LEARNER
      : WORKSPACE_MODES.CREATOR;

  if (pathname === '/studio' || pathname.startsWith('/studio/')) {
    mode = WORKSPACE_MODES.CREATOR;
  } else if (pathname === '/belajar' || pathname.startsWith('/belajar/')) {
    mode = WORKSPACE_MODES.LEARNER;
  }

  context.locals.workspaceMode = mode;

  if (savedMode !== mode && !pathname.startsWith('/api/')) {
    context.cookies.set(WORKSPACE_MODE_COOKIE_NAME, mode, {
      path: '/',
      sameSite: 'lax',
      httpOnly: false,
      secure: context.url.protocol === 'https:',
    });
  }

  return next();
});
