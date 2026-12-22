import type { Pool, ResultSetHeader, RowDataPacket } from 'mysql2/promise';
import type { PricingType } from '@/shared/constants/platform';
import { AppError } from '@/shared/domain/AppError';
import {
  resolveTransferBankAccounts,
  type BankAccountConfig,
  type CourseDetail,
  type CourseFilterInput,
  type CourseLessonEntity,
  type CourseModuleEntity,
  type CourseSummary,
  type CreateCourseRepoInput,
  type CreateLessonRepoInput,
  type CreatorBankAccountEntity,
  type ICourseRepository,
  type UpdateCourseRepoInput,
  type UpdateLessonRepoInput,
} from '@/modules/course/domain/Course';

interface BankAccountRow extends RowDataPacket {
  id: number;
  user_id: number;
  bank_name: string;
  account_number: string;
  account_holder_name: string;
  is_primary: number;
  created_at: Date;
}

interface CourseRow extends RowDataPacket {
  id: number;
  creator_id: number;
  creator_name: string;
  creator_profession: string | null;
  slug: string;
  title: string;
  subtitle: string;
  description: string;
  level_label: string;
  thumbnail_url: string;
  pricing_type: PricingType;
  price_idr: number;
  bank_name: string | null;
  bank_account_number: string | null;
  bank_account_holder: string | null;
  is_published: number;
  deleted_at: Date | null;
  module_count: number;
  lesson_count: number;
  free_preview_count: number;
  total_duration_seconds: number;
  created_at: Date;
  updated_at: Date;
}

interface ModuleRow extends RowDataPacket {
  id: number;
  course_id: number;
  title: string;
  sort_order: number;
}

interface LessonRow extends RowDataPacket {
  id: number;
  module_id: number;
  course_id: number;
  title: string;
  summary: string | null;
  video_url: string;
  duration_seconds: number;
  is_free_preview: number;
  sort_order: number;
  created_at?: Date;
}

const COURSE_BASE_SELECT = `
  SELECT
    c.id,
    c.creator_id,
    u.full_name AS creator_name,
    u.profession_label AS creator_profession,
    c.slug,
    c.title,
    c.subtitle,
    c.description,
    c.level_label,
    c.thumbnail_url,
    c.pricing_type,
    c.price_idr,
    c.bank_name,
    c.bank_account_number,
    c.bank_account_holder,
    c.is_published,
    c.deleted_at,
    (SELECT COUNT(*) FROM course_modules m WHERE m.course_id = c.id) AS module_count,
    (SELECT COUNT(*) FROM course_lessons l WHERE l.course_id = c.id) AS lesson_count,
    (SELECT COUNT(*) FROM course_lessons l WHERE l.course_id = c.id AND l.is_free_preview = 1) AS free_preview_count,
    COALESCE((SELECT SUM(l.duration_seconds) FROM course_lessons l WHERE l.course_id = c.id), 0) AS total_duration_seconds,
    c.created_at,
    c.updated_at
  FROM courses c
  INNER JOIN users u ON u.id = c.creator_id
`;

function mapBankAccountRow(row: BankAccountRow): CreatorBankAccountEntity {
  return {
    id: Number(row.id),
    userId: Number(row.user_id),
    bankName: row.bank_name,
    accountNumber: row.account_number,
    accountHolderName: row.account_holder_name,
    isPrimary: Boolean(row.is_primary),
    createdAt: new Date(row.created_at),
  };
}

function extractCourseBank(row: CourseRow): BankAccountConfig | null {
  if (!row.bank_name || !row.bank_account_number || !row.bank_account_holder) {
    return null;
  }
  return {
    bankName: row.bank_name,
    accountNumber: row.bank_account_number,
    accountHolderName: row.bank_account_holder,
  };
}

