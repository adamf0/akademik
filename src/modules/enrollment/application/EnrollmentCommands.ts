import path from 'node:path';
import { getAppConfig } from '@/shared/config/env';
import {
  ENROLLMENT_ACCESS_TYPES,
  PAYMENT_STATUSES,
  PAYOUT_STATUSES,
  PLATFORM_SUPPORT_EMAIL,
  PRICING_TYPES,
  USER_ROLES,
  type UserRole,
} from '@/shared/constants/platform';
import { AppError } from '@/shared/domain/AppError';
import type { EmailAttachment, IMailerService } from '@/shared/infrastructure/mailer';
import { resolvePrivateProofFile } from '@/shared/infrastructure/proofFileStorage';
import {
  calculatePaymentBreakdown,
  generateCertificateCode,
  generateOrderCode,
} from '@/shared/utils/formatters';
import type { IRequest, IRequestHandler } from '@/shared/mediator/Mediator';
import type { IUserRepository } from '@/modules/auth/domain/User';
import type { ICourseRepository } from '@/modules/course/domain/Course';
import {
  assertCanDisbursePayout,
  assertCanVerifyPaymentOrder,
  calculateProgressPercent,
  type CertificateEntity,
  type EmailLogEntity,
  type EnrollmentEntity,
  type IEmailLogRepository,
  type IEnrollmentRepository,
  type PaymentOrderEntity,
} from '@/modules/enrollment/domain/Enrollment';

export const ENROLLMENT_COMMAND_TYPES = {
  ENROLL_OR_CREATE_ORDER: 'enrollment.enroll_or_create_order',
  SUBMIT_PAYMENT_PROOF: 'enrollment.submit_payment_proof',
  VERIFY_PAYMENT_ORDER: 'enrollment.verify_payment_order',
  REJECT_PAYMENT_ORDER: 'enrollment.reject_payment_order',
  DISBURSE_CREATOR_PAYOUT: 'enrollment.disburse_creator_payout',
  COMPLETE_LESSON: 'enrollment.complete_lesson',
} as const;

export interface EnrollOrCreateOrderResult {
  mode: 'ENROLLED_FREE' | 'ALREADY_ENROLLED' | 'PAYMENT_ORDER_CREATED';
  enrollment: EnrollmentEntity | null;
  order: PaymentOrderEntity | null;
  emailLog: EmailLogEntity | null;
  creatorEmailLog: EmailLogEntity | null;
}

export interface EnrollOrCreateOrderCommand extends IRequest<EnrollOrCreateOrderResult> {
  readonly type: typeof ENROLLMENT_COMMAND_TYPES.ENROLL_OR_CREATE_ORDER;
  userId: number;
  courseId: number;
  selectedBankAccountNumber?: string;
}

