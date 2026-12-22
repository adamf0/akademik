import {
  PRICING_TYPES,
  USER_ROLES,
  type PricingType,
  type UserRole,
} from '@/shared/constants/platform';
import { AppError } from '@/shared/domain/AppError';

export interface BankAccountConfig {
  bankName: string;
  accountNumber: string;
  accountHolderName: string;
}

export interface CreatorBankAccountEntity extends BankAccountConfig {
  id: number;
  userId: number;
  isPrimary: boolean;
  createdAt: Date;
}

export interface CourseLessonEntity {
  id: number;
  moduleId: number;
  courseId: number;
  title: string;
  summary: string | null;
  videoUrl: string;
  durationSeconds: number;
  isFreePreview: boolean;
  sortOrder: number;
  createdAt?: Date;
}

export interface CourseModuleEntity {
  id: number;
  courseId: number;
  title: string;
  sortOrder: number;
  lessons: CourseLessonEntity[];
}

export interface CourseSummary {
  id: number;
  creatorId: number;
  creatorName: string;
  creatorProfession: string | null;
  slug: string;
  title: string;
  subtitle: string;
  levelLabel: string;
  thumbnailUrl: string;
  pricingType: PricingType;
  priceIdr: number;
  isPublished: boolean;
  deletedAt: Date | null;
  moduleCount: number;
  lessonCount: number;
  freePreviewCount: number;
  totalDurationSeconds: number;
  effectiveBankAccount: BankAccountConfig | null;
  effectiveBankAccounts: BankAccountConfig[];
  createdAt: Date;
  updatedAt?: Date;
}

export interface CourseDetail extends CourseSummary {
  description: string;
  courseBankAccount: BankAccountConfig | null;
  modules: CourseModuleEntity[];
}

export interface CourseFilterInput {
  search?: string;
  pricingType?: PricingType;
  hasFreePreview?: boolean;
}

export interface CreateCourseRepoInput {
  creatorId: number;
  slug: string;
  title: string;
  subtitle: string;
  description: string;
  levelLabel: string;
  thumbnailUrl: string;
  pricingType: PricingType;
  priceIdr: number;
  bankAccount: BankAccountConfig | null;
  isPublished: boolean;
}

export interface UpdateCourseRepoInput {
  courseId: number;
  title: string;
  subtitle: string;
  description: string;
  levelLabel: string;
  thumbnailUrl: string;
  pricingType: PricingType;
  priceIdr: number;
  bankAccount: BankAccountConfig | null;
  isPublished: boolean;
}

export interface CreateLessonRepoInput {
  courseId: number;
  moduleId: number;
  title: string;
  summary: string | null;
  videoUrl: string;
  durationSeconds: number;
  isFreePreview: boolean;
  sortOrder: number;
}

export interface UpdateLessonRepoInput {
  courseId: number;
  lessonId: number;
  moduleId: number;
  title: string;
  summary: string | null;
  videoUrl: string;
  durationSeconds: number;
  isFreePreview: boolean;
}

export interface ICourseRepository {
  listCreatorBankAccounts(userId: number): Promise<CreatorBankAccountEntity[]>;
  listPlatformBankAccounts(): Promise<CreatorBankAccountEntity[]>;
  getCreatorBankAccount(userId: number): Promise<BankAccountConfig | null>;
  createCreatorBankAccount(
    userId: number,
    config: BankAccountConfig,
    isPrimary: boolean
  ): Promise<CreatorBankAccountEntity>;
  updateCreatorBankAccount(
    userId: number,
    bankAccountId: number,
    config: BankAccountConfig,
    isPrimary?: boolean
  ): Promise<CreatorBankAccountEntity>;
  deleteCreatorBankAccount(userId: number, bankAccountId: number): Promise<void>;
  upsertCreatorBankAccount(
    userId: number,
    config: BankAccountConfig
  ): Promise<BankAccountConfig>;