function mapCourseSummary(
  row: CourseRow,
  platformBanks: BankAccountConfig[]
): CourseSummary {
  // All buyer payments settle into centralized Admin/platform bank accounts.
  const effectiveBankAccounts = resolveTransferBankAccounts(null, platformBanks);
  return {
    id: Number(row.id),
    creatorId: Number(row.creator_id),
    creatorName: row.creator_name,
    creatorProfession: row.creator_profession,
    slug: row.slug,
    title: row.title,
    subtitle: row.subtitle,
    levelLabel: row.level_label,
    thumbnailUrl: row.thumbnail_url,
    pricingType: row.pricing_type,
    priceIdr: Number(row.price_idr),
    isPublished: Boolean(row.is_published),
    deletedAt: row.deleted_at ? new Date(row.deleted_at) : null,
    moduleCount: Number(row.module_count),
    lessonCount: Number(row.lesson_count),
    freePreviewCount: Number(row.free_preview_count),
    totalDurationSeconds: Number(row.total_duration_seconds),
    effectiveBankAccount: effectiveBankAccounts[0] ?? null,
    effectiveBankAccounts,
    createdAt: new Date(row.created_at),
    updatedAt: row.updated_at ? new Date(row.updated_at) : new Date(row.created_at),
  };
}

function mapLessonRow(row: LessonRow): CourseLessonEntity {
  return {
    id: Number(row.id),
    moduleId: Number(row.module_id),
    courseId: Number(row.course_id),
    title: row.title,
    summary: row.summary,
    videoUrl: row.video_url,
    durationSeconds: Number(row.duration_seconds),
    isFreePreview: Boolean(row.is_free_preview),
    sortOrder: Number(row.sort_order),
    ...(row.created_at ? { createdAt: new Date(row.created_at) } : {}),
  };
}

export class MysqlCourseRepository implements ICourseRepository {
  constructor(private readonly db: Pool) {}

  async listCreatorBankAccounts(userId: number): Promise<CreatorBankAccountEntity[]> {
    const [rows] = await this.db.query<BankAccountRow[]>(
      `SELECT id, user_id, bank_name, account_number, account_holder_name, is_primary, created_at
       FROM creator_bank_accounts
       WHERE user_id = ?
       ORDER BY is_primary DESC, id ASC`,
      [userId]
    );
    return rows.map(mapBankAccountRow);
  }

  async listPlatformBankAccounts(): Promise<CreatorBankAccountEntity[]> {
    const [rows] = await this.db.query<BankAccountRow[]>(
      `SELECT cba.id, cba.user_id, cba.bank_name, cba.account_number, cba.account_holder_name, cba.is_primary, cba.created_at
       FROM creator_bank_accounts cba
       INNER JOIN users u ON u.id = cba.user_id
       WHERE u.role = 'ADMIN'
       ORDER BY u.id ASC, cba.is_primary DESC, cba.id ASC`
    );
    return rows.map(mapBankAccountRow);
  }

  async getCreatorBankAccount(userId: number): Promise<BankAccountConfig | null> {
    const accounts = await this.listCreatorBankAccounts(userId);
    if (accounts.length === 0) {
      return null;
    }
    const primary = accounts[0];
    return {
      bankName: primary.bankName,
      accountNumber: primary.accountNumber,
      accountHolderName: primary.accountHolderName,
    };
  }