export class EnrollOrCreateOrderHandler
  implements IRequestHandler<EnrollOrCreateOrderCommand, EnrollOrCreateOrderResult>
{
  constructor(
    private readonly enrollmentRepository: IEnrollmentRepository,
    private readonly emailLogRepository: IEmailLogRepository,
    private readonly courseRepository: ICourseRepository,
    private readonly userRepository: IUserRepository,
    private readonly mailerService: IMailerService
  ) {}

  async handle(command: EnrollOrCreateOrderCommand): Promise<EnrollOrCreateOrderResult> {
    const [course, buyer] = await Promise.all([
      this.courseRepository.findDetailById(command.courseId),
      this.userRepository.findById(command.userId),
    ]);

    if (!course) {
      throw new AppError('Pelatihan tidak ditemukan.', 404, 'COURSE_NOT_FOUND');
    }
    if (!buyer) {
      throw new AppError('Akun pengguna tidak ditemukan.', 404, 'USER_NOT_FOUND');
    }

    const existingEnrollment = await this.enrollmentRepository.findEnrollment(
      buyer.id,
      course.id
    );
    if (existingEnrollment) {
      return {
        mode: 'ALREADY_ENROLLED',
        enrollment: existingEnrollment,
        order: null,
        emailLog: null,
        creatorEmailLog: null,
      };
    }

    if (course.deletedAt) {
      throw new AppError(
        'Pelatihan ini telah diarsipkan oleh Creator dan tidak lagi menerima pendaftaran baru.',
        400,
        'COURSE_ARCHIVED'
      );
    }

    if (course.pricingType === PRICING_TYPES.FREE || course.priceIdr === 0) {
      const enrollment = await this.enrollmentRepository.createEnrollment({
        userId: buyer.id,
        courseId: course.id,
        paymentOrderId: null,
        accessType: ENROLLMENT_ACCESS_TYPES.FREE,
      });
      return {
        mode: 'ENROLLED_FREE',
        enrollment,
        order: null,
        emailLog: null,
        creatorEmailLog: null,
      };
    }

    const platformBanks = await this.courseRepository.listPlatformBankAccounts();
    if (platformBanks.length === 0) {
      throw new AppError(
        'Rekening tujuan transfer resmi Admin belum dikonfigurasi. Silakan hubungi Admin platform.',
        400,
        'COURSE_BANK_NOT_CONFIGURED'
      );
    }

    const chosenBank = command.selectedBankAccountNumber?.trim()
      ? platformBanks.find(
          (acc) => acc.accountNumber === command.selectedBankAccountNumber?.trim()
        )
      : platformBanks[0];

    if (!chosenBank) {
      throw new AppError(
        'Rekening tujuan transfer resmi Admin yang dipilih tidak valid.',
        400,
        'INVALID_BANK_SELECTION'
      );
    }

    const breakdown = calculatePaymentBreakdown(course.priceIdr);
    const existingPending = await this.enrollmentRepository.findPendingOrderForUserCourse(
      buyer.id,
      course.id
    );

    const order =
      existingPending ??
      (await this.enrollmentRepository.createPaymentOrder({
        orderCode: generateOrderCode(),
        userId: buyer.id,
        courseId: course.id,
        basePriceIdr: breakdown.basePriceIdr,
        platformFeeIdr: breakdown.platformFeeIdr,
        amountIdr: breakdown.totalPayableIdr,
        bankName: chosenBank.bankName,
        bankAccountNumber: chosenBank.accountNumber,
        bankAccountHolder: chosenBank.accountHolderName,
        buyerName: buyer.fullName,
        buyerEmail: buyer.email,
      }));

    const primaryAdmin = await this.userRepository.findPrimaryAdmin();

    // Notify Admin (and external Creator informatively) on brand-new orders before buyer invoice log
    let creatorEmailLog: EmailLogEntity | null = null;
    if (!existingPending) {
      if (primaryAdmin?.email) {
        const adminMailResult = await this.mailerService.sendCreatorNewOrderEmail({
          orderCode: order.orderCode,
          recipientRole: 'ADMIN',
          recipientName: primaryAdmin.fullName,
          recipientEmail: primaryAdmin.email,
          creatorName: course.creatorName,
          creatorEmail: primaryAdmin.email,
          buyerName: buyer.fullName,
          buyerEmail: buyer.email,
          courseTitle: course.title,
          basePriceIdr: order.basePriceIdr,
          platformFeeIdr: order.platformFeeIdr,
          amountIdr: order.amountIdr,
          bankName: order.bankName,
          bankAccountNumber: order.bankAccountNumber,
          bankAccountHolder: order.bankAccountHolder,
          createdAt: order.createdAt,
        });
        creatorEmailLog = await this.emailLogRepository.create({
          paymentOrderId: order.id,
          recipientEmail: primaryAdmin.email,
          subject: adminMailResult.subject,
          htmlBody: adminMailResult.htmlBody,
          deliveryStatus: adminMailResult.deliveryStatus,
          errorMessage: adminMailResult.errorMessage,
        });
      }

      const creator = await this.userRepository.findById(course.creatorId);
      if (creator?.email && creator.id !== primaryAdmin?.id) {
        const creatorMailResult = await this.mailerService.sendCreatorNewOrderEmail({
          orderCode: order.orderCode,
          recipientRole: 'CREATOR',
          recipientName: creator.fullName,
          recipientEmail: creator.email,
          creatorName: creator.fullName,
          creatorEmail: creator.email,
          buyerName: buyer.fullName,
          buyerEmail: buyer.email,
          courseTitle: course.title,
          basePriceIdr: order.basePriceIdr,
          platformFeeIdr: order.platformFeeIdr,
          amountIdr: order.amountIdr,
          bankName: order.bankName,
          bankAccountNumber: order.bankAccountNumber,
          bankAccountHolder: order.bankAccountHolder,
          createdAt: order.createdAt,
        });
        creatorEmailLog = await this.emailLogRepository.create({
          paymentOrderId: order.id,
          recipientEmail: creator.email,
          subject: creatorMailResult.subject,
          htmlBody: creatorMailResult.htmlBody,
          deliveryStatus: creatorMailResult.deliveryStatus,
          errorMessage: creatorMailResult.errorMessage,
        });
      }
    }

    const mailResult = await this.mailerService.sendPaymentInvoiceEmail({
      orderCode: order.orderCode,
      buyerName: buyer.fullName,
      buyerEmail: buyer.email,
      courseTitle: course.title,
      courseSlug: course.slug,
      creatorName: course.creatorName,
      basePriceIdr: order.basePriceIdr,
      platformFeeIdr: order.platformFeeIdr,
      amountIdr: order.amountIdr,
      bankName: order.bankName,
      bankAccountNumber: order.bankAccountNumber,
      bankAccountHolder: order.bankAccountHolder,
      createdAt: order.createdAt,
    });

    const emailLog = await this.emailLogRepository.create({
      paymentOrderId: order.id,
      recipientEmail: buyer.email,
      subject: mailResult.subject,
      htmlBody: mailResult.htmlBody,
      deliveryStatus: mailResult.deliveryStatus,
      errorMessage: mailResult.errorMessage,
    });

    return {
      mode: 'PAYMENT_ORDER_CREATED',
      enrollment: null,
      order: {
        ...order,
        latestEmailLogId: emailLog.id,
        latestEmailDeliveryStatus: emailLog.deliveryStatus,
      },
      emailLog,
      creatorEmailLog,
    };
  }
}

