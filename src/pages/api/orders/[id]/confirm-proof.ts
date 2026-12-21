import type { APIRoute } from 'astro';
import { getMediator } from '@/mediator/bootstrap';
import {
  ENROLLMENT_COMMAND_TYPES,
  type SubmitPaymentProofCommand,
  type SubmitPaymentProofResult,
} from '@/modules/enrollment/application/EnrollmentCommands';
import {
  ENROLLMENT_QUERY_TYPES,
  type GetPaymentOrderByIdQuery,
} from '@/modules/enrollment/application/EnrollmentQueries';
import type { PaymentOrderEntity } from '@/modules/enrollment/domain/Enrollment';
import { PAYMENT_STATUSES } from '@/shared/constants/platform';
import { AppError } from '@/shared/domain/AppError';
import { savePrivateProofFile } from '@/shared/infrastructure/proofFileStorage';
import {
  handleApiError,
  jsonResponse,
  requireAuthUser,
} from '@/presentation/httpHelpers';

export const POST: APIRoute = async ({ locals, params, request }) => {
  try {
    const user = requireAuthUser(locals.user);
    const orderId = Number(params.id);
    if (!Number.isInteger(orderId) || orderId <= 0) {
      throw new AppError('ID pesanan tidak valid.', 400, 'INVALID_ID');
    }

    const mediator = getMediator();
    const existing = await mediator.query<PaymentOrderEntity | null>({
      type: ENROLLMENT_QUERY_TYPES.GET_PAYMENT_ORDER_BY_ID,
      orderId,
    } satisfies GetPaymentOrderByIdQuery);

    if (!existing) {
      throw new AppError('Pesanan pembayaran tidak ditemukan.', 404, 'ORDER_NOT_FOUND');
    }
    if (existing.userId !== user.userId) {
      throw new AppError(
        'Anda hanya dapat mengunggah bukti transfer untuk pesanan milik Anda sendiri.',
        403,
        'PROOF_UPLOAD_FORBIDDEN'
      );
    }
    if (existing.status !== PAYMENT_STATUSES.PENDING) {
      throw new AppError(
        'Bukti transfer hanya dapat diunggah untuk pesanan berstatus Menunggu Verifikasi.',
        400,
        'ORDER_NOT_PENDING'
      );
    }

    const formData = await request.formData();
    const file = formData.get('proof');
    if (!(file instanceof File)) {
      throw new AppError('File bukti transfer wajib dipilih terlebih dahulu.', 400, 'FILE_REQUIRED');
    }

    const rawNote = formData.get('note');
    const proofNote = typeof rawNote === 'string' ? rawNote.trim().slice(0, 300) : '';
    const proofUrl = await savePrivateProofFile('payment-proofs', file, `order-${orderId}`);

    const result = await mediator.send<SubmitPaymentProofResult>({
      type: ENROLLMENT_COMMAND_TYPES.SUBMIT_PAYMENT_PROOF,
      userId: user.userId,
      orderId,
      proofUrl,
      proofOriginalFileName: file.name || undefined,
      proofNote: proofNote || undefined,
    } satisfies SubmitPaymentProofCommand);

    return jsonResponse(
      {
        order: result.order,
        emailDeliveryStatus: result.adminEmailLog?.deliveryStatus ?? null,
      },
      200
    );
  } catch (error) {
    return handleApiError(error);
  }
};
