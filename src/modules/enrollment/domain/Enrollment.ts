import {
  PRICING_TYPES,
  USER_ROLES,
  type EmailDeliveryStatus,
  type EnrollmentAccessType,
  type PaymentStatus,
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
  amountIdr: number;
  bankName: string;
  bankAccountNumber: string;
  bankAccountHolder: string;
  buyerName: string;
  buyerEmail: string;
  status: PaymentStatus;
  expiresAt: Date | null;
  verificationNote: string | null;
  verifiedBy: number | null;
  verifiedAt: Date | null;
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

export interface PaymentOrderStatusCounts {
  ALL: number;
  PENDING: number;
  VERIFIED: number;
  EXPIRED: number;
  CANCELLED: number;
}

export interface ListPaymentOrdersRepoInput {
  creatorId: number | null;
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
  counts: PaymentOrderStatusCounts;
}

export interface LearnerCourseSummary {
  enrollmentId: number | null;
  courseId: number;
  courseSlug: string;
  courseTitle: string;
  courseThumbnailUrl: string;
  creatorName: string;
  pricingType: PricingType;
  priceIdr: number;
  accessStatus:
    | 'ENROLLED'
    | 'PENDING_PAYMENT'
    | 'EXPIRED_PAYMENT'
    | 'CANCELLED_PAYMENT';
  orderCode: string | null;
  bankName: string | null;
  bankAccountNumber: string | null;
  bankAccountHolder: string | null;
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
  updatePaymentOrderStatus(input: {
    orderId: number;
    status: PaymentStatus;
    verifiedBy: number;
    verificationNote: string | null;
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
  findLatestByOrderId(paymentOrderId: number): Promise<EmailLogEntity | null>;
  listByVerifier(creatorId: number | null): Promise<EmailLogEntity[]>;
}

export function assertCanVerifyPaymentOrder(
  actorId: number,
  actorRole: UserRole,
  courseCreatorId: number
): void {
  if (actorRole === USER_ROLES.ADMIN) {
    return;
  }
  if (actorRole === USER_ROLES.CREATOR && actorId === courseCreatorId) {
    return;
  }
  throw new AppError(
    'Anda hanya dapat memverifikasi pembayaran untuk pelatihan milik Anda sendiri.',
    403,
    'PAYMENT_VERIFY_FORBIDDEN'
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