export interface SubmitPaymentProofResult {
  order: PaymentOrderEntity;
  adminEmailLog: EmailLogEntity | null;
}

export interface SubmitPaymentProofCommand extends IRequest<SubmitPaymentProofResult> {
  readonly type: typeof ENROLLMENT_COMMAND_TYPES.SUBMIT_PAYMENT_PROOF;
  userId: number;
  orderId: number;
  proofUrl: string;
  proofOriginalFileName?: string;
  proofNote?: string;
}

function sanitizeProofDisplayFileName(raw: string | undefined, fallback: string): string {
  const cleaned = path
    .basename((raw || '').trim())
    .replace(/[\r\n\0<>:"/\\|?*]+/g, '_')
    .trim();
  if (!cleaned || cleaned === '.' || cleaned === '..') {
    return fallback;
  }
  return cleaned.slice(0, 120);
}

export class SubmitPaymentProofHandler
  implements IRequestHandler<SubmitPaymentProofCommand, SubmitPaymentProofResult>
{
  constructor(
    private readonly enrollmentRepository: IEnrollmentRepository,
    private readonly emailLogRepository: IEmailLogRepository,
    private readonly userRepository: IUserRepository,
    private readonly mailerService: IMailerService
  ) {}

  async handle(command: SubmitPaymentProofCommand): Promise<SubmitPaymentProofResult> {
    const order = await this.enrollmentRepository.findPaymentOrderById(command.orderId);
    if (!order) {
      throw new AppError('Pesanan pembayaran tidak ditemukan.', 404, 'ORDER_NOT_FOUND');
    }
    if (order.userId !== command.userId) {
      throw new AppError(
        'Anda hanya dapat mengunggah bukti transfer untuk pesanan milik Anda sendiri.',
        403,
        'PROOF_UPLOAD_FORBIDDEN'
      );
    }
    if (order.status !== PAYMENT_STATUSES.PENDING) {
      throw new AppError(
        'Bukti transfer hanya dapat diunggah untuk pesanan yang berstatus Menunggu Verifikasi.',
        400,
        'ORDER_NOT_PENDING'
      );
    }

    const isProofUpdate = Boolean(order.paymentProofUrl);

    const updatedOrder = await this.enrollmentRepository.submitPaymentProof({
      orderId: order.id,
      proofUrl: command.proofUrl,
      proofNote: command.proofNote?.trim() || null,
    });

    const storedProofPath = updatedOrder.paymentProofUrl || command.proofUrl;
    const fallbackFileName = path.basename(storedProofPath);
    const proofFileName = sanitizeProofDisplayFileName(
      command.proofOriginalFileName,
      fallbackFileName
    );
    const { appUrl } = getAppConfig();
    const proofViewUrl = `${appUrl.replace(/\/$/, '')}/api/orders/${updatedOrder.id}/proof`;
    const resolvedFile = await resolvePrivateProofFile(storedProofPath);
    const attachments: EmailAttachment[] = resolvedFile
      ? [
          {
            filename: proofFileName,
            path: resolvedFile.filePath,
            contentType: resolvedFile.contentType,
          },
        ]
      : [];

    const primaryAdmin = await this.userRepository.findPrimaryAdmin();
    const recipientName = primaryAdmin?.fullName || 'Tim Admin Cendekia';
    const mailResult = await this.mailerService.sendCreatorNewOrderEmail({
      orderCode: updatedOrder.orderCode,
      recipientRole: 'ADMIN',
      proofUploaded: true,
      proofUpdated: isProofUpdate,
      proofFileName,
      proofViewUrl,
      proofNote: updatedOrder.paymentProofNote,
      attachments,
      recipientName,
      recipientEmail: PLATFORM_SUPPORT_EMAIL,
      creatorName: updatedOrder.creatorName,
      creatorEmail: updatedOrder.creatorEmail,
      buyerName: updatedOrder.buyerName,
      buyerEmail: updatedOrder.buyerEmail,
      courseTitle: updatedOrder.courseTitle,
      basePriceIdr: updatedOrder.basePriceIdr,
      platformFeeIdr: updatedOrder.platformFeeIdr,
      amountIdr: updatedOrder.amountIdr,
      bankName: updatedOrder.bankName,
      bankAccountNumber: updatedOrder.bankAccountNumber,
      bankAccountHolder: updatedOrder.bankAccountHolder,
      createdAt: updatedOrder.paymentConfirmedAt ?? new Date(),
    });
    const adminEmailLog = await this.emailLogRepository.create({
      paymentOrderId: updatedOrder.id,
      recipientEmail: PLATFORM_SUPPORT_EMAIL,
      subject: mailResult.subject,
      htmlBody: mailResult.htmlBody,
      deliveryStatus: mailResult.deliveryStatus,
      errorMessage: mailResult.errorMessage,
    });

    return {
      order: updatedOrder,
      adminEmailLog,
    };
  }
}

export interface VerifyPaymentOrderResult {
  order: PaymentOrderEntity;
  enrollment: EnrollmentEntity;
  emailLog: EmailLogEntity;
}

export interface VerifyPaymentOrderCommand extends IRequest<VerifyPaymentOrderResult> {
  readonly type: typeof ENROLLMENT_COMMAND_TYPES.VERIFY_PAYMENT_ORDER;
  actorId: number;
  actorRole: UserRole;
  orderId: number;
  verificationNote?: string;
}

export class VerifyPaymentOrderHandler
  implements IRequestHandler<VerifyPaymentOrderCommand, VerifyPaymentOrderResult>
{
  constructor(
    private readonly enrollmentRepository: IEnrollmentRepository,
    private readonly emailLogRepository: IEmailLogRepository,
    private readonly mailerService: IMailerService
  ) {}

  async handle(command: VerifyPaymentOrderCommand): Promise<VerifyPaymentOrderResult> {
    const order = await this.enrollmentRepository.findPaymentOrderById(command.orderId);
    if (!order) {
      throw new AppError('Pesanan pembayaran tidak ditemukan.', 404, 'ORDER_NOT_FOUND');
    }

    assertCanVerifyPaymentOrder(command.actorId, command.actorRole, order.creatorId);

    if (order.status === PAYMENT_STATUSES.VERIFIED) {
      throw new AppError(
        'Pesanan ini sudah diverifikasi sebelumnya.',
        400,
        'ORDER_ALREADY_VERIFIED'
      );
    }
    if (order.status === PAYMENT_STATUSES.CANCELLED) {
      throw new AppError(
        'Pesanan yang sudah dibatalkan tidak dapat diverifikasi.',
        400,
        'ORDER_ALREADY_CANCELLED'
      );
    }

    const note =
      command.verificationNote?.trim() || 'Transfer bank telah diverifikasi secara manual oleh Admin.';
    const isExternalCreator = order.creatorRole !== USER_ROLES.ADMIN;
    const payoutStatus = isExternalCreator
      ? PAYOUT_STATUSES.UNPAID
      : PAYOUT_STATUSES.NOT_APPLICABLE;
    const payoutAmountIdr = isExternalCreator ? order.basePriceIdr || order.amountIdr : 0;

    const updatedOrder = await this.enrollmentRepository.updatePaymentOrderStatus({
      orderId: order.id,
      status: PAYMENT_STATUSES.VERIFIED,
      verifiedBy: command.actorId,
      verificationNote: note,
      payoutStatus,
      payoutAmountIdr,
    });

    const enrollment = await this.enrollmentRepository.createEnrollment({
      userId: order.userId,
      courseId: order.courseId,
      paymentOrderId: order.id,
      accessType: ENROLLMENT_ACCESS_TYPES.PAID_VERIFIED,
    });

    const mailResult = await this.mailerService.sendPaymentVerifiedEmail({
      orderCode: updatedOrder.orderCode,
      buyerName: updatedOrder.buyerName,
      buyerEmail: updatedOrder.buyerEmail,
      courseTitle: updatedOrder.courseTitle,
      courseSlug: updatedOrder.courseSlug,
      creatorName: updatedOrder.creatorName,
      basePriceIdr: updatedOrder.basePriceIdr,
      platformFeeIdr: updatedOrder.platformFeeIdr,
      amountIdr: updatedOrder.amountIdr,
      bankName: updatedOrder.bankName,
      bankAccountNumber: updatedOrder.bankAccountNumber,
      bankAccountHolder: updatedOrder.bankAccountHolder,
      verificationNote: note,
      processedAt: updatedOrder.verifiedAt ?? new Date(),
    });

    const emailLog = await this.emailLogRepository.create({
      paymentOrderId: updatedOrder.id,
      recipientEmail: updatedOrder.buyerEmail,
      subject: mailResult.subject,
      htmlBody: mailResult.htmlBody,
      deliveryStatus: mailResult.deliveryStatus,
      errorMessage: mailResult.errorMessage,
    });

    return {
      order: {
        ...updatedOrder,
        latestEmailLogId: emailLog.id,
        latestEmailDeliveryStatus: emailLog.deliveryStatus,
      },
      enrollment,
      emailLog,
    };
  }
}

export interface RejectPaymentOrderResult {
  order: PaymentOrderEntity;
  emailLog: EmailLogEntity;
}

export interface RejectPaymentOrderCommand extends IRequest<RejectPaymentOrderResult> {
  readonly type: typeof ENROLLMENT_COMMAND_TYPES.REJECT_PAYMENT_ORDER;
  actorId: number;
  actorRole: UserRole;
  orderId: number;
  verificationNote?: string;
}

export class RejectPaymentOrderHandler
  implements IRequestHandler<RejectPaymentOrderCommand, RejectPaymentOrderResult>
{
  constructor(
    private readonly enrollmentRepository: IEnrollmentRepository,
    private readonly emailLogRepository: IEmailLogRepository,
    private readonly mailerService: IMailerService
  ) {}

  async handle(command: RejectPaymentOrderCommand): Promise<RejectPaymentOrderResult> {
    const order = await this.enrollmentRepository.findPaymentOrderById(command.orderId);
    if (!order) {
      throw new AppError('Pesanan pembayaran tidak ditemukan.', 404, 'ORDER_NOT_FOUND');
    }

    assertCanVerifyPaymentOrder(command.actorId, command.actorRole, order.creatorId);

    if (order.status === PAYMENT_STATUSES.VERIFIED) {
      throw new AppError(
        'Pesanan yang sudah terverifikasi tidak dapat dibatalkan.',
        400,
        'ORDER_ALREADY_VERIFIED'
      );
    }
    if (order.status === PAYMENT_STATUSES.CANCELLED) {
      throw new AppError(
        'Pesanan ini sudah dibatalkan sebelumnya.',
        400,
        'ORDER_ALREADY_CANCELLED'
      );
    }

    const note =
      command.verificationNote?.trim() || 'Pesanan dibatalkan (dana transfer tidak diterima).';

    const updatedOrder = await this.enrollmentRepository.updatePaymentOrderStatus({
      orderId: order.id,
      status: PAYMENT_STATUSES.CANCELLED,
      verifiedBy: command.actorId,
      verificationNote: note,
    });

    const mailResult = await this.mailerService.sendPaymentRejectedEmail({
      orderCode: updatedOrder.orderCode,
      buyerName: updatedOrder.buyerName,
      buyerEmail: updatedOrder.buyerEmail,
      courseTitle: updatedOrder.courseTitle,
      courseSlug: updatedOrder.courseSlug,
      creatorName: updatedOrder.creatorName,
      basePriceIdr: updatedOrder.basePriceIdr,
      platformFeeIdr: updatedOrder.platformFeeIdr,
      amountIdr: updatedOrder.amountIdr,
      bankName: updatedOrder.bankName,
      bankAccountNumber: updatedOrder.bankAccountNumber,
      bankAccountHolder: updatedOrder.bankAccountHolder,
      verificationNote: note,
      processedAt: updatedOrder.verifiedAt ?? new Date(),
    });

    const emailLog = await this.emailLogRepository.create({
      paymentOrderId: updatedOrder.id,
      recipientEmail: updatedOrder.buyerEmail,
      subject: mailResult.subject,
      htmlBody: mailResult.htmlBody,
      deliveryStatus: mailResult.deliveryStatus,
      errorMessage: mailResult.errorMessage,
    });

    return {
      order: {
        ...updatedOrder,
        latestEmailLogId: emailLog.id,
        latestEmailDeliveryStatus: emailLog.deliveryStatus,
      },
      emailLog,
    };
  }
}

export interface DisburseCreatorPayoutResult {
  order: PaymentOrderEntity;
  emailLog: EmailLogEntity;
}

export interface DisburseCreatorPayoutCommand extends IRequest<DisburseCreatorPayoutResult> {
  readonly type: typeof ENROLLMENT_COMMAND_TYPES.DISBURSE_CREATOR_PAYOUT;
  actorId: number;
  actorRole: UserRole;
  orderId: number;
  payoutNote?: string;
  payoutProofUrl?: string | null;
}

export class DisburseCreatorPayoutHandler
  implements IRequestHandler<DisburseCreatorPayoutCommand, DisburseCreatorPayoutResult>
{
  constructor(
    private readonly enrollmentRepository: IEnrollmentRepository,
    private readonly emailLogRepository: IEmailLogRepository,
    private readonly mailerService: IMailerService
  ) {}

  async handle(command: DisburseCreatorPayoutCommand): Promise<DisburseCreatorPayoutResult> {
    assertCanDisbursePayout(command.actorRole);

    const order = await this.enrollmentRepository.findPaymentOrderById(command.orderId);
    if (!order) {
      throw new AppError('Pesanan pembayaran tidak ditemukan.', 404, 'ORDER_NOT_FOUND');
    }
    if (order.status !== PAYMENT_STATUSES.VERIFIED) {
      throw new AppError(
        'Hanya pesanan yang sudah diverifikasi (Sudah Dibayar) yang dapat dicairkan ke Creator.',
        400,
        'ORDER_NOT_VERIFIED'
      );
    }
    if (order.payoutStatus === PAYOUT_STATUSES.NOT_APPLICABLE) {
      throw new AppError(
        'Pesanan pada pelatihan milik Admin tidak memerlukan pencairan ke Creator lain.',
        400,
        'PAYOUT_NOT_APPLICABLE'
      );
    }
    if (order.payoutStatus === PAYOUT_STATUSES.PAID) {
      throw new AppError(
        'Dana pesanan ini sudah dicairkan ke Creator sebelumnya.',
        400,
        'PAYOUT_ALREADY_PAID'
      );
    }

    const note =
      command.payoutNote?.trim() || 'Dana hak Creator telah ditransfer oleh Admin.';
    const updatedOrder = await this.enrollmentRepository.disburseCreatorPayout({
      orderId: order.id,
      payoutBy: command.actorId,
      payoutNote: note,
      payoutProofUrl: command.payoutProofUrl ?? null,
    });

    const mailResult = await this.mailerService.sendCreatorPayoutEmail({
      orderCode: updatedOrder.orderCode,
      creatorName: updatedOrder.creatorName,
      creatorEmail: updatedOrder.creatorEmail,
      buyerName: updatedOrder.buyerName,
      courseTitle: updatedOrder.courseTitle,
      payoutAmountIdr: updatedOrder.payoutAmountIdr || updatedOrder.basePriceIdr,
      platformFeeIdr: updatedOrder.platformFeeIdr,
      totalBuyerPaidIdr: updatedOrder.amountIdr,
      payoutBankName: updatedOrder.creatorPayoutBankName,
      payoutAccountNumber: updatedOrder.creatorPayoutAccountNumber,
      payoutAccountHolder: updatedOrder.creatorPayoutAccountHolder,
      payoutNote: note,
      payoutAt: updatedOrder.payoutAt ?? new Date(),
    });

    const emailLog = await this.emailLogRepository.create({
      paymentOrderId: updatedOrder.id,
      recipientEmail: updatedOrder.creatorEmail,
      subject: mailResult.subject,
      htmlBody: mailResult.htmlBody,
      deliveryStatus: mailResult.deliveryStatus,
      errorMessage: mailResult.errorMessage,
    });

    return {
      order: updatedOrder,
      emailLog,
    };
  }
}

export interface CompleteLessonResult {
  completedLessonIds: number[];
  totalLessons: number;
  progressPercent: number;
  certificate: CertificateEntity | null;
}

export interface CompleteLessonCommand extends IRequest<CompleteLessonResult> {
  readonly type: typeof ENROLLMENT_COMMAND_TYPES.COMPLETE_LESSON;
  userId: number;
  courseId: number;
  lessonId: number;
}

export class CompleteLessonHandler
  implements IRequestHandler<CompleteLessonCommand, CompleteLessonResult>
{
  constructor(
    private readonly enrollmentRepository: IEnrollmentRepository,
    private readonly courseRepository: ICourseRepository,
    private readonly userRepository: IUserRepository
  ) {}

  async handle(command: CompleteLessonCommand): Promise<CompleteLessonResult> {
    const [course, learner, lesson] = await Promise.all([
      this.courseRepository.findDetailById(command.courseId),
      this.userRepository.findById(command.userId),
      this.courseRepository.findLessonById(command.lessonId),
    ]);

    if (!course) {
      throw new AppError('Pelatihan tidak ditemukan.', 404, 'COURSE_NOT_FOUND');
    }
    if (!learner) {
      throw new AppError('Pengguna tidak ditemukan.', 404, 'USER_NOT_FOUND');
    }
    if (!lesson || lesson.courseId !== course.id) {
      throw new AppError('Materi video tidak ditemukan pada pelatihan ini.', 404, 'LESSON_NOT_FOUND');
    }

    let enrollment = await this.enrollmentRepository.findEnrollment(learner.id, course.id);
    if (!enrollment) {
      if (course.pricingType === PRICING_TYPES.FREE && !course.deletedAt) {
        enrollment = await this.enrollmentRepository.createEnrollment({
          userId: learner.id,
          courseId: course.id,
          paymentOrderId: null,
          accessType: ENROLLMENT_ACCESS_TYPES.FREE,
        });
      } else if (course.deletedAt) {
        throw new AppError(
          'Pelatihan ini telah diarsipkan dan hanya dapat diakses oleh peserta yang sudah terdaftar.',
          403,
          'COURSE_ARCHIVED'
        );
      } else {
        throw new AppError(
          'Selesaikan pembayaran dan verifikasi manual terlebih dahulu untuk menyimpan progres dan mendapatkan sertifikat.',
          403,
          'ENROLLMENT_REQUIRED'
        );
      }
    }

    await this.enrollmentRepository.markLessonCompleted(enrollment.id, lesson.id);
    const completedLessonIds = await this.enrollmentRepository.getCompletedLessonIds(
      enrollment.id
    );
    const allLessons = course.modules.flatMap((module) => module.lessons);
    const totalLessons = allLessons.length;
    const progressPercent = calculateProgressPercent(
      completedLessonIds.length,
      totalLessons
    );

    let certificate = await this.enrollmentRepository.findCertificateByEnrollment(
      enrollment.id
    );

    if (totalLessons > 0 && completedLessonIds.length >= totalLessons) {
      await this.enrollmentRepository.markEnrollmentCompleted(enrollment.id);
      if (!certificate) {
        certificate = await this.enrollmentRepository.createCertificate({
          certificateCode: generateCertificateCode(),
          enrollmentId: enrollment.id,
          userId: learner.id,
          courseId: course.id,
          recipientName: learner.fullName,
          courseTitle: course.title,
          creatorName: course.creatorName,
        });
      }
    }

    return {
      completedLessonIds,
      totalLessons,
      progressPercent,
      certificate,
    };
  }
}
