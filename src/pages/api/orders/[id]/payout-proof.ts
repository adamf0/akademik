import type { APIRoute } from 'astro';
import { getMediator } from '@/mediator/bootstrap';
import {
  ENROLLMENT_QUERY_TYPES,
  type GetPaymentOrderByIdQuery,
} from '@/modules/enrollment/application/EnrollmentQueries';
import type { PaymentOrderEntity } from '@/modules/enrollment/domain/Enrollment';
import { USER_ROLES } from '@/shared/constants/platform';
import { AppError } from '@/shared/domain/AppError';
import { streamPrivateProofFile } from '@/shared/infrastructure/proofFileStorage';
import { handleApiError, requireAuthUser } from '@/presentation/httpHelpers';

export const GET: APIRoute = async ({ locals, params }) => {
  try {
    const user = requireAuthUser(locals.user);
    const orderId = Number(params.id);
    if (!Number.isInteger(orderId) || orderId <= 0) {
      throw new AppError('ID pesanan tidak valid.', 400, 'INVALID_ID');
    }

    const order = await getMediator().query<PaymentOrderEntity | null>({
      type: ENROLLMENT_QUERY_TYPES.GET_PAYMENT_ORDER_BY_ID,
      orderId,
    } satisfies GetPaymentOrderByIdQuery);

    if (!order || !order.payoutProofUrl) {
      return new Response('Bukti pencairan dana belum tersedia.', { status: 404 });
    }

    const isAllowed = user.role === USER_ROLES.ADMIN || order.creatorId === user.userId;
    if (!isAllowed) {
      throw new AppError('Anda tidak berhak melihat bukti pencairan ini.', 403, 'FORBIDDEN');
    }

    return streamPrivateProofFile(order.payoutProofUrl);
  } catch (error) {
    return handleApiError(error);
  }
};