  listPublishedCourses(filter: CourseFilterInput): Promise<CourseSummary[]>;
  listPublishedCourseDetails(): Promise<CourseDetail[]>;
  listCoursesByCreator(creatorId: number | null): Promise<CourseDetail[]>;
  findDetailBySlug(slug: string): Promise<CourseDetail | null>;
  findDetailById(courseId: number): Promise<CourseDetail | null>;
  slugExists(slug: string, excludeCourseId?: number): Promise<boolean>;
  createCourse(input: CreateCourseRepoInput): Promise<CourseDetail>;
  updateCourse(input: UpdateCourseRepoInput): Promise<CourseDetail>;
  deleteCourse(courseId: number): Promise<void>;
  createModule(courseId: number, title: string, sortOrder: number): Promise<CourseModuleEntity>;
  updateModule(courseId: number, moduleId: number, title: string): Promise<CourseModuleEntity>;
  deleteModule(courseId: number, moduleId: number): Promise<void>;
  createLesson(input: CreateLessonRepoInput): Promise<CourseLessonEntity>;
  updateLesson(input: UpdateLessonRepoInput): Promise<CourseLessonEntity>;
  updateLessonPreview(
    courseId: number,
    lessonId: number,
    isFreePreview: boolean
  ): Promise<CourseLessonEntity>;
  deleteLesson(courseId: number, lessonId: number): Promise<void>;
  findLessonById(lessonId: number): Promise<CourseLessonEntity | null>;
}

function isValidBankConfig(config: BankAccountConfig | null): config is BankAccountConfig {
  return Boolean(
    config &&
      config.bankName.trim() &&
      config.accountNumber.trim() &&
      config.accountHolderName.trim()
  );
}

function cleanBankConfig(config: BankAccountConfig): BankAccountConfig {
  return {
    bankName: config.bankName.trim(),
    accountNumber: config.accountNumber.trim(),
    accountHolderName: config.accountHolderName.trim(),
  };
}

export function resolveTransferBankAccounts(
  courseBank: BankAccountConfig | null,
  creatorBanks: BankAccountConfig[]
): BankAccountConfig[] {
  if (isValidBankConfig(courseBank)) {
    return [cleanBankConfig(courseBank)];
  }
  return creatorBanks.filter(isValidBankConfig).map(cleanBankConfig);
}

export function resolveTransferBankAccount(
  courseBank: BankAccountConfig | null,
  creatorDefaultBank: BankAccountConfig | null
): BankAccountConfig | null {
  const list = resolveTransferBankAccounts(
    courseBank,
    creatorDefaultBank ? [creatorDefaultBank] : []
  );
  return list[0] ?? null;
}

export function normalizeCoursePricing(
  pricingType: PricingType,
  rawPriceIdr: number,
  effectiveBankAccount: BankAccountConfig | null
): number {
  if (pricingType === PRICING_TYPES.FREE) {
    return 0;
  }
  const cleanPrice = Math.round(rawPriceIdr);
  if (!Number.isFinite(cleanPrice) || cleanPrice < 10000) {
    throw new AppError(
      'Harga pelatihan berbayar minimal Rp10.000 agar tetap realistis dan ramah di kantong.',
      400,
      'INVALID_COURSE_PRICE'
    );
  }
  if (!effectiveBankAccount) {
    throw new AppError(
      'Konfigurasi rekening bank wajib diisi pada tab Rekening terlebih dahulu sebelum membuat kelas berbayar.',
      400,
      'BANK_ACCOUNT_REQUIRED'
    );
  }
  return cleanPrice;
}

export function assertCanManageCourse(
  actorId: number,
  actorRole: UserRole,
  courseCreatorId: number
): void {
  if (
    (actorRole === USER_ROLES.ADMIN || actorRole === USER_ROLES.CREATOR) &&
    actorId === courseCreatorId
  ) {
    return;
  }
  throw new AppError(
    'Anda tidak memiliki izin untuk mengubah pelatihan ini.',
    403,
    'COURSE_FORBIDDEN'
  );
}
