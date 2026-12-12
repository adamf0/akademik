import type { APIRoute } from 'astro';
import { getMediator } from '@/mediator/bootstrap';
import {
  AUTH_COMMAND_TYPES,
  type AuthSessionResult,
  type UpgradeToCreatorCommand,
} from '@/modules/auth/application/AuthCommands';
import { buildSessionCookieHeader } from '@/shared/infrastructure/security';
import {
  handleApiError,
  jsonResponse,
  requireAuthUser,
} from '@/presentation/httpHelpers';

export const POST: APIRoute = async ({ locals, url }) => {
  try {
    const sessionUser = requireAuthUser(locals.user);
    const result = await getMediator().send<AuthSessionResult>({
      type: AUTH_COMMAND_TYPES.UPGRADE_TO_CREATOR,
      userId: sessionUser.userId,
    } satisfies UpgradeToCreatorCommand);

    return jsonResponse(
      { user: result.user },
      200,
      {
        'Set-Cookie': buildSessionCookieHeader(
          result.sessionToken,
          url.protocol === 'https:'
        ),
      }
    );
  } catch (error) {
    return handleApiError(error);
  }
};
