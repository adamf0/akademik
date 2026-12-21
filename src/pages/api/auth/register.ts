import type { APIRoute } from 'astro';
import { z } from 'zod';
import { getMediator } from '@/mediator/bootstrap';
import {
  AUTH_COMMAND_TYPES,
  type AuthSessionResult,
  type RegisterUserCommand,
} from '@/modules/auth/application/AuthCommands';
import { buildSessionCookieHeader } from '@/shared/infrastructure/security';
import { handleApiError, jsonResponse } from '@/presentation/httpHelpers';

const registerSchema = z.object({
  fullName: z.string().trim().min(2, 'Nama lengkap minimal 2 karakter.').max(140),
  email: z.string().trim().email('Format alamat email tidak valid.').max(180),
  password: z.string().min(8, 'Kata sandi minimal 8 karakter.').max(100),
  registerAsCreator: z.boolean().default(false),
  acceptedCreatorFeeTerms: z.boolean().optional(),
  professionLabel: z.string().trim().max(120).optional(),
});

export const POST: APIRoute = async ({ request, url }) => {
  try {
    const body = registerSchema.parse(await request.json());
    const result = await getMediator().send<AuthSessionResult>({
      type: AUTH_COMMAND_TYPES.REGISTER_USER,
      fullName: body.fullName,
      email: body.email,
      password: body.password,
      registerAsCreator: body.registerAsCreator,
      acceptedCreatorFeeTerms: body.acceptedCreatorFeeTerms,
      professionLabel: body.professionLabel,
    } satisfies RegisterUserCommand);

    return jsonResponse(
      { user: result.user },
      201,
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
