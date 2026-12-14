import type { APIRoute } from 'astro';
import { z } from 'zod';
import { getMediator } from '@/mediator/bootstrap';
import {
  ENROLLMENT_COMMAND_TYPES,
  type RejectPaymentOrderCommand,
  type RejectPaymentOrderResult,
} from '@/modules/enrollment/application/EnrollmentCommands';
import { AppError } from '@/shared/domain/AppError';
import {
  handleApiError,
  jsonResponse,
  requireAuthUser,
} from '@/presentation/httpHelpers';

const noteSchema = z.object({
  verificationNote: z.string().trim().max(300).optional(),
});

export const POST: APIRoute = async ({ locals, params, request }) => {
  try {
    const user = requireAuthUser(locals.user);
    const orderId = Number(params.id);
    if (!Number.isInteger(orderId) || orderId <= 0) {
      throw new AppError('ID pesanan tidak valid.', 400, 'INVALID_ID');
    }

    const rawText = await request.text();
    const parsed = rawText ? noteSchema.parse(JSON.parse(rawText)) : {};

    const result = await getMediator().send<RejectPaymentOrderResult>({
      type: ENROLLMENT_COMMAND_TYPES.REJECT_PAYMENT_ORDER,
      actorId: user.userId,
      actorRole: user.role,
      orderId,
      verificationNote: parsed.verificationNote,
    } satisfies RejectPaymentOrderCommand);

    return jsonResponse(result);
  } catch (error) {
    return handleApiError(error);
  }
};
