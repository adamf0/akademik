import {
  DEFAULT_COURSE_THUMBNAIL,
  PRICING_TYPES,
  type PricingType,
  type UserRole,
} from '@/shared/constants/platform';
import { AppError } from '@/shared/domain/AppError';
import { resolvePlayableVideo, slugifyText } from '@/shared/utils/formatters';
import { sanitizeLessonHtml } from '@/shared/utils/sanitizeLessonHtml';
import type { IRequest, IRequestHandler } from '@/shared/mediator/Mediator';
import { canManageCourses } from '@/modules/auth/domain/User';
import {
  assertCanManageCourse,
  normalizeCoursePricing,
  resolveTransferBankAccount,
  type BankAccountConfig,
  type CourseDetail,
  type CourseLessonEntity,
  type CourseModuleEntity,
  type CreatorBankAccountEntity,
  type ICourseRepository,
} from '@/modules/course/domain/Course';

export const COURSE_COMMAND_TYPES = {
  UPSERT_BANK_ACCOUNT: 'course.upsert_bank_account',
  ADD_BANK_ACCOUNT: 'course.add_bank_account',
  UPDATE_BANK_ACCOUNT: 'course.update_bank_account',
  DELETE_BANK_ACCOUNT: 'course.delete_bank_account',
  CREATE_COURSE: 'course.create',
  UPDATE_COURSE: 'course.update',
  DELETE_COURSE: 'course.delete',
  ADD_MODULE: 'course.add_module',
  UPDATE_MODULE: 'course.update_module',
  DELETE_MODULE: 'course.delete_module',
  ADD_LESSON: 'course.add_lesson',
  UPDATE_LESSON: 'course.update_lesson',
  TOGGLE_LESSON_PREVIEW: 'course.toggle_lesson_preview',
  DELETE_LESSON: 'course.delete_lesson',
} as const;

export interface UpsertCreatorBankAccountCommand extends IRequest<BankAccountConfig> {
  readonly type: typeof COURSE_COMMAND_TYPES.UPSERT_BANK_ACCOUNT;
  actorId: number;
  actorRole: UserRole;
  bankName: string;
  accountNumber: string;
  accountHolderName: string;
}

export class UpsertCreatorBankAccountHandler
  implements IRequestHandler<UpsertCreatorBankAccountCommand, BankAccountConfig>
{
  constructor(private readonly courseRepository: ICourseRepository) {}

  async handle(command: UpsertCreatorBankAccountCommand): Promise<BankAccountConfig> {
    if (!canManageCourses(command.actorRole)) {
      throw new AppError(
        'Hanya Admin atau Creator yang dapat mengatur konfigurasi rekening bank.',
        403,
        'CREATOR_REQUIRED'
      );
    }
    return this.courseRepository.upsertCreatorBankAccount(command.actorId, {
      bankName: command.bankName,
      accountNumber: command.accountNumber,
      accountHolderName: command.accountHolderName,
    });
  }
}

export interface AddCreatorBankAccountCommand extends IRequest<CreatorBankAccountEntity> {
  readonly type: typeof COURSE_COMMAND_TYPES.ADD_BANK_ACCOUNT;
  actorId: number;
  actorRole: UserRole;
  bankName: string;
  accountNumber: string;
  accountHolderName: string;
  isPrimary?: boolean;
}

export class AddCreatorBankAccountHandler
  implements IRequestHandler<AddCreatorBankAccountCommand, CreatorBankAccountEntity>
{
  constructor(private readonly courseRepository: ICourseRepository) {}

  async handle(command: AddCreatorBankAccountCommand): Promise<CreatorBankAccountEntity> {
    if (!canManageCourses(command.actorRole)) {
      throw new AppError(
        'Hanya Admin atau Creator yang dapat menambahkan rekening tujuan transfer.',
        403,
        'CREATOR_REQUIRED'
      );
    }
    return this.courseRepository.createCreatorBankAccount(
      command.actorId,
      {
        bankName: command.bankName,
        accountNumber: command.accountNumber,
        accountHolderName: command.accountHolderName,
      },
      Boolean(command.isPrimary)
    );
  }
}

