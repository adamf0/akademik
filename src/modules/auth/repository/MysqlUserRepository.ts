import type { Pool, ResultSetHeader, RowDataPacket } from 'mysql2/promise';
import type { UserRole } from '@/shared/constants/platform';
import { AppError } from '@/shared/domain/AppError';
import type {
  CreateUserInput,
  IUserRepository,
  UpdateUserProfileInput,
  UserEntity,
} from '@/modules/auth/domain/User';

interface UserRow extends RowDataPacket {
  id: number;
  full_name: string;
  email: string;
  password_hash: string;
  role: UserRole;
  phone_number: string | null;
  profession_label: string | null;
  institution_name: string | null;
  city: string | null;
  bio: string | null;
  profile_completed: number;
  created_at: Date;
}

const USER_SELECT_COLUMNS = `
  id, full_name, email, password_hash, role,
  phone_number, profession_label, institution_name, city, bio,
  profile_completed, created_at
`;

function mapUserRow(row: UserRow): UserEntity {
  return {
    id: Number(row.id),
    fullName: row.full_name,
    email: row.email,
    passwordHash: row.password_hash,
    role: row.role,
    phoneNumber: row.phone_number,
    professionLabel: row.profession_label,
    institutionName: row.institution_name,
    city: row.city,
    bio: row.bio,
    profileCompleted: Boolean(row.profile_completed),
    createdAt: new Date(row.created_at),
  };
}

export class MysqlUserRepository implements IUserRepository {
  constructor(private readonly db: Pool) {}

  async findByEmail(email: string): Promise<UserEntity | null> {
    const [rows] = await this.db.query<UserRow[]>(
      `SELECT ${USER_SELECT_COLUMNS}
       FROM users
       WHERE email = ?
       LIMIT 1`,
      [email.toLowerCase().trim()]
    );
    return rows.length > 0 ? mapUserRow(rows[0]) : null;
  }

  async findById(userId: number): Promise<UserEntity | null> {
    const [rows] = await this.db.query<UserRow[]>(
      `SELECT ${USER_SELECT_COLUMNS}
       FROM users
       WHERE id = ?
       LIMIT 1`,
      [userId]
    );
    return rows.length > 0 ? mapUserRow(rows[0]) : null;
  }

  async create(input: CreateUserInput): Promise<UserEntity> {
    const [result] = await this.db.execute<ResultSetHeader>(
      `INSERT INTO users (
        full_name, email, password_hash, role,
        phone_number, profession_label, institution_name, city, bio, profile_completed
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        input.fullName.trim(),
        input.email.toLowerCase().trim(),
        input.passwordHash,
        input.role,
        input.phoneNumber?.trim() || null,
        input.professionLabel?.trim() || null,
        input.institutionName?.trim() || null,
        input.city?.trim() || null,
        input.bio?.trim() || null,
        input.profileCompleted ? 1 : 0,
      ]
    );
    const created = await this.findById(result.insertId);
    if (!created) {
      throw new AppError('Gagal membaca akun yang baru dibuat.', 500, 'USER_CREATE_FAILED');
    }
    return created;
  }

  async updateRole(userId: number, role: UserRole): Promise<UserEntity> {
    await this.db.execute(
      `UPDATE users SET role = ? WHERE id = ?`,
      [role, userId]
    );
    const updated = await this.findById(userId);
    if (!updated) {
      throw new AppError('Pengguna tidak ditemukan.', 404, 'USER_NOT_FOUND');
    }
    return updated;
  }

  async updateProfile(
    userId: number,
    input: UpdateUserProfileInput
  ): Promise<UserEntity> {
    await this.db.execute(
      `UPDATE users
       SET full_name = ?,
           phone_number = ?,
           profession_label = ?,
           institution_name = ?,
           city = ?,
           bio = ?,
           profile_completed = ?
       WHERE id = ?`,
      [
        input.fullName.trim(),
        input.phoneNumber?.trim() || null,
        input.professionLabel?.trim() || null,
        input.institutionName?.trim() || null,
        input.city?.trim() || null,
        input.bio?.trim() || null,
        input.profileCompleted ? 1 : 0,
        userId,
      ]
    );
    const updated = await this.findById(userId);
    if (!updated) {
      throw new AppError('Pengguna tidak ditemukan.', 404, 'USER_NOT_FOUND');
    }
    return updated;
  }
}
