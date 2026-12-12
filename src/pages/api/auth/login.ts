import type { APIRoute } from 'astro';
import { z } from 'zod';
import { getMediator } from '@/mediator/bootstrap';
import {
  AUTH_COMMAND_TYPES,
  type AuthSessionResult,
  type LoginUserCommand,
} from '@/modules/auth/application/AuthCommands';
import { buildSessionCookieHeader } from '@/shared/infrastructure/security';
import { handleApiError, jsonResponse } from '@/presentation/httpHelpers';

const loginSchema = z.object({
  email: z.string().trim().email('Masukkan alamat email yang valid.'),
  password: z.string().min(1, 'Kata sandi wajib diisi.'),
});

export const POST: APIRoute = async ({ request, url }) => {
  try {
    const body = loginSchema.parse(await request.json());
    const result = await getMediator().send<AuthSessionResult>({
      type: AUTH_COMMAND_TYPES.LOGIN_USER,
      email: body.email,
      password: body.password,
    } satisfies LoginUserCommand);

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