export interface UpdateCreatorBankAccountCommand extends IRequest<CreatorBankAccountEntity> {
  readonly type: typeof COURSE_COMMAND_TYPES.UPDATE_BANK_ACCOUNT;
  actorId: number;
  actorRole: UserRole;
  bankAccountId: number;
  bankName: string;
  accountNumber: string;
  accountHolderName: string;
  isPrimary?: boolean;
}

export class UpdateCreatorBankAccountHandler
  implements IRequestHandler<UpdateCreatorBankAccountCommand, CreatorBankAccountEntity>
{
  constructor(private readonly courseRepository: ICourseRepository) {}

  async handle(
    command: UpdateCreatorBankAccountCommand
  ): Promise<CreatorBankAccountEntity> {
    if (!canManageCourses(command.actorRole)) {
      throw new AppError(
        'Hanya Admin atau Creator yang dapat mengubah rekening tujuan transfer.',
        403,
        'CREATOR_REQUIRED'
      );
    }
    return this.courseRepository.updateCreatorBankAccount(
      command.actorId,
      command.bankAccountId,
      {
        bankName: command.bankName,
        accountNumber: command.accountNumber,
        accountHolderName: command.accountHolderName,
      },
      command.isPrimary
    );
  }
}

export interface DeleteCreatorBankAccountCommand extends IRequest<{ deleted: true }> {
  readonly type: typeof COURSE_COMMAND_TYPES.DELETE_BANK_ACCOUNT;
  actorId: number;
  actorRole: UserRole;
  bankAccountId: number;
}

export class DeleteCreatorBankAccountHandler
  implements IRequestHandler<DeleteCreatorBankAccountCommand, { deleted: true }>
{
  constructor(private readonly courseRepository: ICourseRepository) {}

  async handle(command: DeleteCreatorBankAccountCommand): Promise<{ deleted: true }> {
    if (!canManageCourses(command.actorRole)) {
      throw new AppError(
        'Hanya Admin atau Creator yang dapat menghapus rekening tujuan transfer.',
        403,
        'CREATOR_REQUIRED'
      );
    }
    await this.courseRepository.deleteCreatorBankAccount(
      command.actorId,
      command.bankAccountId
    );
    return { deleted: true };
  }
}

export interface CreateCourseCommand extends IRequest<CourseDetail> {
  readonly type: typeof COURSE_COMMAND_TYPES.CREATE_COURSE;
  actorId: number;
  actorRole: UserRole;
  title: string;
  subtitle: string;
  description: string;
  levelLabel: string;
  thumbnailUrl?: string;
  pricingType: PricingType;
  priceIdr: number;
  bankAccount?: BankAccountConfig | null;
  isPublished?: boolean;
}

export class CreateCourseHandler
  implements IRequestHandler<CreateCourseCommand, CourseDetail>
{
  constructor(private readonly courseRepository: ICourseRepository) {}

  async handle(command: CreateCourseCommand): Promise<CourseDetail> {
    if (!canManageCourses(command.actorRole)) {
      throw new AppError(
        'Hanya Admin atau Creator yang dapat membuat pelatihan.',
        403,
        'CREATOR_REQUIRED'
      );
    }

    const creatorDefaultBank = await this.courseRepository.getCreatorBankAccount(command.actorId);
    const effectiveBank = resolveTransferBankAccount(
      command.bankAccount ?? null,
      creatorDefaultBank
    );
    const normalizedPrice = normalizeCoursePricing(
      command.pricingType,
      command.priceIdr,
      effectiveBank
    );

    const baseSlug = slugifyText(command.title);
    let uniqueSlug = baseSlug;
    let attempt = 2;
    while (await this.courseRepository.slugExists(uniqueSlug)) {
      uniqueSlug = `${baseSlug}-${attempt}`;
      attempt += 1;
    }

    const thumbnailUrl = command.thumbnailUrl?.trim() || DEFAULT_COURSE_THUMBNAIL;

    return this.courseRepository.createCourse({
      creatorId: command.actorId,
      slug: uniqueSlug,
      title: command.title,
      subtitle: command.subtitle,
      description: command.description,
      levelLabel: command.levelLabel,
      thumbnailUrl,
      pricingType: command.pricingType,
      priceIdr: normalizedPrice,
      bankAccount: command.bankAccount ?? null,
      isPublished: command.isPublished ?? true,
    });
  }
}

