import type { UserRole } from '@/shared/constants/platform';
import { AppError } from '@/shared/domain/AppError';
import type { IRequest, IRequestHandler } from '@/shared/mediator/Mediator';
import { canManageCourses } from '@/modules/auth/domain/User';
import type {
  BankAccountConfig,
  CourseDetail,
  CourseFilterInput,
  CourseSummary,
  CreatorBankAccountEntity,
  ICourseRepository,
} from '@/modules/course/domain/Course';

export const COURSE_QUERY_TYPES = {
  LIST_PUBLISHED: 'course.list_published',
  LIST_PUBLISHED_DETAILS: 'course.list_published_details',
  GET_DETAIL_BY_SLUG: 'course.get_detail_by_slug',
  LIST_MANAGEABLE: 'course.list_manageable',
  GET_BANK_ACCOUNT: 'course.get_bank_account',
  LIST_BANK_ACCOUNTS: 'course.list_bank_accounts',
} as const;

export interface ListPublishedCoursesQuery extends IRequest<CourseSummary[]> {
  readonly type: typeof COURSE_QUERY_TYPES.LIST_PUBLISHED;
  filter: CourseFilterInput;
}

export class ListPublishedCoursesHandler
  implements IRequestHandler<ListPublishedCoursesQuery, CourseSummary[]>
{
  constructor(private readonly courseRepository: ICourseRepository) {}

  async handle(query: ListPublishedCoursesQuery): Promise<CourseSummary[]> {
    return this.courseRepository.listPublishedCourses(query.filter);
  }
}

export interface ListPublishedCourseDetailsQuery extends IRequest<CourseDetail[]> {
  readonly type: typeof COURSE_QUERY_TYPES.LIST_PUBLISHED_DETAILS;
}

export class ListPublishedCourseDetailsHandler
  implements IRequestHandler<ListPublishedCourseDetailsQuery, CourseDetail[]>
{
  constructor(private readonly courseRepository: ICourseRepository) {}

  async handle(): Promise<CourseDetail[]> {
    return this.courseRepository.listPublishedCourseDetails();
  }
}

export interface GetCourseDetailBySlugQuery extends IRequest<CourseDetail | null> {
  readonly type: typeof COURSE_QUERY_TYPES.GET_DETAIL_BY_SLUG;
  slug: string;
}

export class GetCourseDetailBySlugHandler
  implements IRequestHandler<GetCourseDetailBySlugQuery, CourseDetail | null>
{
  constructor(private readonly courseRepository: ICourseRepository) {}

  async handle(query: GetCourseDetailBySlugQuery): Promise<CourseDetail | null> {
    const course = await this.courseRepository.findDetailBySlug(query.slug);
    if (!course || course.deletedAt) {
      return null;
    }
    return course;
  }
}

export interface ListManageableCoursesQuery extends IRequest<CourseDetail[]> {
  readonly type: typeof COURSE_QUERY_TYPES.LIST_MANAGEABLE;
  actorId: number;
  actorRole: UserRole;
}

export class ListManageableCoursesHandler
  implements IRequestHandler<ListManageableCoursesQuery, CourseDetail[]>
{
  constructor(private readonly courseRepository: ICourseRepository) {}

  async handle(query: ListManageableCoursesQuery): Promise<CourseDetail[]> {
    if (!canManageCourses(query.actorRole)) {
      throw new AppError(
        'Hanya Admin atau Creator yang dapat mengakses Studio Pelatihan.',
        403,
        'CREATOR_REQUIRED'
      );
    }
    return this.courseRepository.listCoursesByCreator(query.actorId);
  }
}

export interface GetCreatorBankAccountQuery extends IRequest<BankAccountConfig | null> {
  readonly type: typeof COURSE_QUERY_TYPES.GET_BANK_ACCOUNT;
  userId: number;
}

export class GetCreatorBankAccountHandler
  implements IRequestHandler<GetCreatorBankAccountQuery, BankAccountConfig | null>
{
  constructor(private readonly courseRepository: ICourseRepository) {}

  async handle(query: GetCreatorBankAccountQuery): Promise<BankAccountConfig | null> {
    return this.courseRepository.getCreatorBankAccount(query.userId);
  }
}

export interface ListCreatorBankAccountsQuery
  extends IRequest<CreatorBankAccountEntity[]> {
  readonly type: typeof COURSE_QUERY_TYPES.LIST_BANK_ACCOUNTS;
  userId: number;
}

export class ListCreatorBankAccountsHandler
  implements IRequestHandler<ListCreatorBankAccountsQuery, CreatorBankAccountEntity[]>
{
  constructor(private readonly courseRepository: ICourseRepository) {}

  async handle(query: ListCreatorBankAccountsQuery): Promise<CreatorBankAccountEntity[]> {
    return this.courseRepository.listCreatorBankAccounts(query.userId);
  }
}
