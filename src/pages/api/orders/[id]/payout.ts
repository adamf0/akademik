import type { APIRoute } from 'astro';
import { z } from 'zod';
import { getMediator } from '@/mediator/bootstrap';
import {
  ENROLLMENT_COMMAND_TYPES,
  type DisburseCreatorPayoutCommand,
  type DisburseCreatorPayoutResult,
} from '@/modules/enrollment/application/EnrollmentCommands';
import { assertCanDisbursePayout } from '@/modules/enrollment/domain/Enrollment';
import { AppError } from '@/shared/domain/AppError';
import { savePrivateProofFile } from '@/shared/infrastructure/proofFileStorage';
import {
  handleApiError,
  jsonResponse,
  requireAuthUser,
} from '@/presentation/httpHelpers';

const jsonBodySchema = z.object({
  payoutNote: z.string().trim().max(300).optional(),
});

export const POST: APIRoute = async ({ locals, params, request }) => {
  try {
    const user = requireAuthUser(locals.user);
    assertCanDisbursePayout(user.role);

    const orderId = Number(params.id);
    if (!Number.isInteger(orderId) || orderId <= 0) {
      throw new AppError('ID pesanan tidak valid.', 400, 'INVALID_ID');
    }

    const contentType = request.headers.get('content-type') || '';
    let payoutNote: string | undefined;
    let payoutProofUrl: string | null = null;

    if (contentType.includes('multipart/form-data')) {
      const formData = await request.formData();
      const rawNote = formData.get('payoutNote');
      if (typeof rawNote === 'string' && rawNote.trim()) {
        payoutNote = rawNote.trim().slice(0, 300);
      }
      const file = formData.get('proof');
      if (file instanceof File && file.size > 0) {
        payoutProofUrl = await savePrivateProofFile('payout-proofs', file, `payout-${orderId}`);
      }
    } else {
      const rawText = await request.text();
      const parsed = rawText ? jsonBodySchema.parse(JSON.parse(rawText)) : {};
      payoutNote = parsed.payoutNote;
    }

    const result = await getMediator().send<DisburseCreatorPayoutResult>({
      type: ENROLLMENT_COMMAND_TYPES.DISBURSE_CREATOR_PAYOUT,
      actorId: user.userId,
      actorRole: user.role,
      orderId,
      payoutNote,
      payoutProofUrl,
    } satisfies DisburseCreatorPayoutCommand);

    return jsonResponse(result);
  } catch (error) {
    return handleApiError(error);
  }
};