export interface UpdateCourseCommand extends IRequest<CourseDetail> {
  readonly type: typeof COURSE_COMMAND_TYPES.UPDATE_COURSE;
  actorId: number;
  actorRole: UserRole;
  courseId: number;
  title: string;
  subtitle: string;
  description: string;
  levelLabel: string;
  thumbnailUrl: string;
  pricingType: PricingType;
  priceIdr: number;
  bankAccount?: BankAccountConfig | null;
  isPublished: boolean;
}

export class UpdateCourseHandler
  implements IRequestHandler<UpdateCourseCommand, CourseDetail>
{
  constructor(private readonly courseRepository: ICourseRepository) {}

  async handle(command: UpdateCourseCommand): Promise<CourseDetail> {
    const existing = await this.courseRepository.findDetailById(command.courseId);
    if (!existing || existing.deletedAt) {
      throw new AppError('Pelatihan tidak ditemukan.', 404, 'COURSE_NOT_FOUND');
    }

    assertCanManageCourse(command.actorId, command.actorRole, existing.creatorId);

    const creatorDefaultBank = await this.courseRepository.getCreatorBankAccount(
      existing.creatorId
    );
    const effectiveBank = resolveTransferBankAccount(
      command.bankAccount ?? null,
      creatorDefaultBank
    );
    const normalizedPrice = normalizeCoursePricing(
      command.pricingType,
      command.priceIdr,
      effectiveBank
    );

    return this.courseRepository.updateCourse({
      courseId: command.courseId,
      title: command.title,
      subtitle: command.subtitle,
      description: command.description,
      levelLabel: command.levelLabel,
      thumbnailUrl: command.thumbnailUrl.trim() || DEFAULT_COURSE_THUMBNAIL,
      pricingType: command.pricingType,
      priceIdr: normalizedPrice,
      bankAccount: command.bankAccount ?? null,
      isPublished: command.isPublished,
    });
  }
}

export interface DeleteCourseCommand extends IRequest<{ deleted: true }> {
  readonly type: typeof COURSE_COMMAND_TYPES.DELETE_COURSE;
  actorId: number;
  actorRole: UserRole;
  courseId: number;
}

export class DeleteCourseHandler
  implements IRequestHandler<DeleteCourseCommand, { deleted: true }>
{
  constructor(private readonly courseRepository: ICourseRepository) {}

  async handle(command: DeleteCourseCommand): Promise<{ deleted: true }> {
    const existing = await this.courseRepository.findDetailById(command.courseId);
    if (!existing || existing.deletedAt) {
      throw new AppError('Pelatihan tidak ditemukan.', 404, 'COURSE_NOT_FOUND');
    }
    assertCanManageCourse(command.actorId, command.actorRole, existing.creatorId);
    await this.courseRepository.deleteCourse(command.courseId);
    return { deleted: true };
  }
}

export interface AddCourseModuleCommand extends IRequest<CourseModuleEntity> {
  readonly type: typeof COURSE_COMMAND_TYPES.ADD_MODULE;
  actorId: number;
  actorRole: UserRole;
  courseId: number;
  title: string;
}

export class AddCourseModuleHandler
  implements IRequestHandler<AddCourseModuleCommand, CourseModuleEntity>
{
  constructor(private readonly courseRepository: ICourseRepository) {}

  async handle(command: AddCourseModuleCommand): Promise<CourseModuleEntity> {
    const existing = await this.courseRepository.findDetailById(command.courseId);
    if (!existing || existing.deletedAt) {
      throw new AppError('Pelatihan tidak ditemukan.', 404, 'COURSE_NOT_FOUND');
    }
    assertCanManageCourse(command.actorId, command.actorRole, existing.creatorId);
    const nextOrder = existing.modules.length + 1;
    return this.courseRepository.createModule(command.courseId, command.title, nextOrder);
  }
}

