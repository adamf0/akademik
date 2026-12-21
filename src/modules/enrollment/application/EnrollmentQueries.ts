import {
  PAYMENT_ORDERS_PAGE_SIZE,
  USER_ROLES,
  type UserRole,
} from '@/shared/constants/platform';
import { AppError } from '@/shared/domain/AppError';
import type { IRequest, IRequestHandler } from '@/shared/mediator/Mediator';
import { canManageCourses } from '@/modules/auth/domain/User';
import type { CourseDetail, ICourseRepository } from '@/modules/course/domain/Course';
import {
  calculateProgressPercent,
  type CertificateEntity,
  type EmailLogEntity,
  type EnrollmentEntity,
  type IEmailLogRepository,
  type IEnrollmentRepository,
  type LearnerCourseSummary,
  type PaginatedPaymentOrdersResult,
  type PaginatedPayoutOrdersResult,
  type PaymentOrderEntity,
  type PaymentOrderFilterStatus,
  type PaymentOrderScope,
  type PayoutFilterStatus,
} from '@/modules/enrollment/domain/Enrollment';

export const ENROLLMENT_QUERY_TYPES = {
  LIST_LEARNER_DASHBOARD: 'enrollment.list_learner_dashboard',
  GET_CLASSROOM_STATE: 'enrollment.get_classroom_state',
  LIST_PAYMENT_ORDERS: 'enrollment.list_payment_orders',
  LIST_CREATOR_PAYOUTS: 'enrollment.list_creator_payouts',
  GET_PAYMENT_ORDER_BY_ID: 'enrollment.get_payment_order_by_id',
  GET_EMAIL_LOG_BY_ORDER: 'enrollment.get_email_log_by_order',
  GET_CERTIFICATE_BY_CODE: 'enrollment.get_certificate_by_code',
} as const;

export interface ListLearnerDashboardQuery extends IRequest<LearnerCourseSummary[]> {
  readonly type: typeof ENROLLMENT_QUERY_TYPES.LIST_LEARNER_DASHBOARD;
  userId: number;
}

export class ListLearnerDashboardHandler
  implements IRequestHandler<ListLearnerDashboardQuery, LearnerCourseSummary[]>
{
  constructor(private readonly enrollmentRepository: IEnrollmentRepository) {}

  async handle(query: ListLearnerDashboardQuery): Promise<LearnerCourseSummary[]> {
    return this.enrollmentRepository.listLearnerDashboardItems(query.userId);
  }
}

export interface ClassroomStateResult {
  course: CourseDetail;
  enrollment: EnrollmentEntity | null;
  pendingOrder: PaymentOrderEntity | null;
  completedLessonIds: number[];
  totalLessons: number;
  progressPercent: number;
  certificate: CertificateEntity | null;
  isOwnerOrAdmin: boolean;
}

export interface GetClassroomStateQuery extends IRequest<ClassroomStateResult | null> {
  readonly type: typeof ENROLLMENT_QUERY_TYPES.GET_CLASSROOM_STATE;
  courseSlug: string;
  userId: number | null;
  userRole: UserRole | null;
}

export class GetClassroomStateHandler
  implements IRequestHandler<GetClassroomStateQuery, ClassroomStateResult | null>
{
  constructor(
    private readonly courseRepository: ICourseRepository,
    private readonly enrollmentRepository: IEnrollmentRepository
  ) {}

  async handle(query: GetClassroomStateQuery): Promise<ClassroomStateResult | null> {
    const course = await this.courseRepository.findDetailBySlug(query.courseSlug);
    if (!course) {
      return null;
    }

    const totalLessons = course.modules.reduce((sum, mod) => sum + mod.lessons.length, 0);
    const isOwnerOrAdmin =
      query.userId !== null &&
      query.userRole !== null &&
      canManageCourses(query.userRole) &&
      course.creatorId === query.userId;

    if (!query.userId) {
      if (course.deletedAt) {
        return null;
      }
      return {
        course,
        enrollment: null,
        pendingOrder: null,
        completedLessonIds: [],
        totalLessons,
        progressPercent: 0,
        certificate: null,
        isOwnerOrAdmin: false,
      };
    }

    const [enrollment, pendingOrder] = await Promise.all([
      this.enrollmentRepository.findEnrollment(query.userId, course.id),
      this.enrollmentRepository.findPendingOrderForUserCourse(query.userId, course.id),
    ]);

    if (!enrollment) {
      if (course.deletedAt && !pendingOrder) {
        return null;
      }
      return {
        course,
        enrollment: null,
        pendingOrder,
        completedLessonIds: [],
        totalLessons,
        progressPercent: 0,
        certificate: null,
        isOwnerOrAdmin,
      };
    }

    const [completedLessonIds, certificate] = await Promise.all([
      this.enrollmentRepository.getCompletedLessonIds(enrollment.id),
      this.enrollmentRepository.findCertificateByEnrollment(enrollment.id),
    ]);

    return {
      course,
      enrollment,
      pendingOrder,
      completedLessonIds,
      totalLessons,
      progressPercent: calculateProgressPercent(completedLessonIds.length, totalLessons),
      certificate,
      isOwnerOrAdmin,
    };
  }
}

export interface ListPaymentOrdersQuery
  extends IRequest<PaginatedPaymentOrdersResult> {
  readonly type: typeof ENROLLMENT_QUERY_TYPES.LIST_PAYMENT_ORDERS;
  actorId: number;
  actorRole: UserRole;
  scope?: PaymentOrderScope;
  creatorFilterId?: number | null;
  status?: PaymentOrderFilterStatus;
  page?: number;
  pageSize?: number;
}