  async createCreatorBankAccount(
    userId: number,
    config: BankAccountConfig,
    isPrimary: boolean
  ): Promise<CreatorBankAccountEntity> {
    const existing = await this.listCreatorBankAccounts(userId);
    const shouldBePrimary = isPrimary || existing.length === 0;

    if (shouldBePrimary) {
      await this.db.execute(
        `UPDATE creator_bank_accounts SET is_primary = 0 WHERE user_id = ?`,
        [userId]
      );
    }

    const [result] = await this.db.execute<ResultSetHeader>(
      `INSERT INTO creator_bank_accounts (
        user_id, bank_name, account_number, account_holder_name, is_primary
      ) VALUES (?, ?, ?, ?, ?)`,
      [
        userId,
        config.bankName.trim(),
        config.accountNumber.trim(),
        config.accountHolderName.trim(),
        shouldBePrimary ? 1 : 0,
      ]
    );

    const [rows] = await this.db.query<BankAccountRow[]>(
      `SELECT id, user_id, bank_name, account_number, account_holder_name, is_primary, created_at
       FROM creator_bank_accounts
       WHERE id = ?
       LIMIT 1`,
      [result.insertId]
    );
    if (rows.length === 0) {
      throw new AppError('Gagal menyimpan rekening tujuan baru.', 500, 'BANK_CREATE_FAILED');
    }
    return mapBankAccountRow(rows[0]);
  }

  async updateCreatorBankAccount(
    userId: number,
    bankAccountId: number,
    config: BankAccountConfig,
    isPrimary?: boolean
  ): Promise<CreatorBankAccountEntity> {
    const [existingRows] = await this.db.query<BankAccountRow[]>(
      `SELECT id, user_id, bank_name, account_number, account_holder_name, is_primary, created_at
       FROM creator_bank_accounts
       WHERE id = ? AND user_id = ?
       LIMIT 1`,
      [bankAccountId, userId]
    );
    if (existingRows.length === 0) {
      throw new AppError('Rekening tujuan tidak ditemukan.', 404, 'BANK_NOT_FOUND');
    }

    if (isPrimary === true) {
      await this.db.execute(
        `UPDATE creator_bank_accounts SET is_primary = 0 WHERE user_id = ?`,
        [userId]
      );
    }

    const nextPrimary =
      isPrimary !== undefined ? (isPrimary ? 1 : 0) : existingRows[0].is_primary;

    await this.db.execute(
      `UPDATE creator_bank_accounts
       SET bank_name = ?,
           account_number = ?,
           account_holder_name = ?,
           is_primary = ?
       WHERE id = ? AND user_id = ?`,
      [
        config.bankName.trim(),
        config.accountNumber.trim(),
        config.accountHolderName.trim(),
        nextPrimary,
        bankAccountId,
        userId,
      ]
    );

    const [updatedRows] = await this.db.query<BankAccountRow[]>(
      `SELECT id, user_id, bank_name, account_number, account_holder_name, is_primary, created_at
       FROM creator_bank_accounts
       WHERE id = ?
       LIMIT 1`,
      [bankAccountId]
    );
    return mapBankAccountRow(updatedRows[0]);
  }

  async deleteCreatorBankAccount(userId: number, bankAccountId: number): Promise<void> {
    const existing = await this.listCreatorBankAccounts(userId);
    const target = existing.find((item) => item.id === bankAccountId);
    if (!target) {
      throw new AppError('Rekening tujuan tidak ditemukan.', 404, 'BANK_NOT_FOUND');
    }

    await this.db.execute(
      `DELETE FROM creator_bank_accounts WHERE id = ? AND user_id = ?`,
      [bankAccountId, userId]
    );

    if (target.isPrimary) {
      const remaining = existing.filter((item) => item.id !== bankAccountId);
      if (remaining.length > 0) {
        await this.db.execute(
          `UPDATE creator_bank_accounts SET is_primary = 1 WHERE id = ? AND user_id = ?`,
          [remaining[0].id, userId]
        );
      }
    }
  }

  async upsertCreatorBankAccount(
    userId: number,
    config: BankAccountConfig
  ): Promise<BankAccountConfig> {
    const existing = await this.listCreatorBankAccounts(userId);
    if (existing.length > 0) {
      const updated = await this.updateCreatorBankAccount(
        userId,
        existing[0].id,
        config,
        true
      );
      return {
        bankName: updated.bankName,
        accountNumber: updated.accountNumber,
        accountHolderName: updated.accountHolderName,
      };
    }
    const created = await this.createCreatorBankAccount(userId, config, true);
    return {
      bankName: created.bankName,
      accountNumber: created.accountNumber,
      accountHolderName: created.accountHolderName,
    };
  }