export interface UpdateCourseModuleCommand extends IRequest<CourseModuleEntity> {
  readonly type: typeof COURSE_COMMAND_TYPES.UPDATE_MODULE;
  actorId: number;
  actorRole: UserRole;
  courseId: number;
  moduleId: number;
  title: string;
}

export class UpdateCourseModuleHandler
  implements IRequestHandler<UpdateCourseModuleCommand, CourseModuleEntity>
{
  constructor(private readonly courseRepository: ICourseRepository) {}

  async handle(command: UpdateCourseModuleCommand): Promise<CourseModuleEntity> {
    const existing = await this.courseRepository.findDetailById(command.courseId);
    if (!existing || existing.deletedAt) {
      throw new AppError('Pelatihan tidak ditemukan.', 404, 'COURSE_NOT_FOUND');
    }
    assertCanManageCourse(command.actorId, command.actorRole, existing.creatorId);
    const targetModule = existing.modules.find((m) => m.id === command.moduleId);
    if (!targetModule) {
      throw new AppError('Modul tidak ditemukan pada pelatihan ini.', 404, 'MODULE_NOT_FOUND');
    }
    return this.courseRepository.updateModule(
      command.courseId,
      command.moduleId,
      command.title
    );
  }
}

export interface DeleteCourseModuleCommand extends IRequest<{ deleted: true }> {
  readonly type: typeof COURSE_COMMAND_TYPES.DELETE_MODULE;
  actorId: number;
  actorRole: UserRole;
  courseId: number;
  moduleId: number;
}

export class DeleteCourseModuleHandler
  implements IRequestHandler<DeleteCourseModuleCommand, { deleted: true }>
{
  constructor(private readonly courseRepository: ICourseRepository) {}

  async handle(command: DeleteCourseModuleCommand): Promise<{ deleted: true }> {
    const existing = await this.courseRepository.findDetailById(command.courseId);
    if (!existing || existing.deletedAt) {
      throw new AppError('Pelatihan tidak ditemukan.', 404, 'COURSE_NOT_FOUND');
    }
    assertCanManageCourse(command.actorId, command.actorRole, existing.creatorId);
    await this.courseRepository.deleteModule(command.courseId, command.moduleId);
    return { deleted: true };
  }
}

export interface AddCourseLessonCommand extends IRequest<CourseLessonEntity> {
  readonly type: typeof COURSE_COMMAND_TYPES.ADD_LESSON;
  actorId: number;
  actorRole: UserRole;
  courseId: number;
  moduleId: number;
  title: string;
  summary?: string;
  videoUrl: string;
  durationSeconds: number;
  isFreePreview: boolean;
}

export class AddCourseLessonHandler
  implements IRequestHandler<AddCourseLessonCommand, CourseLessonEntity>
{
  constructor(private readonly courseRepository: ICourseRepository) {}

  async handle(command: AddCourseLessonCommand): Promise<CourseLessonEntity> {
    const existing = await this.courseRepository.findDetailById(command.courseId);
    if (!existing || existing.deletedAt) {
      throw new AppError('Pelatihan tidak ditemukan.', 404, 'COURSE_NOT_FOUND');
    }
    assertCanManageCourse(command.actorId, command.actorRole, existing.creatorId);

    const targetModule = existing.modules.find((m) => m.id === command.moduleId);
    if (!targetModule) {
      throw new AppError('Modul tidak ditemukan pada pelatihan ini.', 404, 'MODULE_NOT_FOUND');
    }

    const effectivePreview =
      existing.pricingType === PRICING_TYPES.FREE ? true : command.isFreePreview;

    const normalizedVideo = resolvePlayableVideo(command.videoUrl);
    const nextOrder = targetModule.lessons.length + 1;
    return this.courseRepository.createLesson({
      courseId: command.courseId,
      moduleId: command.moduleId,
      title: command.title,
      summary: sanitizeLessonHtml(command.summary),
      videoUrl: normalizedVideo.url,
      durationSeconds: Math.max(1, Math.round(command.durationSeconds)),
      isFreePreview: effectivePreview,
      sortOrder: nextOrder,
    });
  }
}

