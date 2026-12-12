import type { APIRoute } from 'astro';
import { z } from 'zod';
import { getMediator } from '@/mediator/bootstrap';
import {
  AUTH_COMMAND_TYPES,
  type AuthSessionResult,
  type UpdateUserProfileCommand,
} from '@/modules/auth/application/AuthCommands';
import {
  AUTH_QUERY_TYPES,
  type GetUserByIdQuery,
} from '@/modules/auth/application/AuthQueries';
import type { PublicUser } from '@/modules/auth/domain/User';
import { buildSessionCookieHeader } from '@/shared/infrastructure/security';
import {
  handleApiError,
  jsonResponse,
  requireAuthUser,
} from '@/presentation/httpHelpers';

const updateProfileSchema = z.object({
  fullName: z.string().trim().min(2, 'Nama lengkap minimal 2 karakter.').max(140),
  phoneNumber: z.string().trim().max(30).optional().nullable(),
  professionLabel: z.string().trim().max(120).optional().nullable(),
  institutionName: z.string().trim().max(160).optional().nullable(),
  city: z.string().trim().max(100).optional().nullable(),
  bio: z.string().trim().max(1000).optional().nullable(),
});

export const GET: APIRoute = async ({ locals }) => {
  try {
    const authUser = requireAuthUser(locals.user);
    const user = await getMediator().query<PublicUser | null>({
      type: AUTH_QUERY_TYPES.GET_USER_BY_ID,
      userId: authUser.userId,
    } satisfies GetUserByIdQuery);
    return jsonResponse({ user });
  } catch (error) {
    return handleApiError(error);
  }
};

export const PUT: APIRoute = async ({ locals, request, url }) => {
  try {
    const authUser = requireAuthUser(locals.user);
    const body = updateProfileSchema.parse(await request.json());

    const result = await getMediator().send<AuthSessionResult>({
      type: AUTH_COMMAND_TYPES.UPDATE_PROFILE,
      userId: authUser.userId,
      fullName: body.fullName,
      phoneNumber: body.phoneNumber ?? null,
      professionLabel: body.professionLabel ?? null,
      institutionName: body.institutionName ?? null,
      city: body.city ?? null,
      bio: body.bio ?? null,
    } satisfies UpdateUserProfileCommand);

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
