import {
  PRICING_TYPES,
  USER_ROLES,
  type EmailDeliveryStatus,
  type EnrollmentAccessType,
  type PaymentStatus,
  type PayoutStatus,
  type PricingType,
  type UserRole,
} from '@/shared/constants/platform';
import { AppError } from '@/shared/domain/AppError';

export interface PaymentOrderEntity {
  id: number;
  orderCode: string;
  userId: number;
  courseId: number;
  courseTitle: string;
  courseSlug: string;
  creatorId: number;
  creatorName: string;
  creatorRole: UserRole;
  creatorEmail: string;
  creatorPhone: string | null;
  creatorPayoutBankName: string | null;
  creatorPayoutAccountNumber: string | null;
  creatorPayoutAccountHolder: string | null;
  basePriceIdr: number;
  platformFeeIdr: number;
  amountIdr: number;
  bankName: string;
  bankAccountNumber: string;
  bankAccountHolder: string;
  buyerName: string;
  buyerEmail: string;
  status: PaymentStatus;
  expiresAt: Date | null;
  paymentProofUrl: string | null;
  paymentProofNote: string | null;
  paymentConfirmedAt: Date | null;
  verificationNote: string | null;
  verifiedBy: number | null;
  verifiedAt: Date | null;
  payoutStatus: PayoutStatus;
  payoutAmountIdr: number;
  payoutAt: Date | null;
  payoutBy: number | null;
  payoutNote: string | null;
  payoutProofUrl: string | null;
  createdAt: Date;
  latestEmailLogId: number | null;
  latestEmailDeliveryStatus: EmailDeliveryStatus | null;
}

export interface EmailLogEntity {
  id: number;
  paymentOrderId: number | null;
  recipientEmail: string;
  subject: string;
  htmlBody: string;
  deliveryStatus: EmailDeliveryStatus;
  errorMessage: string | null;
  createdAt: Date;
}

export interface EnrollmentEntity {
  id: number;
  userId: number;
  courseId: number;
  paymentOrderId: number | null;
  accessType: EnrollmentAccessType;
  enrolledAt: Date;
  completedAt: Date | null;
}

export type PaymentOrderFilterStatus = 'ALL' | PaymentStatus;
export type PaymentOrderScope = 'own' | 'others' | 'all';
export type PayoutFilterStatus = 'ALL' | 'UNPAID' | 'PAID';

export interface CreatorOptionSummary {
  id: number;
  fullName: string;
}

export interface PaymentOrderStatusCounts {
  ALL: number;
  PENDING: number;
  VERIFIED: number;
  EXPIRED: number;
  CANCELLED: number;
}

export interface ListPaymentOrdersRepoInput {
  actorId: number;
  scope: PaymentOrderScope;
  creatorFilterId?: number | null;
  status: PaymentOrderFilterStatus;
  page: number;
  pageSize: number;
}

export interface PaginatedPaymentOrdersResult {
  items: PaymentOrderEntity[];
  page: number;
  pageSize: number;
  totalItems: number;
  totalPages: number;
  statusFilter: PaymentOrderFilterStatus;
  scope: PaymentOrderScope;
  creatorFilterId: number | null;
  counts: PaymentOrderStatusCounts;
  otherCreatorsPendingCount: number;
  otherCreatorsTotalCount: number;
  availableCreators: CreatorOptionSummary[];
}

export interface PayoutSummaryMetrics {
  unpaidCount: number;
  unpaidAmountIdr: number;
  paidCount: number;
  paidAmountIdr: number;
  totalPlatformFeeIdr: number;
}

export interface ListCreatorPayoutsRepoInput {
  creatorId: number | null;
  payoutFilter: PayoutFilterStatus;
  page: number;
  pageSize: number;
}

export interface PaginatedPayoutOrdersResult {
  items: PaymentOrderEntity[];
  page: number;
  pageSize: number;
  totalItems: number;
  totalPages: number;
  payoutFilter: PayoutFilterStatus;
  creatorFilterId: number | null;
  summary: PayoutSummaryMetrics;
  availableCreators: CreatorOptionSummary[];
}

export interface LearnerCourseSummary {
  enrollmentId: number | null;
  orderId: number | null;
  courseId: number;
  courseSlug: string;
  courseTitle: string;
  courseThumbnailUrl: string;
  creatorName: string;
  pricingType: PricingType;
  priceIdr: number;
  basePriceIdr: number;
  platformFeeIdr: number;
  accessStatus:
    | 'ENROLLED'
    | 'PENDING_PAYMENT'
    | 'EXPIRED_PAYMENT'
    | 'CANCELLED_PAYMENT';
  orderCode: string | null;
  bankName: string | null;
  bankAccountNumber: string | null;
  bankAccountHolder: string | null;
  paymentProofSubmitted: boolean;
  paymentConfirmedAt: Date | null;
  totalLessons: number;
  completedLessons: number;
  progressPercent: number;
  certificateCode: string | null;
  courseArchived: boolean;
  updatedAt: Date;
}