  async listPublishedCourses(filter: CourseFilterInput): Promise<CourseSummary[]> {
    const conditions: string[] = ['c.is_published = 1', 'c.deleted_at IS NULL'];
    const params: unknown[] = [];

    if (filter.pricingType) {
      conditions.push('c.pricing_type = ?');
      params.push(filter.pricingType);
    }

    if (filter.hasFreePreview) {
      conditions.push(
        'EXISTS (SELECT 1 FROM course_lessons lp WHERE lp.course_id = c.id AND lp.is_free_preview = 1)'
      );
    }

    if (filter.search && filter.search.trim()) {
      const pattern = `%${filter.search.trim()}%`;
      conditions.push('(c.title LIKE ? OR c.subtitle LIKE ? OR u.full_name LIKE ?)');
      params.push(pattern, pattern, pattern);
    }

    const sql = `${COURSE_BASE_SELECT}
      WHERE ${conditions.join(' AND ')}
      ORDER BY c.created_at DESC, c.id DESC`;

    const [rows] = await this.db.query<CourseRow[]>(sql, params);
    const platformBanks = await this.listPlatformBankAccounts();
    return rows.map((row) => mapCourseSummary(row, platformBanks));
  }

  async listPublishedCourseDetails(): Promise<CourseDetail[]> {
    const [rows] = await this.db.query<CourseRow[]>(
      `${COURSE_BASE_SELECT}
       WHERE c.is_published = 1 AND c.deleted_at IS NULL
       ORDER BY c.updated_at DESC, c.id DESC`
    );
    if (rows.length === 0) {
      return [];
    }

    const courseIds = rows.map((row) => Number(row.id));
    const placeholders = courseIds.map(() => '?').join(', ');

    const [[moduleRows], [lessonRows], platformBanks] = await Promise.all([
      this.db.query<ModuleRow[]>(
        `SELECT id, course_id, title, sort_order
         FROM course_modules
         WHERE course_id IN (${placeholders})
         ORDER BY course_id ASC, sort_order ASC, id ASC`,
        courseIds
      ),
      this.db.query<LessonRow[]>(
        `SELECT id, module_id, course_id, title, summary, video_url, duration_seconds, is_free_preview, sort_order, created_at
         FROM course_lessons
         WHERE course_id IN (${placeholders})
         ORDER BY course_id ASC, sort_order ASC, id ASC`,
        courseIds
      ),
      this.listPlatformBankAccounts(),
    ]);

    const lessonsByModule = new Map<number, CourseLessonEntity[]>();
    for (const lessonRow of lessonRows) {
      const lesson = mapLessonRow(lessonRow);
      const bucket = lessonsByModule.get(lesson.moduleId) ?? [];
      bucket.push(lesson);
      lessonsByModule.set(lesson.moduleId, bucket);
    }

    const modulesByCourse = new Map<number, CourseModuleEntity[]>();
    for (const moduleRow of moduleRows) {
      const courseId = Number(moduleRow.course_id);
      const bucket = modulesByCourse.get(courseId) ?? [];
      bucket.push({
        id: Number(moduleRow.id),
        courseId,
        title: moduleRow.title,
        sortOrder: Number(moduleRow.sort_order),
        lessons: lessonsByModule.get(Number(moduleRow.id)) ?? [],
      });
      modulesByCourse.set(courseId, bucket);
    }

    return rows.map((row) => ({
      ...mapCourseSummary(row, platformBanks),
      description: row.description,
      courseBankAccount: extractCourseBank(row),
      modules: modulesByCourse.get(Number(row.id)) ?? [],
    }));
  }

