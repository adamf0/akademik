import { USER_ROLES } from '@/shared/constants/platform';
import { AppError } from '@/shared/domain/AppError';
import {
  createSessionToken,
  hashPassword,
  verifyPassword,
} from '@/shared/infrastructure/security';
import type { IRequest, IRequestHandler } from '@/shared/mediator/Mediator';
import {
  isCreatorPersonalInfoComplete,
  toPublicUser,
  type IUserRepository,
  type PublicUser,
} from '@/modules/auth/domain/User';

export const AUTH_COMMAND_TYPES = {
  REGISTER_USER: 'auth.register_user',
  LOGIN_USER: 'auth.login_user',
  UPGRADE_TO_CREATOR: 'auth.upgrade_to_creator',
  UPDATE_PROFILE: 'auth.update_profile',
} as const;

export interface AuthSessionResult {
  user: PublicUser;
  sessionToken: string;
}

export interface RegisterUserCommand extends IRequest<AuthSessionResult> {
  readonly type: typeof AUTH_COMMAND_TYPES.REGISTER_USER;
  fullName: string;
  email: string;
  password: string;
  registerAsCreator: boolean;
  acceptedCreatorFeeTerms?: boolean;
  professionLabel?: string;
}

export class RegisterUserHandler
  implements IRequestHandler<RegisterUserCommand, AuthSessionResult>
{
  constructor(private readonly userRepository: IUserRepository) {}

  async handle(command: RegisterUserCommand): Promise<AuthSessionResult> {
    const normalizedEmail = command.email.toLowerCase().trim();
    const existing = await this.userRepository.findByEmail(normalizedEmail);
    if (existing) {
      throw new AppError(
        'Email sudah terdaftar. Silakan masuk menggunakan akun Anda.',
        409,
        'EMAIL_ALREADY_EXISTS'
      );
    }

    if (command.registerAsCreator && command.acceptedCreatorFeeTerms !== true) {
      throw new AppError(
        'Anda wajib menyetujui ketentuan biaya aplikasi 10% dan pembayaran terpusat ke rekening Admin sebelum mendaftar sebagai Creator.',
        400,
        'CREATOR_FEE_TERMS_REQUIRED'
      );
    }

    const passwordHash = await hashPassword(command.password);
    // Creator baru langsung aktif membuat pelatihan sesuai kebijakan platform.
    const assignedRole = command.registerAsCreator
      ? USER_ROLES.CREATOR
      : USER_ROLES.LEARNER;

    const createdUser = await this.userRepository.create({
      fullName: command.fullName.trim(),
      email: normalizedEmail,
      passwordHash,
      role: assignedRole,
      professionLabel: command.professionLabel?.trim() || null,
      bio: null,
      creatorFeeAgreedAt: command.registerAsCreator ? new Date() : null,
    });

    const publicUser = toPublicUser(createdUser);
    const sessionToken = createSessionToken({
      userId: publicUser.id,
      email: publicUser.email,
      fullName: publicUser.fullName,
      role: publicUser.role,
    });

    return { user: publicUser, sessionToken };
  }
}

export interface LoginUserCommand extends IRequest<AuthSessionResult> {
  readonly type: typeof AUTH_COMMAND_TYPES.LOGIN_USER;
  email: string;
  password: string;
}

export class LoginUserHandler
  implements IRequestHandler<LoginUserCommand, AuthSessionResult>
{
  constructor(private readonly userRepository: IUserRepository) {}

  async handle(command: LoginUserCommand): Promise<AuthSessionResult> {
    const user = await this.userRepository.findByEmail(command.email);
    if (!user) {
      throw new AppError('Email atau kata sandi tidak sesuai.', 401, 'INVALID_CREDENTIALS');
    }

    const valid = await verifyPassword(command.password, user.passwordHash);
    if (!valid) {
      throw new AppError('Email atau kata sandi tidak sesuai.', 401, 'INVALID_CREDENTIALS');
    }

    const publicUser = toPublicUser(user);
    const sessionToken = createSessionToken({
      userId: publicUser.id,
      email: publicUser.email,
      fullName: publicUser.fullName,
      role: publicUser.role,
    });

    return { user: publicUser, sessionToken };
  }
}