export interface CertificateEntity {
  id: number;
  certificateCode: string;
  enrollmentId: number;
  userId: number;
  courseId: number;
  courseSlug: string;
  recipientName: string;
  courseTitle: string;
  creatorName: string;
  issuedAt: Date;
}

export interface CreatePaymentOrderRepoInput {
  orderCode: string;
  userId: number;
  courseId: number;
  basePriceIdr: number;
  platformFeeIdr: number;
  amountIdr: number;
  bankName: string;
  bankAccountNumber: string;
  bankAccountHolder: string;
  buyerName: string;
  buyerEmail: string;
}

export interface CreateEmailLogRepoInput {
  paymentOrderId: number | null;
  recipientEmail: string;
  subject: string;
  htmlBody: string;
  deliveryStatus: EmailDeliveryStatus;
  errorMessage: string | null;
}

export interface IEnrollmentRepository {
  findEnrollment(userId: number, courseId: number): Promise<EnrollmentEntity | null>;
  createEnrollment(input: {
    userId: number;
    courseId: number;
    paymentOrderId: number | null;
    accessType: EnrollmentAccessType;
  }): Promise<EnrollmentEntity>;
  markEnrollmentCompleted(enrollmentId: number): Promise<void>;
  getCompletedLessonIds(enrollmentId: number): Promise<number[]>;
  markLessonCompleted(enrollmentId: number, lessonId: number): Promise<void>;

  createPaymentOrder(input: CreatePaymentOrderRepoInput): Promise<PaymentOrderEntity>;
  findPaymentOrderById(orderId: number): Promise<PaymentOrderEntity | null>;
  findPendingOrderForUserCourse(userId: number, courseId: number): Promise<PaymentOrderEntity | null>;
  expireOverduePendingOrders(): Promise<number>;
  listPaymentOrdersPaginated(
    input: ListPaymentOrdersRepoInput
  ): Promise<PaginatedPaymentOrdersResult>;
  submitPaymentProof(input: {
    orderId: number;
    proofUrl: string;
    proofNote: string | null;
  }): Promise<PaymentOrderEntity>;
  updatePaymentOrderStatus(input: {
    orderId: number;
    status: PaymentStatus;
    verifiedBy: number;
    verificationNote: string | null;
    payoutStatus?: PayoutStatus;
    payoutAmountIdr?: number;
  }): Promise<PaymentOrderEntity>;
  listCreatorPayoutsPaginated(
    input: ListCreatorPayoutsRepoInput
  ): Promise<PaginatedPayoutOrdersResult>;
  disburseCreatorPayout(input: {
    orderId: number;
    payoutBy: number;
    payoutNote: string | null;
    payoutProofUrl: string | null;
  }): Promise<PaymentOrderEntity>;

  listLearnerDashboardItems(userId: number): Promise<LearnerCourseSummary[]>;

  findCertificateByEnrollment(enrollmentId: number): Promise<CertificateEntity | null>;
  findCertificateByCode(code: string): Promise<CertificateEntity | null>;
  createCertificate(input: {
    certificateCode: string;
    enrollmentId: number;
    userId: number;
    courseId: number;
    recipientName: string;
    courseTitle: string;
    creatorName: string;
  }): Promise<CertificateEntity>;
}

export interface IEmailLogRepository {
  create(input: CreateEmailLogRepoInput): Promise<EmailLogEntity>;
  findById(emailLogId: number): Promise<EmailLogEntity | null>;
  findLatestByOrderId(paymentOrderId: number, recipientEmail?: string): Promise<EmailLogEntity | null>;
  listByVerifier(creatorId: number | null): Promise<EmailLogEntity[]>;
}

export function assertCanVerifyPaymentOrder(
  _actorId: number,
  actorRole: UserRole,
  _courseCreatorId: number
): void {
  if (actorRole === USER_ROLES.ADMIN) {
    return;
  }
  throw new AppError(
    'Hanya Admin yang dapat memverifikasi pembayaran karena transfer peserta masuk ke rekening resmi Admin.',
    403,
    'PAYMENT_VERIFY_FORBIDDEN'
  );
}

export function assertCanDisbursePayout(actorRole: UserRole): void {
  if (actorRole === USER_ROLES.ADMIN) {
    return;
  }
  throw new AppError(
    'Hanya Admin yang dapat mencatat pencairan dana ke Creator.',
    403,
    'PAYOUT_FORBIDDEN'
  );
}

export function canWatchLesson(params: {
  pricingType: PricingType;
  isFreePreview: boolean;
  isEnrolled: boolean;
  isOwnerOrAdmin: boolean;
}): boolean {
  if (params.isOwnerOrAdmin || params.isEnrolled) {
    return true;
  }
  if (params.pricingType === PRICING_TYPES.FREE) {
    return true;
  }
  if (params.pricingType === PRICING_TYPES.PAID && params.isFreePreview) {
    return true;
  }
  return false;
}

export function calculateProgressPercent(
  completedCount: number,
  totalCount: number
): number {
  if (totalCount <= 0) {
    return 0;
  }
  return Math.min(100, Math.round((completedCount / totalCount) * 100));
}
