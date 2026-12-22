import type { Pool } from 'mysql2/promise';
import type { Mediator } from '@/shared/mediator/Mediator';
import { MysqlCourseRepository } from '@/modules/course/repository/MysqlCourseRepository';
import {
  AddCourseLessonHandler,
  AddCourseModuleHandler,
  AddCreatorBankAccountHandler,
  COURSE_COMMAND_TYPES,
  CreateCourseHandler,
  DeleteCourseHandler,
  DeleteCourseLessonHandler,
  DeleteCourseModuleHandler,
  DeleteCreatorBankAccountHandler,
  ToggleLessonPreviewHandler,
  UpdateCourseHandler,
  UpdateCourseLessonHandler,
  UpdateCourseModuleHandler,
  UpdateCreatorBankAccountHandler,
  UpsertCreatorBankAccountHandler,
} from '@/modules/course/application/CourseCommands';
import {
  COURSE_QUERY_TYPES,
  GetCourseDetailBySlugHandler,
  GetCreatorBankAccountHandler,
  ListCreatorBankAccountsHandler,
  ListManageableCoursesHandler,
  ListPublishedCourseDetailsHandler,
  ListPublishedCoursesHandler,
} from '@/modules/course/application/CourseQueries';

export const COURSE_DI_TOKENS = {
  COURSE_REPOSITORY: 'course.course_repository',
} as const;

export function registerCourseModule(mediator: Mediator, db: Pool): void {
  const courseRepository = new MysqlCourseRepository(db);
  mediator.registerService(COURSE_DI_TOKENS.COURSE_REPOSITORY, courseRepository);

  mediator.registerHandler(
    COURSE_COMMAND_TYPES.UPSERT_BANK_ACCOUNT,
    new UpsertCreatorBankAccountHandler(courseRepository)
  );
  mediator.registerHandler(
    COURSE_COMMAND_TYPES.ADD_BANK_ACCOUNT,
    new AddCreatorBankAccountHandler(courseRepository)
  );
  mediator.registerHandler(
    COURSE_COMMAND_TYPES.UPDATE_BANK_ACCOUNT,
    new UpdateCreatorBankAccountHandler(courseRepository)
  );
  mediator.registerHandler(
    COURSE_COMMAND_TYPES.DELETE_BANK_ACCOUNT,
    new DeleteCreatorBankAccountHandler(courseRepository)
  );
  mediator.registerHandler(
    COURSE_COMMAND_TYPES.CREATE_COURSE,
    new CreateCourseHandler(courseRepository)
  );
  mediator.registerHandler(
    COURSE_COMMAND_TYPES.UPDATE_COURSE,
    new UpdateCourseHandler(courseRepository)
  );
  mediator.registerHandler(
    COURSE_COMMAND_TYPES.DELETE_COURSE,
    new DeleteCourseHandler(courseRepository)
  );
  mediator.registerHandler(
    COURSE_COMMAND_TYPES.ADD_MODULE,
    new AddCourseModuleHandler(courseRepository)
  );
  mediator.registerHandler(
    COURSE_COMMAND_TYPES.UPDATE_MODULE,
    new UpdateCourseModuleHandler(courseRepository)
  );
  mediator.registerHandler(
    COURSE_COMMAND_TYPES.DELETE_MODULE,
    new DeleteCourseModuleHandler(courseRepository)
  );
  mediator.registerHandler(
    COURSE_COMMAND_TYPES.ADD_LESSON,
    new AddCourseLessonHandler(courseRepository)
  );
  mediator.registerHandler(
    COURSE_COMMAND_TYPES.UPDATE_LESSON,
    new UpdateCourseLessonHandler(courseRepository)
  );
  mediator.registerHandler(
    COURSE_COMMAND_TYPES.TOGGLE_LESSON_PREVIEW,
    new ToggleLessonPreviewHandler(courseRepository)
  );
  mediator.registerHandler(
    COURSE_COMMAND_TYPES.DELETE_LESSON,
    new DeleteCourseLessonHandler(courseRepository)
  );

  mediator.registerHandler(
    COURSE_QUERY_TYPES.LIST_PUBLISHED,
    new ListPublishedCoursesHandler(courseRepository)
  );
  mediator.registerHandler(
    COURSE_QUERY_TYPES.LIST_PUBLISHED_DETAILS,
    new ListPublishedCourseDetailsHandler(courseRepository)
  );
  mediator.registerHandler(
    COURSE_QUERY_TYPES.GET_DETAIL_BY_SLUG,
    new GetCourseDetailBySlugHandler(courseRepository)
  );
  mediator.registerHandler(
    COURSE_QUERY_TYPES.LIST_MANAGEABLE,
    new ListManageableCoursesHandler(courseRepository)
  );
  mediator.registerHandler(
    COURSE_QUERY_TYPES.GET_BANK_ACCOUNT,
    new GetCreatorBankAccountHandler(courseRepository)
  );
  mediator.registerHandler(
    COURSE_QUERY_TYPES.LIST_BANK_ACCOUNTS,
    new ListCreatorBankAccountsHandler(courseRepository)
  );
}
