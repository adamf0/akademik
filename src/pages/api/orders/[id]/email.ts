import type { APIRoute } from 'astro';
import { getMediator } from '@/mediator/bootstrap';
import {
  ENROLLMENT_QUERY_TYPES,
  type GetEmailLogByOrderQuery,
} from '@/modules/enrollment/application/EnrollmentQueries';
import type { EmailLogEntity } from '@/modules/enrollment/domain/Enrollment';
import { AppError } from '@/shared/domain/AppError';
import {
  handleApiError,
  jsonResponse,
  requireAuthUser,
} from '@/presentation/httpHelpers';

export const GET: APIRoute = async ({ locals, params }) => {
  try {
    const user = requireAuthUser(locals.user);
    const orderId = Number(params.id);
    if (!Number.isInteger(orderId) || orderId <= 0) {
      throw new AppError('ID pesanan tidak valid.', 400, 'INVALID_ID');
    }

    const emailLog = await getMediator().query<EmailLogEntity | null>({
      type: ENROLLMENT_QUERY_TYPES.GET_EMAIL_LOG_BY_ORDER,
      actorId: user.userId,
      actorRole: user.role,
      orderId,
    } satisfies GetEmailLogByOrderQuery);

    return jsonResponse({ emailLog });
  } catch (error) {
    return handleApiError(error);
  }
};
