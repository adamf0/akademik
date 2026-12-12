import { ZodError } from 'zod';
import { AppError, isAppError } from '@/shared/domain/AppError';
import type { SessionPayload } from '@/shared/infrastructure/security';

export function jsonResponse(
  body: unknown,
  status = 200,
  extraHeaders?: Record<string, string>
): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      ...extraHeaders,
    },
  });
}

export function requireAuthUser(user: SessionPayload | null): SessionPayload {
  if (!user) {
    throw new AppError(
      'Silakan masuk ke akun Anda terlebih dahulu.',
      401,
      'UNAUTHORIZED'
    );
  }
  return user;
}

export function handleApiError(error: unknown): Response {
  if (error instanceof ZodError) {
    const firstIssue = error.issues[0];
    return jsonResponse(
      {
        error: firstIssue?.message || 'Data yang dikirim tidak valid.',
        code: 'VALIDATION_ERROR',
        issues: error.issues.map((issue) => ({
          path: issue.path.join('.'),
          message: issue.message,
        })),
      },
      400
    );
  }

  if (isAppError(error)) {
    return jsonResponse(
      {
        error: error.message,
        code: error.code,
      },
      error.statusCode
    );
  }

  console.error('[Cendekia API Error]', error);
  return jsonResponse(
    {
      error: 'Terjadi kesalahan internal pada server. Silakan coba beberapa saat lagi.',
      code: 'INTERNAL_SERVER_ERROR',
    },
    500
  );
}
