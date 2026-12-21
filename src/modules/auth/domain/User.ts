import type { UserRole } from '@/shared/constants/platform';

export interface UserEntity {
  id: number;
  fullName: string;
  email: string;
  passwordHash: string;
  role: UserRole;
  phoneNumber: string | null;
  professionLabel: string | null;
  institutionName: string | null;
  city: string | null;
  bio: string | null;
  profileCompleted: boolean;
  creatorFeeAgreedAt: Date | null;
  createdAt: Date;
}

export interface PublicUser {
  id: number;
  fullName: string;
  email: string;
  role: UserRole;
  phoneNumber: string | null;
  professionLabel: string | null;
  institutionName: string | null;
  city: string | null;
  bio: string | null;
  profileCompleted: boolean;
  creatorFeeAgreedAt: Date | null;
  createdAt: Date;
}

export interface PlatformContactInfo {
  adminName: string;
  adminEmail: string;
  adminPhone: string | null;
}

export interface CreateUserInput {
  fullName: string;
  email: string;
  passwordHash: string;
  role: UserRole;
  phoneNumber?: string | null;
  professionLabel: string | null;
  institutionName?: string | null;
  city?: string | null;
  bio: string | null;
  profileCompleted?: boolean;
  creatorFeeAgreedAt?: Date | null;
}

export interface UpdateUserProfileInput {
  fullName: string;
  phoneNumber: string | null;
  professionLabel: string | null;
  institutionName: string | null;
  city: string | null;
  bio: string | null;
  profileCompleted: boolean;
}

export interface IUserRepository {
  findByEmail(email: string): Promise<UserEntity | null>;
  findById(userId: number): Promise<UserEntity | null>;
  findPrimaryAdmin(): Promise<UserEntity | null>;
  create(input: CreateUserInput): Promise<UserEntity>;
  updateRole(userId: number, role: UserRole, creatorFeeAgreed?: boolean): Promise<UserEntity>;
  updateProfile(userId: number, input: UpdateUserProfileInput): Promise<UserEntity>;
}

export function toPublicUser(user: UserEntity): PublicUser {
  return {
    id: user.id,
    fullName: user.fullName,
    email: user.email,
    role: user.role,
    phoneNumber: user.phoneNumber,
    professionLabel: user.professionLabel,
    institutionName: user.institutionName,
    city: user.city,
    bio: user.bio,
    profileCompleted: user.profileCompleted,
    creatorFeeAgreedAt: user.creatorFeeAgreedAt,
    createdAt: user.createdAt,
  };
}

export function canManageCourses(role: UserRole): boolean {
  return role === 'CREATOR' || role === 'ADMIN';
}

export function isCreatorPersonalInfoComplete(
  profile: Pick<PublicUser, 'fullName' | 'phoneNumber' | 'professionLabel' | 'city' | 'bio'>
): boolean {
  return Boolean(
    profile.fullName.trim().length >= 2 &&
      (profile.phoneNumber?.trim().length ?? 0) >= 8 &&
      (profile.professionLabel?.trim().length ?? 0) >= 2 &&
      (profile.city?.trim().length ?? 0) >= 2 &&
      (profile.bio?.trim().length ?? 0) >= 15
  );
}

export function needsCreatorOnboarding(
  user: PublicUser,
  bankAccountsCount: number
): boolean {
  if (user.role !== 'CREATOR') {
    return false;
  }
  return !user.profileCompleted || !isCreatorPersonalInfoComplete(user) || bankAccountsCount === 0;
}
