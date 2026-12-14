import {
  ENROLLMENT_ACCESS_TYPES,
  PAYMENT_STATUSES,
  PRICING_TYPES,
  type UserRole,
} from '@/shared/constants/platform';
import { AppError } from '@/shared/domain/AppError';
import type { IMailerService } from '@/shared/infrastructure/mailer';
import {
  generateCertificateCode,
  generateOrderCode,
} from '@/shared/utils/formatters';
import type { IRequest, IRequestHandler } from '@/shared/mediator/Mediator';
import type { IUserRepository } from '@/modules/auth/domain/User';
import type { ICourseRepository } from '@/modules/course/domain/Course';
import {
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
  VERIFY_PAYMENT_ORDER: 'enrollment.verify_payment_order',
  REJECT_PAYMENT_ORDER: 'enrollment.reject_payment_order',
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

    if (course.effectiveBankAccounts.length === 0) {
      throw new AppError(
        'Creator pelatihan ini belum melengkapi rekening tujuan transfer.',
        400,
        'COURSE_BANK_NOT_CONFIGURED'
      );
    }

    const chosenBank = command.selectedBankAccountNumber?.trim()
      ? course.effectiveBankAccounts.find(
          (acc) => acc.accountNumber === command.selectedBankAccountNumber?.trim()
        )
      : course.effectiveBankAccounts[0];

    if (!chosenBank) {
      throw new AppError(
        'Rekening tujuan transfer yang dipilih tidak terdaftar untuk pelatihan ini.',
        400,
        'INVALID_BANK_SELECTION'
      );
    }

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
        amountIdr: course.priceIdr,
        bankName: chosenBank.bankName,
        bankAccountNumber: chosenBank.accountNumber,
        bankAccountHolder: chosenBank.accountHolderName,
        buyerName: buyer.fullName,
        buyerEmail: buyer.email,
      }));

    // Notify creator first on brand-new orders so buyer invoice stays the latest log for Email Tagihan preview
    let creatorEmailLog: EmailLogEntity | null = null;
    if (!existingPending) {
      const creator = await this.userRepository.findById(course.creatorId);
      if (creator?.email) {
        const creatorMailResult = await this.mailerService.sendCreatorNewOrderEmail({
          orderCode: order.orderCode,
          creatorName: creator.fullName,
          creatorEmail: creator.email,
          buyerName: buyer.fullName,
          buyerEmail: buyer.email,
          courseTitle: course.title,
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
      command.verificationNote?.trim() || 'Transfer bank telah diverifikasi secara manual.';

    const updatedOrder = await this.enrollmentRepository.updatePaymentOrderStatus({
      orderId: order.id,
      status: PAYMENT_STATUSES.VERIFIED,
      verifiedBy: command.actorId,
      verificationNote: note,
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
