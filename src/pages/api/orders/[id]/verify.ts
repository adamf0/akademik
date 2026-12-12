import type { APIRoute } from 'astro';
import { z } from 'zod';
import { getMediator } from '@/mediator/bootstrap';
import {
  ENROLLMENT_COMMAND_TYPES,
  type VerifyPaymentOrderCommand,
} from '@/modules/enrollment/application/EnrollmentCommands';
import type {
  EnrollmentEntity,
  PaymentOrderEntity,
} from '@/modules/enrollment/domain/Enrollment';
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

    const result = await getMediator().send<{
      order: PaymentOrderEntity;
      enrollment: EnrollmentEntity;
    }>({
      type: ENROLLMENT_COMMAND_TYPES.VERIFY_PAYMENT_ORDER,
      actorId: user.userId,
      actorRole: user.role,
      orderId,
      verificationNote: parsed.verificationNote,
    } satisfies VerifyPaymentOrderCommand);

    return jsonResponse(result);
  } catch (error) {
    return handleApiError(error);
  }
};
