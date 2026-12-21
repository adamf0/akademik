import type { Pool } from 'mysql2/promise';
import type { Mediator } from '@/shared/mediator/Mediator';
import { MysqlUserRepository } from '@/modules/auth/repository/MysqlUserRepository';
import {
  AUTH_COMMAND_TYPES,
  LoginUserHandler,
  RegisterUserHandler,
  UpdateUserProfileHandler,
  UpgradeToCreatorHandler,
} from '@/modules/auth/application/AuthCommands';
import {
  AUTH_QUERY_TYPES,
  GetPlatformContactHandler,
  GetUserByIdHandler,
} from '@/modules/auth/application/AuthQueries';

export const AUTH_DI_TOKENS = {
  USER_REPOSITORY: 'auth.user_repository',
} as const;

export function registerAuthModule(mediator: Mediator, db: Pool): void {
  const userRepository = new MysqlUserRepository(db);
  mediator.registerService(AUTH_DI_TOKENS.USER_REPOSITORY, userRepository);

  mediator.registerHandler(
    AUTH_COMMAND_TYPES.REGISTER_USER,
    new RegisterUserHandler(userRepository)
  );
  mediator.registerHandler(
    AUTH_COMMAND_TYPES.LOGIN_USER,
    new LoginUserHandler(userRepository)
  );
  mediator.registerHandler(
    AUTH_COMMAND_TYPES.UPGRADE_TO_CREATOR,
    new UpgradeToCreatorHandler(userRepository)
  );
  mediator.registerHandler(
    AUTH_COMMAND_TYPES.UPDATE_PROFILE,
    new UpdateUserProfileHandler(userRepository)
  );
  mediator.registerHandler(
    AUTH_QUERY_TYPES.GET_USER_BY_ID,
    new GetUserByIdHandler(userRepository)
  );
  mediator.registerHandler(
    AUTH_QUERY_TYPES.GET_PLATFORM_CONTACT,
    new GetPlatformContactHandler(userRepository)
  );
}
