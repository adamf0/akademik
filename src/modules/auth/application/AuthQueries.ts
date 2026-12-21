import type { IRequest, IRequestHandler } from '@/shared/mediator/Mediator';
import {
  toPublicUser,
  type IUserRepository,
  type PlatformContactInfo,
  type PublicUser,
} from '@/modules/auth/domain/User';

export const AUTH_QUERY_TYPES = {
  GET_USER_BY_ID: 'auth.get_user_by_id',
  GET_PLATFORM_CONTACT: 'auth.get_platform_contact',
} as const;

export interface GetUserByIdQuery extends IRequest<PublicUser | null> {
  readonly type: typeof AUTH_QUERY_TYPES.GET_USER_BY_ID;
  userId: number;
}

export class GetUserByIdHandler
  implements IRequestHandler<GetUserByIdQuery, PublicUser | null>
{
  constructor(private readonly userRepository: IUserRepository) {}

  async handle(query: GetUserByIdQuery): Promise<PublicUser | null> {
    const user = await this.userRepository.findById(query.userId);
    return user ? toPublicUser(user) : null;
  }
}

export interface GetPlatformContactQuery extends IRequest<PlatformContactInfo | null> {
  readonly type: typeof AUTH_QUERY_TYPES.GET_PLATFORM_CONTACT;
}

export class GetPlatformContactHandler
  implements IRequestHandler<GetPlatformContactQuery, PlatformContactInfo | null>
{
  constructor(private readonly userRepository: IUserRepository) {}

  async handle(): Promise<PlatformContactInfo | null> {
    const admin = await this.userRepository.findPrimaryAdmin();
    if (!admin) return null;
    return {
      adminName: admin.fullName,
      adminEmail: admin.email,
      adminPhone: admin.phoneNumber,
    };
  }
}