  async listCoursesByCreator(creatorId: number | null): Promise<CourseDetail[]> {
    const sql =
      creatorId === null
        ? `${COURSE_BASE_SELECT} WHERE c.deleted_at IS NULL ORDER BY c.created_at DESC, c.id DESC`
        : `${COURSE_BASE_SELECT} WHERE c.creator_id = ? AND c.deleted_at IS NULL ORDER BY c.created_at DESC, c.id DESC`;
    const params = creatorId === null ? [] : [creatorId];
    const [[rows], platformBanks] = await Promise.all([
      this.db.query<CourseRow[]>(sql, params),
      this.listPlatformBankAccounts(),
    ]);

    const details: CourseDetail[] = [];
    for (const row of rows) {
      const modules = await this.loadModulesWithLessons(Number(row.id));
      details.push({
        ...mapCourseSummary(row, platformBanks),
        description: row.description,
        courseBankAccount: extractCourseBank(row),
        modules,
      });
    }
    return details;
  }

  async findDetailBySlug(slug: string): Promise<CourseDetail | null> {
    const [rows] = await this.db.query<CourseRow[]>(
      `${COURSE_BASE_SELECT} WHERE c.slug = ? LIMIT 1`,
      [slug]
    );
    if (rows.length === 0) {
      return null;
    }
    const row = rows[0];
    const [modules, platformBanks] = await Promise.all([
      this.loadModulesWithLessons(Number(row.id)),
      this.listPlatformBankAccounts(),
    ]);
    return {
      ...mapCourseSummary(row, platformBanks),
      description: row.description,
      courseBankAccount: extractCourseBank(row),
      modules,
    };
  }

  async findDetailById(courseId: number): Promise<CourseDetail | null> {
    const [rows] = await this.db.query<CourseRow[]>(
      `${COURSE_BASE_SELECT} WHERE c.id = ? LIMIT 1`,
      [courseId]
    );
    if (rows.length === 0) {
      return null;
    }
    const row = rows[0];
    const [modules, platformBanks] = await Promise.all([
      this.loadModulesWithLessons(Number(row.id)),
      this.listPlatformBankAccounts(),
    ]);
    return {
      ...mapCourseSummary(row, platformBanks),
      description: row.description,
      courseBankAccount: extractCourseBank(row),
      modules,
    };
  }

  async slugExists(slug: string, excludeCourseId?: number): Promise<boolean> {
    const sql = excludeCourseId
      ? `SELECT id FROM courses WHERE slug = ? AND id <> ? LIMIT 1`
      : `SELECT id FROM courses WHERE slug = ? LIMIT 1`;
    const params = excludeCourseId ? [slug, excludeCourseId] : [slug];
    const [rows] = await this.db.query<RowDataPacket[]>(sql, params);
    return rows.length > 0;
  }