export interface UpdateCourseLessonCommand extends IRequest<CourseLessonEntity> {
  readonly type: typeof COURSE_COMMAND_TYPES.UPDATE_LESSON;
  actorId: number;
  actorRole: UserRole;
  courseId: number;
  lessonId: number;
  moduleId: number;
  title: string;
  summary?: string;
  videoUrl: string;
  durationSeconds: number;
  isFreePreview: boolean;
}

export class UpdateCourseLessonHandler
  implements IRequestHandler<UpdateCourseLessonCommand, CourseLessonEntity>
{
  constructor(private readonly courseRepository: ICourseRepository) {}

  async handle(command: UpdateCourseLessonCommand): Promise<CourseLessonEntity> {
    const existing = await this.courseRepository.findDetailById(command.courseId);
    if (!existing || existing.deletedAt) {
      throw new AppError('Pelatihan tidak ditemukan.', 404, 'COURSE_NOT_FOUND');
    }
    assertCanManageCourse(command.actorId, command.actorRole, existing.creatorId);

    const targetModule = existing.modules.find((m) => m.id === command.moduleId);
    if (!targetModule) {
      throw new AppError('Modul tidak ditemukan pada pelatihan ini.', 404, 'MODULE_NOT_FOUND');
    }

    const effectivePreview =
      existing.pricingType === PRICING_TYPES.FREE ? true : command.isFreePreview;
    const normalizedVideo = resolvePlayableVideo(command.videoUrl);

    return this.courseRepository.updateLesson({
      courseId: command.courseId,
      lessonId: command.lessonId,
      moduleId: command.moduleId,
      title: command.title,
      summary: sanitizeLessonHtml(command.summary),
      videoUrl: normalizedVideo.url,
      durationSeconds: Math.max(1, Math.round(command.durationSeconds)),
      isFreePreview: effectivePreview,
    });
  }
}

export interface ToggleLessonPreviewCommand extends IRequest<CourseLessonEntity> {
  readonly type: typeof COURSE_COMMAND_TYPES.TOGGLE_LESSON_PREVIEW;
  actorId: number;
  actorRole: UserRole;
  courseId: number;
  lessonId: number;
  isFreePreview: boolean;
}

export class ToggleLessonPreviewHandler
  implements IRequestHandler<ToggleLessonPreviewCommand, CourseLessonEntity>
{
  constructor(private readonly courseRepository: ICourseRepository) {}

  async handle(command: ToggleLessonPreviewCommand): Promise<CourseLessonEntity> {
    const existing = await this.courseRepository.findDetailById(command.courseId);
    if (!existing || existing.deletedAt) {
      throw new AppError('Pelatihan tidak ditemukan.', 404, 'COURSE_NOT_FOUND');
    }
    assertCanManageCourse(command.actorId, command.actorRole, existing.creatorId);
    const effectivePreview =
      existing.pricingType === PRICING_TYPES.FREE ? true : command.isFreePreview;
    return this.courseRepository.updateLessonPreview(
      command.courseId,
      command.lessonId,
      effectivePreview
    );
  }
}

export interface DeleteCourseLessonCommand extends IRequest<{ deleted: true }> {
  readonly type: typeof COURSE_COMMAND_TYPES.DELETE_LESSON;
  actorId: number;
  actorRole: UserRole;
  courseId: number;
  lessonId: number;
}

export class DeleteCourseLessonHandler
  implements IRequestHandler<DeleteCourseLessonCommand, { deleted: true }>
{
  constructor(private readonly courseRepository: ICourseRepository) {}

  async handle(command: DeleteCourseLessonCommand): Promise<{ deleted: true }> {
    const existing = await this.courseRepository.findDetailById(command.courseId);
    if (!existing || existing.deletedAt) {
      throw new AppError('Pelatihan tidak ditemukan.', 404, 'COURSE_NOT_FOUND');
    }
    assertCanManageCourse(command.actorId, command.actorRole, existing.creatorId);
    await this.courseRepository.deleteLesson(command.courseId, command.lessonId);
    return { deleted: true };
  }
}
