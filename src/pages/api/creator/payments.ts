import type { APIRoute } from 'astro';
import { getMediator } from '@/mediator/bootstrap';
import {
  ENROLLMENT_QUERY_TYPES,
  type ListPaymentOrdersQuery,
} from '@/modules/enrollment/application/EnrollmentQueries';
import type {
  PaginatedPaymentOrdersResult,
  PaymentOrderFilterStatus,
  PaymentOrderScope,
} from '@/modules/enrollment/domain/Enrollment';
import {
  PAYMENT_ORDERS_PAGE_SIZE,
  PAYMENT_STATUSES,
} from '@/shared/constants/platform';
import {
  handleApiError,
  jsonResponse,
  requireAuthUser,
} from '@/presentation/httpHelpers';

const VALID_STATUS_FILTERS = new Set<string>([
  'ALL',
  PAYMENT_STATUSES.PENDING,
  PAYMENT_STATUSES.VERIFIED,
  PAYMENT_STATUSES.EXPIRED,
  PAYMENT_STATUSES.CANCELLED,
]);

const VALID_SCOPES = new Set<string>(['own', 'others', 'all']);

export const GET: APIRoute = async ({ locals, url }) => {
  try {
    const user = requireAuthUser(locals.user);
    const rawStatus = (url.searchParams.get('status') || 'ALL').toUpperCase();
    const status: PaymentOrderFilterStatus = VALID_STATUS_FILTERS.has(rawStatus)
      ? (rawStatus as PaymentOrderFilterStatus)
      : 'ALL';

    const rawScope = (url.searchParams.get('scope') || 'own').toLowerCase();
    const scope: PaymentOrderScope = VALID_SCOPES.has(rawScope)
      ? (rawScope as PaymentOrderScope)
      : 'own';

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

    const pagination = await getMediator().query<PaginatedPaymentOrdersResult>({
      type: ENROLLMENT_QUERY_TYPES.LIST_PAYMENT_ORDERS,
      actorId: user.userId,
      actorRole: user.role,
      scope,
      creatorFilterId,
      status,
      page,
      pageSize,
    } satisfies ListPaymentOrdersQuery);

    return jsonResponse({
      orders: pagination.items,
      pagination,
    });
  } catch (error) {
    return handleApiError(error);
  }
};