  async createCourse(input: CreateCourseRepoInput): Promise<CourseDetail> {
    const [result] = await this.db.execute<ResultSetHeader>(
      `INSERT INTO courses (
        creator_id, slug, title, subtitle, description, level_label,
        thumbnail_url, pricing_type, price_idr,
        bank_name, bank_account_number, bank_account_holder, is_published
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        input.creatorId,
        input.slug,
        input.title.trim(),
        input.subtitle.trim(),
        input.description.trim(),
        input.levelLabel.trim(),
        input.thumbnailUrl.trim(),
        input.pricingType,
        input.priceIdr,
        input.bankAccount?.bankName.trim() || null,
        input.bankAccount?.accountNumber.trim() || null,
        input.bankAccount?.accountHolderName.trim() || null,
        input.isPublished ? 1 : 0,
      ]
    );

    const created = await this.findDetailById(result.insertId);
    if (!created) {
      throw new AppError('Gagal memuat pelatihan yang baru dibuat.', 500, 'COURSE_CREATE_FAILED');
    }
    return created;
  }

  async updateCourse(input: UpdateCourseRepoInput): Promise<CourseDetail> {
    await this.db.execute(
      `UPDATE courses
       SET title = ?,
           subtitle = ?,
           description = ?,
           level_label = ?,
           thumbnail_url = ?,
           pricing_type = ?,
           price_idr = ?,
           bank_name = ?,
           bank_account_number = ?,
           bank_account_holder = ?,
           is_published = ?
       WHERE id = ?`,
      [
        input.title.trim(),
        input.subtitle.trim(),
        input.description.trim(),
        input.levelLabel.trim(),
        input.thumbnailUrl.trim(),
        input.pricingType,
        input.priceIdr,
        input.bankAccount?.bankName.trim() || null,
        input.bankAccount?.accountNumber.trim() || null,
        input.bankAccount?.accountHolderName.trim() || null,
        input.isPublished ? 1 : 0,
        input.courseId,
      ]
    );
    const updated = await this.findDetailById(input.courseId);
    if (!updated) {
      throw new AppError('Pelatihan tidak ditemukan.', 404, 'COURSE_NOT_FOUND');
    }
    return updated;
  }

  async deleteCourse(courseId: number): Promise<void> {
    // Soft delete preserves modules, lessons, enrollments, progress, and certificates for existing buyers
    await this.db.execute(
      `UPDATE courses
       SET deleted_at = COALESCE(deleted_at, NOW()),
           is_published = 0
       WHERE id = ?`,
      [courseId]
    );
  }

  async createModule(
    courseId: number,
    title: string,
    sortOrder: number
  ): Promise<CourseModuleEntity> {
    const [result] = await this.db.execute<ResultSetHeader>(
      `INSERT INTO course_modules (course_id, title, sort_order) VALUES (?, ?, ?)`,
      [courseId, title.trim(), sortOrder]
    );
    return {
      id: result.insertId,
      courseId,
      title: title.trim(),
      sortOrder,
      lessons: [],
    };
  }

  async updateModule(
    courseId: number,
    moduleId: number,
    title: string
  ): Promise<CourseModuleEntity> {
    const cleanTitle = title.trim();
    const [result] = await this.db.execute<ResultSetHeader>(
      `UPDATE course_modules
       SET title = ?
       WHERE id = ? AND course_id = ?`,
      [cleanTitle, moduleId, courseId]
    );
    if (result.affectedRows === 0) {
      throw new AppError('Modul tidak ditemukan pada pelatihan ini.', 404, 'MODULE_NOT_FOUND');
    }
    const [rows] = await this.db.query<ModuleRow[]>(
      `SELECT id, course_id, title, sort_order
       FROM course_modules
       WHERE id = ? AND course_id = ?
       LIMIT 1`,
      [moduleId, courseId]
    );
    if (rows.length === 0) {
      throw new AppError('Modul tidak ditemukan pada pelatihan ini.', 404, 'MODULE_NOT_FOUND');
    }
    return {
      id: rows[0].id,
      courseId: rows[0].course_id,
      title: rows[0].title,
      sortOrder: rows[0].sort_order,
      lessons: [],
    };
  }

  async deleteModule(courseId: number, moduleId: number): Promise<void> {
    await this.db.execute(
      `DELETE FROM course_modules WHERE id = ? AND course_id = ?`,
      [moduleId, courseId]
    );
  }

  async createLesson(input: CreateLessonRepoInput): Promise<CourseLessonEntity> {
    const [result] = await this.db.execute<ResultSetHeader>(
      `INSERT INTO course_lessons (
        module_id, course_id, title, summary, video_url,
        duration_seconds, is_free_preview, sort_order
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        input.moduleId,
        input.courseId,
        input.title.trim(),
        input.summary?.trim() || null,
        input.videoUrl.trim(),
        input.durationSeconds,
        input.isFreePreview ? 1 : 0,
        input.sortOrder,
      ]
    );
    return {
      id: result.insertId,
      moduleId: input.moduleId,
      courseId: input.courseId,
      title: input.title.trim(),
      summary: input.summary?.trim() || null,
      videoUrl: input.videoUrl.trim(),
      durationSeconds: input.durationSeconds,
      isFreePreview: input.isFreePreview,
      sortOrder: input.sortOrder,
    };
  }

