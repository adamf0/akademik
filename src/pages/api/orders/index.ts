import type { APIRoute } from 'astro';
import { z } from 'zod';
import { getMediator } from '@/mediator/bootstrap';
import {
  ENROLLMENT_COMMAND_TYPES,
  type EnrollOrCreateOrderCommand,
  type EnrollOrCreateOrderResult,
} from '@/modules/enrollment/application/EnrollmentCommands';
import {
  handleApiError,
  jsonResponse,
  requireAuthUser,
} from '@/presentation/httpHelpers';

const createOrderSchema = z.object({
  courseId: z.coerce.number().int().positive('Pelatihan tidak valid.'),
  selectedBankAccountNumber: z.string().trim().max(60).optional(),
});

export const POST: APIRoute = async ({ locals, request }) => {
  try {
    const user = requireAuthUser(locals.user);
    const body = createOrderSchema.parse(await request.json());

    const result = await getMediator().send<EnrollOrCreateOrderResult>({
      type: ENROLLMENT_COMMAND_TYPES.ENROLL_OR_CREATE_ORDER,
      userId: user.userId,
      courseId: body.courseId,
      selectedBankAccountNumber: body.selectedBankAccountNumber,
    } satisfies EnrollOrCreateOrderCommand);

    // Strip creatorEmailLog so buyer HTTP response does not expose creator email PII
    const { creatorEmailLog: _creatorEmailLog, ...buyerResponse } = result;
    return jsonResponse(buyerResponse, result.mode === 'PAYMENT_ORDER_CREATED' ? 201 : 200);
  } catch (error) {
    return handleApiError(error);
  }
};
