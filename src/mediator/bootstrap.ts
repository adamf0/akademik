import { getDatabasePool } from '@/shared/infrastructure/db';
import { Mediator } from '@/shared/mediator/Mediator';
import { registerAuthModule } from '@/modules/auth/mediator/registerAuthModule';
import { registerCourseModule } from '@/modules/course/mediator/registerCourseModule';
import { registerEnrollmentModule } from '@/modules/enrollment/mediator/registerEnrollmentModule';

let sharedMediator: Mediator | null = null;

/**
 * Composition Root (Mediator Layer):
 * Mendaftarkan seluruh modul, repository, service, dan CQRS handler ke satu Mediator.
 */
export function getMediator(): Mediator {
  if (!sharedMediator) {
    const db = getDatabasePool();
    const mediator = new Mediator();

    registerAuthModule(mediator, db);
    registerCourseModule(mediator, db);
    registerEnrollmentModule(mediator, db);

    sharedMediator = mediator;
  }
  return sharedMediator;
}