export interface UpgradeToCreatorCommand extends IRequest<AuthSessionResult> {
  readonly type: typeof AUTH_COMMAND_TYPES.UPGRADE_TO_CREATOR;
  userId: number;
  acceptedCreatorFeeTerms?: boolean;
}

export class UpgradeToCreatorHandler
  implements IRequestHandler<UpgradeToCreatorCommand, AuthSessionResult>
{
  constructor(private readonly userRepository: IUserRepository) {}

  async handle(command: UpgradeToCreatorCommand): Promise<AuthSessionResult> {
    const existing = await this.userRepository.findById(command.userId);
    if (!existing) {
      throw new AppError('Akun tidak ditemukan.', 404, 'USER_NOT_FOUND');
    }

    if (existing.role === USER_ROLES.LEARNER && command.acceptedCreatorFeeTerms !== true) {
      throw new AppError(
        'Anda wajib menyetujui ketentuan biaya aplikasi 10% dan skema pencairan dana untuk mengaktifkan akun Creator.',
        400,
        'CREATOR_FEE_TERMS_REQUIRED'
      );
    }

    const targetRole =
      existing.role === USER_ROLES.ADMIN ? USER_ROLES.ADMIN : USER_ROLES.CREATOR;
    const updated =
      existing.role === targetRole
        ? existing
        : await this.userRepository.updateRole(existing.id, targetRole, true);

    const publicUser = toPublicUser(updated);
    const sessionToken = createSessionToken({
      userId: publicUser.id,
      email: publicUser.email,
      fullName: publicUser.fullName,
      role: publicUser.role,
    });

    return { user: publicUser, sessionToken };
  }
}

export interface UpdateUserProfileCommand extends IRequest<AuthSessionResult> {
  readonly type: typeof AUTH_COMMAND_TYPES.UPDATE_PROFILE;
  userId: number;
  fullName: string;
  phoneNumber?: string | null;
  professionLabel?: string | null;
  institutionName?: string | null;
  city?: string | null;
  bio?: string | null;
}

export class UpdateUserProfileHandler
  implements IRequestHandler<UpdateUserProfileCommand, AuthSessionResult>
{
  constructor(private readonly userRepository: IUserRepository) {}

  async handle(command: UpdateUserProfileCommand): Promise<AuthSessionResult> {
    const existing = await this.userRepository.findById(command.userId);
    if (!existing) {
      throw new AppError('Akun tidak ditemukan.', 404, 'USER_NOT_FOUND');
    }

    const cleanFullName = command.fullName.trim();
    if (cleanFullName.length < 2) {
      throw new AppError('Nama lengkap minimal 2 karakter.', 400, 'INVALID_FULL_NAME');
    }

    const cleanPhone = command.phoneNumber?.trim() || null;
    const cleanProfession = command.professionLabel?.trim() || null;
    const cleanInstitution = command.institutionName?.trim() || null;
    const cleanCity = command.city?.trim() || null;
    const cleanBio = command.bio?.trim() || null;

    if (existing.role === USER_ROLES.CREATOR) {
      const complete = isCreatorPersonalInfoComplete({
        fullName: cleanFullName,
        phoneNumber: cleanPhone,
        professionLabel: cleanProfession,
        city: cleanCity,
        bio: cleanBio,
      });
      if (!complete) {
        throw new AppError(
          'Sebagai Creator, mohon lengkapi nama lengkap, nomor WhatsApp/telepon (min. 8 digit), profesi, kota domisili, dan bio pengajar (min. 15 karakter).',
          400,
          'CREATOR_PROFILE_INCOMPLETE'
        );
      }
    }

    const updated = await this.userRepository.updateProfile(existing.id, {
      fullName: cleanFullName,
      phoneNumber: cleanPhone,
      professionLabel: cleanProfession,
      institutionName: cleanInstitution,
      city: cleanCity,
      bio: cleanBio,
      profileCompleted: true,
    });

    const publicUser = toPublicUser(updated);
    const sessionToken = createSessionToken({
      userId: publicUser.id,
      email: publicUser.email,
      fullName: publicUser.fullName,
      role: publicUser.role,
    });

    return { user: publicUser, sessionToken };
  }
}
