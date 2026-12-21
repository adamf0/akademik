import type { APIRoute } from 'astro';
import { getMediator } from '@/mediator/bootstrap';
import {
  ENROLLMENT_QUERY_TYPES,
  type ListCreatorPayoutsQuery,
} from '@/modules/enrollment/application/EnrollmentQueries';
import type {
  PaginatedPayoutOrdersResult,
  PayoutFilterStatus,
} from '@/modules/enrollment/domain/Enrollment';
import { PAYMENT_ORDERS_PAGE_SIZE } from '@/shared/constants/platform';
import {
  handleApiError,
  jsonResponse,
  requireAuthUser,
} from '@/presentation/httpHelpers';

const VALID_PAYOUT_FILTERS = new Set<string>(['ALL', 'UNPAID', 'PAID']);

export const GET: APIRoute = async ({ locals, url }) => {
  try {
    const user = requireAuthUser(locals.user);
    const rawFilter = (url.searchParams.get('payoutStatus') || 'ALL').toUpperCase();
    const payoutFilter: PayoutFilterStatus = VALID_PAYOUT_FILTERS.has(rawFilter)
      ? (rawFilter as PayoutFilterStatus)
      : 'ALL';

    const parsedCreatorId = Number.parseInt(url.searchParams.get('creatorId') || '', 10);
    const creatorFilterId =
      Number.isInteger(parsedCreatorId) && parsedCreatorId > 0 ? parsedCreatorId : null;

    const parsedPage = Number.parseInt(url.searchParams.get('page') || '1', 10);
    const page = Number.isFinite(parsedPage) && parsedPage > 0 ? parsedPage : 1;

    const parsedSize = Number.parseInt(
      url.searchParams.get('pageSize') || String(PAYMENT_ORDERS_PAGE_SIZE),
      10
    );
    const pageSize =
      Number.isFinite(parsedSize) && parsedSize >= 1 && parsedSize <= 50
        ? parsedSize
        : PAYMENT_ORDERS_PAGE_SIZE;

    const pagination = await getMediator().query<PaginatedPayoutOrdersResult>({
      type: ENROLLMENT_QUERY_TYPES.LIST_CREATOR_PAYOUTS,
      actorId: user.userId,
      actorRole: user.role,
      creatorFilterId,
      payoutFilter,
      page,
      pageSize,
    } satisfies ListCreatorPayoutsQuery);

    return jsonResponse({
      orders: pagination.items,
      pagination,
    });
  } catch (error) {
    return handleApiError(error);
  }
};