  async updateLesson(input: UpdateLessonRepoInput): Promise<CourseLessonEntity> {
    const [result] = await this.db.execute<ResultSetHeader>(
      `UPDATE course_lessons
       SET module_id = ?,
           title = ?,
           summary = ?,
           video_url = ?,
           duration_seconds = ?,
           is_free_preview = ?
       WHERE id = ? AND course_id = ?`,
      [
        input.moduleId,
        input.title.trim(),
        input.summary?.trim() || null,
        input.videoUrl.trim(),
        input.durationSeconds,
        input.isFreePreview ? 1 : 0,
        input.lessonId,
        input.courseId,
      ]
    );
    if (result.affectedRows === 0) {
      throw new AppError('Materi video tidak ditemukan pada pelatihan ini.', 404, 'LESSON_NOT_FOUND');
    }
    const updated = await this.findLessonById(input.lessonId);
    if (!updated || updated.courseId !== input.courseId) {
      throw new AppError('Materi video tidak ditemukan pada pelatihan ini.', 404, 'LESSON_NOT_FOUND');
    }
    return updated;
  }

  async updateLessonPreview(
    courseId: number,
    lessonId: number,
    isFreePreview: boolean
  ): Promise<CourseLessonEntity> {
    await this.db.execute(
      `UPDATE course_lessons
       SET is_free_preview = ?
       WHERE id = ? AND course_id = ?`,
      [isFreePreview ? 1 : 0, lessonId, courseId]
    );
    const updated = await this.findLessonById(lessonId);
    if (!updated || updated.courseId !== courseId) {
      throw new AppError('Materi video tidak ditemukan pada pelatihan ini.', 404, 'LESSON_NOT_FOUND');
    }
    return updated;
  }

  async deleteLesson(courseId: number, lessonId: number): Promise<void> {
    await this.db.execute(
      `DELETE FROM course_lessons WHERE id = ? AND course_id = ?`,
      [lessonId, courseId]
    );
  }

  async findLessonById(lessonId: number): Promise<CourseLessonEntity | null> {
    const [rows] = await this.db.query<LessonRow[]>(
      `SELECT id, module_id, course_id, title, summary, video_url, duration_seconds, is_free_preview, sort_order
       FROM course_lessons
       WHERE id = ?
       LIMIT 1`,
      [lessonId]
    );
    return rows.length > 0 ? mapLessonRow(rows[0]) : null;
  }

  private async loadModulesWithLessons(courseId: number): Promise<CourseModuleEntity[]> {
    const [moduleRows] = await this.db.query<ModuleRow[]>(
      `SELECT id, course_id, title, sort_order
       FROM course_modules
       WHERE course_id = ?
       ORDER BY sort_order ASC, id ASC`,
      [courseId]
    );

    if (moduleRows.length === 0) {
      return [];
    }

    const [lessonRows] = await this.db.query<LessonRow[]>(
      `SELECT id, module_id, course_id, title, summary, video_url, duration_seconds, is_free_preview, sort_order, created_at
       FROM course_lessons
       WHERE course_id = ?
       ORDER BY sort_order ASC, id ASC`,
      [courseId]
    );

    const lessonsByModule = new Map<number, CourseLessonEntity[]>();
    for (const lessonRow of lessonRows) {
      const lesson = mapLessonRow(lessonRow);
      const bucket = lessonsByModule.get(lesson.moduleId) ?? [];
      bucket.push(lesson);
      lessonsByModule.set(lesson.moduleId, bucket);
    }

    return moduleRows.map((row) => ({
      id: Number(row.id),
      courseId: Number(row.course_id),
      title: row.title,
      sortOrder: Number(row.sort_order),
      lessons: lessonsByModule.get(Number(row.id)) ?? [],
    }));
  }
}