export class ListPaymentOrdersHandler
  implements IRequestHandler<ListPaymentOrdersQuery, PaginatedPaymentOrdersResult>
{
  constructor(private readonly enrollmentRepository: IEnrollmentRepository) {}

  async handle(query: ListPaymentOrdersQuery): Promise<PaginatedPaymentOrdersResult> {
    if (!canManageCourses(query.actorRole)) {
      throw new AppError(
        'Hanya Admin atau Creator yang dapat melihat daftar verifikasi pembayaran.',
        403,
        'CREATOR_REQUIRED'
      );
    }
    const isAdmin = query.actorRole === USER_ROLES.ADMIN;
    const effectiveScope: PaymentOrderScope = isAdmin ? (query.scope ?? 'own') : 'own';
    const effectiveCreatorFilter =
      isAdmin && effectiveScope !== 'own' ? (query.creatorFilterId ?? null) : null;

    return this.enrollmentRepository.listPaymentOrdersPaginated({
      actorId: query.actorId,
      scope: effectiveScope,
      creatorFilterId: effectiveCreatorFilter,
      status: query.status ?? 'ALL',
      page: query.page ?? 1,
      pageSize: query.pageSize ?? PAYMENT_ORDERS_PAGE_SIZE,
    });
  }
}

export interface ListCreatorPayoutsQuery
  extends IRequest<PaginatedPayoutOrdersResult> {
  readonly type: typeof ENROLLMENT_QUERY_TYPES.LIST_CREATOR_PAYOUTS;
  actorId: number;
  actorRole: UserRole;
  creatorFilterId?: number | null;
  payoutFilter?: PayoutFilterStatus;
  page?: number;
  pageSize?: number;
}

export class ListCreatorPayoutsHandler
  implements IRequestHandler<ListCreatorPayoutsQuery, PaginatedPayoutOrdersResult>
{
  constructor(private readonly enrollmentRepository: IEnrollmentRepository) {}

  async handle(query: ListCreatorPayoutsQuery): Promise<PaginatedPayoutOrdersResult> {
    if (!canManageCourses(query.actorRole)) {
      throw new AppError(
        'Hanya Admin atau Creator yang dapat melihat daftar pencairan dana.',
        403,
        'CREATOR_REQUIRED'
      );
    }
    const isAdmin = query.actorRole === USER_ROLES.ADMIN;
    return this.enrollmentRepository.listCreatorPayoutsPaginated({
      creatorId: isAdmin ? (query.creatorFilterId ?? null) : query.actorId,
      payoutFilter: query.payoutFilter ?? 'ALL',
      page: query.page ?? 1,
      pageSize: query.pageSize ?? PAYMENT_ORDERS_PAGE_SIZE,
    });
  }
}

export interface GetPaymentOrderByIdQuery extends IRequest<PaymentOrderEntity | null> {
  readonly type: typeof ENROLLMENT_QUERY_TYPES.GET_PAYMENT_ORDER_BY_ID;
  orderId: number;
}

export class GetPaymentOrderByIdHandler
  implements IRequestHandler<GetPaymentOrderByIdQuery, PaymentOrderEntity | null>
{
  constructor(private readonly enrollmentRepository: IEnrollmentRepository) {}

  async handle(query: GetPaymentOrderByIdQuery): Promise<PaymentOrderEntity | null> {
    return this.enrollmentRepository.findPaymentOrderById(query.orderId);
  }
}

export interface GetEmailLogByOrderQuery extends IRequest<EmailLogEntity | null> {
  readonly type: typeof ENROLLMENT_QUERY_TYPES.GET_EMAIL_LOG_BY_ORDER;
  actorId: number;
  actorRole: UserRole;
  orderId: number;
}

export class GetEmailLogByOrderHandler
  implements IRequestHandler<GetEmailLogByOrderQuery, EmailLogEntity | null>
{
  constructor(
    private readonly enrollmentRepository: IEnrollmentRepository,
    private readonly emailLogRepository: IEmailLogRepository
  ) {}

  async handle(query: GetEmailLogByOrderQuery): Promise<EmailLogEntity | null> {
    const order = await this.enrollmentRepository.findPaymentOrderById(query.orderId);
    if (!order) {
      throw new AppError('Pesanan tidak ditemukan.', 404, 'ORDER_NOT_FOUND');
    }
    const isAllowed =
      query.actorRole === USER_ROLES.ADMIN ||
      order.creatorId === query.actorId ||
      order.userId === query.actorId;
    if (!isAllowed) {
      throw new AppError('Anda tidak berhak melihat email pesanan ini.', 403, 'FORBIDDEN');
    }
    return this.emailLogRepository.findLatestByOrderId(order.id, order.buyerEmail);
  }
}

export interface GetCertificateByCodeQuery extends IRequest<CertificateEntity | null> {
  readonly type: typeof ENROLLMENT_QUERY_TYPES.GET_CERTIFICATE_BY_CODE;
  code: string;
}

export class GetCertificateByCodeHandler
  implements IRequestHandler<GetCertificateByCodeQuery, CertificateEntity | null>
{
  constructor(private readonly enrollmentRepository: IEnrollmentRepository) {}

  async handle(query: GetCertificateByCodeQuery): Promise<CertificateEntity | null> {
    return this.enrollmentRepository.findCertificateByCode(query.code);
  }
}
