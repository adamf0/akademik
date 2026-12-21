import type { Pool } from 'mysql2/promise';
import type { Mediator } from '@/shared/mediator/Mediator';
import { NodemailerService, type IMailerService } from '@/shared/infrastructure/mailer';
import type { IUserRepository } from '@/modules/auth/domain/User';
import { AUTH_DI_TOKENS } from '@/modules/auth/mediator/registerAuthModule';
import type { ICourseRepository } from '@/modules/course/domain/Course';
import { COURSE_DI_TOKENS } from '@/modules/course/mediator/registerCourseModule';
import {
  MysqlEmailLogRepository,
  MysqlEnrollmentRepository,
} from '@/modules/enrollment/repository/MysqlEnrollmentRepository';
import {
  CompleteLessonHandler,
  DisburseCreatorPayoutHandler,
  ENROLLMENT_COMMAND_TYPES,
  EnrollOrCreateOrderHandler,
  RejectPaymentOrderHandler,
  SubmitPaymentProofHandler,
  VerifyPaymentOrderHandler,
} from '@/modules/enrollment/application/EnrollmentCommands';
import {
  ENROLLMENT_QUERY_TYPES,
  GetCertificateByCodeHandler,
  GetClassroomStateHandler,
  GetEmailLogByOrderHandler,
  GetPaymentOrderByIdHandler,
  ListCreatorPayoutsHandler,
  ListLearnerDashboardHandler,
  ListPaymentOrdersHandler,
} from '@/modules/enrollment/application/EnrollmentQueries';

export const ENROLLMENT_DI_TOKENS = {
  ENROLLMENT_REPOSITORY: 'enrollment.enrollment_repository',
  EMAIL_LOG_REPOSITORY: 'enrollment.email_log_repository',
  MAILER_SERVICE: 'enrollment.mailer_service',
} as const;

export function registerEnrollmentModule(
  mediator: Mediator,
  db: Pool,
  mailerOverride?: IMailerService
): void {
  const enrollmentRepository = new MysqlEnrollmentRepository(db);
  const emailLogRepository = new MysqlEmailLogRepository(db);
  const mailerService = mailerOverride ?? new NodemailerService();

  mediator.registerService(ENROLLMENT_DI_TOKENS.ENROLLMENT_REPOSITORY, enrollmentRepository);
  mediator.registerService(ENROLLMENT_DI_TOKENS.EMAIL_LOG_REPOSITORY, emailLogRepository);
  mediator.registerService(ENROLLMENT_DI_TOKENS.MAILER_SERVICE, mailerService);

  const courseRepository = mediator.resolveService<ICourseRepository>(
    COURSE_DI_TOKENS.COURSE_REPOSITORY
  );
  const userRepository = mediator.resolveService<IUserRepository>(
    AUTH_DI_TOKENS.USER_REPOSITORY
  );

  mediator.registerHandler(
    ENROLLMENT_COMMAND_TYPES.ENROLL_OR_CREATE_ORDER,
    new EnrollOrCreateOrderHandler(
      enrollmentRepository,
      emailLogRepository,
      courseRepository,
      userRepository,
      mailerService
    )
  );
  mediator.registerHandler(
    ENROLLMENT_COMMAND_TYPES.SUBMIT_PAYMENT_PROOF,
    new SubmitPaymentProofHandler(
      enrollmentRepository,
      emailLogRepository,
      userRepository,
      mailerService
    )
  );
  mediator.registerHandler(
    ENROLLMENT_COMMAND_TYPES.VERIFY_PAYMENT_ORDER,
    new VerifyPaymentOrderHandler(enrollmentRepository, emailLogRepository, mailerService)
  );
  mediator.registerHandler(
    ENROLLMENT_COMMAND_TYPES.REJECT_PAYMENT_ORDER,
    new RejectPaymentOrderHandler(enrollmentRepository, emailLogRepository, mailerService)
  );
  mediator.registerHandler(
    ENROLLMENT_COMMAND_TYPES.DISBURSE_CREATOR_PAYOUT,
    new DisburseCreatorPayoutHandler(enrollmentRepository, emailLogRepository, mailerService)
  );
  mediator.registerHandler(
    ENROLLMENT_COMMAND_TYPES.COMPLETE_LESSON,
    new CompleteLessonHandler(enrollmentRepository, courseRepository, userRepository)
  );

  mediator.registerHandler(
    ENROLLMENT_QUERY_TYPES.LIST_LEARNER_DASHBOARD,
    new ListLearnerDashboardHandler(enrollmentRepository)
  );
  mediator.registerHandler(
    ENROLLMENT_QUERY_TYPES.GET_CLASSROOM_STATE,
    new GetClassroomStateHandler(courseRepository, enrollmentRepository)
  );
  mediator.registerHandler(
    ENROLLMENT_QUERY_TYPES.LIST_PAYMENT_ORDERS,
    new ListPaymentOrdersHandler(enrollmentRepository)
  );
  mediator.registerHandler(
    ENROLLMENT_QUERY_TYPES.LIST_CREATOR_PAYOUTS,
    new ListCreatorPayoutsHandler(enrollmentRepository)
  );
  mediator.registerHandler(
    ENROLLMENT_QUERY_TYPES.GET_PAYMENT_ORDER_BY_ID,
    new GetPaymentOrderByIdHandler(enrollmentRepository)
  );
  mediator.registerHandler(
    ENROLLMENT_QUERY_TYPES.GET_EMAIL_LOG_BY_ORDER,
    new GetEmailLogByOrderHandler(enrollmentRepository, emailLogRepository)
  );
  mediator.registerHandler(
    ENROLLMENT_QUERY_TYPES.GET_CERTIFICATE_BY_CODE,
    new GetCertificateByCodeHandler(enrollmentRepository)
  );
}
