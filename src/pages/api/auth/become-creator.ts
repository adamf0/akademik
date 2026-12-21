import type { APIRoute } from 'astro';
import { z } from 'zod';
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

const upgradeSchema = z.object({
  acceptedCreatorFeeTerms: z.boolean().optional(),
});

export const POST: APIRoute = async ({ locals, request, url }) => {
  try {
    const sessionUser = requireAuthUser(locals.user);
    const rawText = await request.text();
    const parsed = rawText ? upgradeSchema.parse(JSON.parse(rawText)) : {};
    const result = await getMediator().send<AuthSessionResult>({
      type: AUTH_COMMAND_TYPES.UPGRADE_TO_CREATOR,
      userId: sessionUser.userId,
      acceptedCreatorFeeTerms: parsed.acceptedCreatorFeeTerms,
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
