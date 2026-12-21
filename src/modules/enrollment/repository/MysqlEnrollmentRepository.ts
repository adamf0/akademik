import type { Pool, ResultSetHeader, RowDataPacket } from 'mysql2/promise';
import {
  PAYMENT_EXPIRY_HOURS,
  PAYMENT_STATUSES,
  PAYOUT_STATUSES,
  type EmailDeliveryStatus,
  type EnrollmentAccessType,
  type PaymentStatus,
  type PayoutStatus,
  type PricingType,
  type UserRole,
} from '@/shared/constants/platform';
import { AppError } from '@/shared/domain/AppError';
import {
  calculateProgressPercent,
  type CertificateEntity,
  type CreateEmailLogRepoInput,
  type CreatePaymentOrderRepoInput,
  type CreatorOptionSummary,
  type EmailLogEntity,
  type EnrollmentEntity,
  type IEmailLogRepository,
  type IEnrollmentRepository,
  type LearnerCourseSummary,
  type ListCreatorPayoutsRepoInput,
  type ListPaymentOrdersRepoInput,
  type PaginatedPaymentOrdersResult,
  type PaginatedPayoutOrdersResult,
  type PaymentOrderEntity,
  type PaymentOrderStatusCounts,
} from '@/modules/enrollment/domain/Enrollment';

interface EnrollmentRow extends RowDataPacket {
  id: number;
  user_id: number;
  course_id: number;
  payment_order_id: number | null;
  access_type: EnrollmentAccessType;
  enrolled_at: Date;
  completed_at: Date | null;
}

interface PaymentOrderRow extends RowDataPacket {
  id: number;
  order_code: string;
  user_id: number;
  course_id: number;
  course_title: string;
  course_slug: string;
  creator_id: number;
  creator_name: string;
  creator_role: UserRole;
  creator_email: string;
  creator_phone: string | null;
  creator_payout_bank_name: string | null;
  creator_payout_account_number: string | null;
  creator_payout_account_holder: string | null;
  base_price_idr: number;
  platform_fee_idr: number;
  amount_idr: number;
  bank_name: string;
  bank_account_number: string;
  bank_account_holder: string;
  buyer_name: string;
  buyer_email: string;
  status: PaymentStatus;
  expires_at: Date | null;
  payment_proof_url: string | null;
  payment_proof_note: string | null;
  payment_confirmed_at: Date | null;
  verification_note: string | null;
  verified_by: number | null;
  verified_at: Date | null;
  payout_status: PayoutStatus;
  payout_amount_idr: number;
  payout_at: Date | null;
  payout_by: number | null;
  payout_note: string | null;
  payout_proof_url: string | null;
  created_at: Date;
  latest_email_log_id: number | null;
  latest_email_delivery_status: EmailDeliveryStatus | null;
}

interface EmailLogRow extends RowDataPacket {
  id: number;
  payment_order_id: number | null;
  recipient_email: string;
  subject: string;
  html_body: string;
  delivery_status: EmailDeliveryStatus;
  error_message: string | null;
  created_at: Date;
}

interface CertificateRow extends RowDataPacket {
  id: number;
  certificate_code: string;
  enrollment_id: number;
  user_id: number;
  course_id: number;
  course_slug: string;
  recipient_name: string;
  course_title: string;
  creator_name: string;
  issued_at: Date;
}

interface LearnerEnrollmentRow extends RowDataPacket {
  enrollment_id: number;
  course_id: number;
  course_slug: string;
  course_title: string;
  course_thumbnail_url: string;
  creator_name: string;
  pricing_type: PricingType;
  price_idr: number;
  total_lessons: number;
  completed_lessons: number;
  certificate_code: string | null;
  course_deleted_at: Date | null;
  enrolled_at: Date;
}

interface LearnerOrderRow extends RowDataPacket {
  order_id: number;
  course_id: number;
  course_slug: string;
  course_title: string;
  course_thumbnail_url: string;
  creator_name: string;
  pricing_type: PricingType;
  base_price_idr: number;
  platform_fee_idr: number;
  amount_idr: number;
  order_code: string;
  bank_name: string;
  bank_account_number: string;
  bank_account_holder: string;
  payment_proof_url: string | null;
  payment_confirmed_at: Date | null;
  status: PaymentStatus;
  total_lessons: number;
  course_deleted_at: Date | null;
  updated_at: Date;
}

const PAYMENT_ORDER_SELECT = `
  SELECT
    po.id,
    po.order_code,
    po.user_id,
    po.course_id,
    c.title AS course_title,
    c.slug AS course_slug,
    c.creator_id,
    u.full_name AS creator_name,
    u.role AS creator_role,
    u.email AS creator_email,
    u.phone_number AS creator_phone,
    (SELECT cba.bank_name FROM creator_bank_accounts cba WHERE cba.user_id = c.creator_id ORDER BY cba.is_primary DESC, cba.id ASC LIMIT 1) AS creator_payout_bank_name,
    (SELECT cba.account_number FROM creator_bank_accounts cba WHERE cba.user_id = c.creator_id ORDER BY cba.is_primary DESC, cba.id ASC LIMIT 1) AS creator_payout_account_number,
    (SELECT cba.account_holder_name FROM creator_bank_accounts cba WHERE cba.user_id = c.creator_id ORDER BY cba.is_primary DESC, cba.id ASC LIMIT 1) AS creator_payout_account_holder,
    po.base_price_idr,
    po.platform_fee_idr,
    po.amount_idr,
    po.bank_name,
    po.bank_account_number,
    po.bank_account_holder,
    po.buyer_name,
    po.buyer_email,
    po.status,
    po.expires_at,
    po.payment_proof_url,
    po.payment_proof_note,
    po.payment_confirmed_at,
    po.verification_note,
    po.verified_by,
    po.verified_at,
    po.payout_status,
    po.payout_amount_idr,
    po.payout_at,
    po.payout_by,
    po.payout_note,
    po.payout_proof_url,
    po.created_at,
    (SELECT el.id FROM email_logs el WHERE el.payment_order_id = po.id ORDER BY el.id DESC LIMIT 1) AS latest_email_log_id,
    (SELECT el.delivery_status FROM email_logs el WHERE el.payment_order_id = po.id ORDER BY el.id DESC LIMIT 1) AS latest_email_delivery_status
  FROM payment_orders po
  INNER JOIN courses c ON c.id = po.course_id
  INNER JOIN users u ON u.id = c.creator_id
`;

function mapEnrollmentRow(row: EnrollmentRow): EnrollmentEntity {
  return {
    id: Number(row.id),
    userId: Number(row.user_id),
    courseId: Number(row.course_id),
    paymentOrderId: row.payment_order_id ? Number(row.payment_order_id) : null,
    accessType: row.access_type,
    enrolledAt: new Date(row.enrolled_at),
    completedAt: row.completed_at ? new Date(row.completed_at) : null,
  };
}

function mapPaymentOrderRow(row: PaymentOrderRow): PaymentOrderEntity {
  const amountIdr = Number(row.amount_idr);
  const basePriceIdr = Number(row.base_price_idr) > 0 ? Number(row.base_price_idr) : amountIdr;
  const platformFeeIdr = Number(row.platform_fee_idr) || 0;
  return {
    id: Number(row.id),
    orderCode: row.order_code,
    userId: Number(row.user_id),
    courseId: Number(row.course_id),
    courseTitle: row.course_title,
    courseSlug: row.course_slug,
    creatorId: Number(row.creator_id),
    creatorName: row.creator_name,
    creatorRole: row.creator_role,
    creatorEmail: row.creator_email,
    creatorPhone: row.creator_phone,
    creatorPayoutBankName: row.creator_payout_bank_name,
    creatorPayoutAccountNumber: row.creator_payout_account_number,
    creatorPayoutAccountHolder: row.creator_payout_account_holder,
    basePriceIdr,
    platformFeeIdr,
    amountIdr,
    bankName: row.bank_name,
    bankAccountNumber: row.bank_account_number,
    bankAccountHolder: row.bank_account_holder,
    buyerName: row.buyer_name,
    buyerEmail: row.buyer_email,
    status: row.status,
    expiresAt: row.expires_at ? new Date(row.expires_at) : null,
    paymentProofUrl: row.payment_proof_url,
    paymentProofNote: row.payment_proof_note,
    paymentConfirmedAt: row.payment_confirmed_at ? new Date(row.payment_confirmed_at) : null,
    verificationNote: row.verification_note,
    verifiedBy: row.verified_by ? Number(row.verified_by) : null,
    verifiedAt: row.verified_at ? new Date(row.verified_at) : null,
    payoutStatus: row.payout_status ?? PAYOUT_STATUSES.NOT_APPLICABLE,
    payoutAmountIdr: Number(row.payout_amount_idr) || 0,
    payoutAt: row.payout_at ? new Date(row.payout_at) : null,
    payoutBy: row.payout_by ? Number(row.payout_by) : null,
    payoutNote: row.payout_note,
    payoutProofUrl: row.payout_proof_url,
    createdAt: new Date(row.created_at),
    latestEmailLogId: row.latest_email_log_id ? Number(row.latest_email_log_id) : null,
    latestEmailDeliveryStatus: row.latest_email_delivery_status,
  };
}

function mapEmailLogRow(row: EmailLogRow): EmailLogEntity {
  return {
    id: Number(row.id),
    paymentOrderId: row.payment_order_id ? Number(row.payment_order_id) : null,
    recipientEmail: row.recipient_email,
    subject: row.subject,
    htmlBody: row.html_body,
    deliveryStatus: row.delivery_status,
    errorMessage: row.error_message,
    createdAt: new Date(row.created_at),
  };
}

function mapCertificateRow(row: CertificateRow): CertificateEntity {
  return {
    id: Number(row.id),
    certificateCode: row.certificate_code,
    enrollmentId: Number(row.enrollment_id),
    userId: Number(row.user_id),
    courseId: Number(row.course_id),
    courseSlug: row.course_slug,
    recipientName: row.recipient_name,
    courseTitle: row.course_title,
    creatorName: row.creator_name,
    issuedAt: new Date(row.issued_at),
  };
}

export class MysqlEnrollmentRepository implements IEnrollmentRepository {
  constructor(private readonly db: Pool) {}

  async findEnrollment(userId: number, courseId: number): Promise<EnrollmentEntity | null> {
    const [rows] = await this.db.query<EnrollmentRow[]>(
      `SELECT id, user_id, course_id, payment_order_id, access_type, enrolled_at, completed_at
       FROM enrollments
       WHERE user_id = ? AND course_id = ?
       LIMIT 1`,
      [userId, courseId]
    );
    return rows.length > 0 ? mapEnrollmentRow(rows[0]) : null;
  }

  async createEnrollment(input: {
    userId: number;
    courseId: number;
    paymentOrderId: number | null;
    accessType: EnrollmentAccessType;
  }): Promise<EnrollmentEntity> {
    await this.db.execute(
      `INSERT INTO enrollments (user_id, course_id, payment_order_id, access_type)
       VALUES (?, ?, ?, ?)
       ON DUPLICATE KEY UPDATE
         payment_order_id = COALESCE(VALUES(payment_order_id), payment_order_id),
         access_type = VALUES(access_type)`,
      [input.userId, input.courseId, input.paymentOrderId, input.accessType]
    );
    const created = await this.findEnrollment(input.userId, input.courseId);
    if (!created) {
      throw new AppError('Gagal menyimpan data pendaftaran kelas.', 500, 'ENROLLMENT_FAILED');
    }
    return created;
  }

  async markEnrollmentCompleted(enrollmentId: number): Promise<void> {
    await this.db.execute(
      `UPDATE enrollments SET completed_at = COALESCE(completed_at, NOW()) WHERE id = ?`,
      [enrollmentId]
    );
  }

  async getCompletedLessonIds(enrollmentId: number): Promise<number[]> {
    const [rows] = await this.db.query<RowDataPacket[]>(
      `SELECT lesson_id FROM lesson_progress WHERE enrollment_id = ?`,
      [enrollmentId]
    );
    return rows.map((row) => Number(row.lesson_id));
  }

  async markLessonCompleted(enrollmentId: number, lessonId: number): Promise<void> {
    await this.db.execute(
      `INSERT IGNORE INTO lesson_progress (enrollment_id, lesson_id) VALUES (?, ?)`,
      [enrollmentId, lessonId]
    );
  }

  async createPaymentOrder(input: CreatePaymentOrderRepoInput): Promise<PaymentOrderEntity> {
    const [result] = await this.db.execute<ResultSetHeader>(
      `INSERT INTO payment_orders (
        order_code, user_id, course_id, base_price_idr, platform_fee_idr, amount_idr,
        bank_name, bank_account_number, bank_account_holder,
        buyer_name, buyer_email, status, expires_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'PENDING', DATE_ADD(NOW(), INTERVAL ? HOUR))`,
      [
        input.orderCode,
        input.userId,
        input.courseId,
        input.basePriceIdr,
        input.platformFeeIdr,
        input.amountIdr,
        input.bankName,
        input.bankAccountNumber,
        input.bankAccountHolder,
        input.buyerName,
        input.buyerEmail,
        PAYMENT_EXPIRY_HOURS,
      ]
    );
    const created = await this.findPaymentOrderById(result.insertId);
    if (!created) {
      throw new AppError('Gagal membuat pesanan pembayaran.', 500, 'ORDER_CREATE_FAILED');
    }
    return created;
  }

  async findPaymentOrderById(orderId: number): Promise<PaymentOrderEntity | null> {
    const [rows] = await this.db.query<PaymentOrderRow[]>(
      `${PAYMENT_ORDER_SELECT} WHERE po.id = ? LIMIT 1`,
      [orderId]
    );
    return rows.length > 0 ? mapPaymentOrderRow(rows[0]) : null;
  }

  async expireOverduePendingOrders(): Promise<number> {
    const [result] = await this.db.execute<ResultSetHeader>(
      `UPDATE payment_orders
       SET status = 'EXPIRED',
           verification_note = COALESCE(verification_note, 'Batas waktu pembayaran 24 jam telah berakhir.')
       WHERE status = 'PENDING'
         AND expires_at IS NOT NULL
         AND expires_at < NOW()`
    );
    return result.affectedRows;
  }

  async findPendingOrderForUserCourse(
    userId: number,
    courseId: number
  ): Promise<PaymentOrderEntity | null> {
    await this.expireOverduePendingOrders();
    const [rows] = await this.db.query<PaymentOrderRow[]>(
      `${PAYMENT_ORDER_SELECT}
       WHERE po.user_id = ? AND po.course_id = ? AND po.status = 'PENDING'
       ORDER BY po.id DESC
       LIMIT 1`,
      [userId, courseId]
    );
    return rows.length > 0 ? mapPaymentOrderRow(rows[0]) : null;
  }

  async listPaymentOrdersPaginated(
    input: ListPaymentOrdersRepoInput
  ): Promise<PaginatedPaymentOrdersResult> {
    await this.expireOverduePendingOrders();

    const safePageSize = Math.min(50, Math.max(1, Math.floor(input.pageSize)));
    const scopeConditions: string[] = [];
    const scopeParams: unknown[] = [];

    if (input.scope === 'own') {
      scopeConditions.push('c.creator_id = ?');
      scopeParams.push(input.actorId);
    } else if (input.scope === 'others') {
      scopeConditions.push('c.creator_id <> ?');
      scopeParams.push(input.actorId);
    }

    const activeCreatorFilter =
      input.scope !== 'own' && input.creatorFilterId && input.creatorFilterId > 0
        ? input.creatorFilterId
        : null;
    if (activeCreatorFilter !== null) {
      scopeConditions.push('c.creator_id = ?');
      scopeParams.push(activeCreatorFilter);
    }

    const scopeWhere =
      scopeConditions.length > 0 ? `WHERE ${scopeConditions.join(' AND ')}` : '';

    const [[countRows], [otherStatsRows], [creatorRows]] = await Promise.all([
      this.db.query<Array<RowDataPacket & { status: PaymentStatus; total: number }>>(
        `SELECT po.status, COUNT(*) AS total
         FROM payment_orders po
         INNER JOIN courses c ON c.id = po.course_id
         ${scopeWhere}
         GROUP BY po.status`,
        scopeParams
      ),
      this.db.query<Array<RowDataPacket & { pending_total: number; all_total: number }>>(
        `SELECT
           COALESCE(SUM(CASE WHEN po.status = 'PENDING' THEN 1 ELSE 0 END), 0) AS pending_total,
           COUNT(*) AS all_total
         FROM payment_orders po
         INNER JOIN courses c ON c.id = po.course_id
         WHERE c.creator_id <> ?`,
        [input.actorId]
      ),
      this.db.query<Array<RowDataPacket & { id: number; full_name: string }>>(
        `SELECT DISTINCT u.id, u.full_name
         FROM payment_orders po
         INNER JOIN courses c ON c.id = po.course_id
         INNER JOIN users u ON u.id = c.creator_id
         WHERE c.creator_id <> ?
         ORDER BY u.full_name ASC`,
        [input.actorId]
      ),
    ]);

    const counts: PaymentOrderStatusCounts = {
      ALL: 0,
      PENDING: 0,
      VERIFIED: 0,
      EXPIRED: 0,
      CANCELLED: 0,
    };

    for (const row of countRows) {
      const num = Number(row.total);
      if (row.status in counts) {
        counts[row.status] = num;
        counts.ALL += num;
      }
    }

    const totalItems = counts[input.status] ?? 0;
    const totalPages = Math.max(1, Math.ceil(totalItems / safePageSize));
    const safePage = Math.min(Math.max(1, Math.floor(input.page)), totalPages);
    const offset = (safePage - 1) * safePageSize;

    const conditions = [...scopeConditions];
    const params = [...scopeParams];

    if (input.status !== 'ALL') {
      conditions.push('po.status = ?');
      params.push(input.status);
    }

    const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
    const sql = `${PAYMENT_ORDER_SELECT}
      ${whereClause}
      ORDER BY FIELD(po.status, 'PENDING', 'VERIFIED', 'EXPIRED', 'CANCELLED'),
               (po.payment_confirmed_at IS NULL) ASC,
               po.created_at DESC,
               po.id DESC
      LIMIT ? OFFSET ?`;
    params.push(safePageSize, offset);

    const [rows] = await this.db.query<PaymentOrderRow[]>(sql, params);
    const availableCreators: CreatorOptionSummary[] = creatorRows.map((row) => ({
      id: Number(row.id),
      fullName: row.full_name,
    }));

    return {
      items: rows.map(mapPaymentOrderRow),
      page: safePage,
      pageSize: safePageSize,
      totalItems,
      totalPages,
      statusFilter: input.status,
      scope: input.scope,
      creatorFilterId: activeCreatorFilter,
      counts,
      otherCreatorsPendingCount: Number(otherStatsRows[0]?.pending_total ?? 0),
      otherCreatorsTotalCount: Number(otherStatsRows[0]?.all_total ?? 0),
      availableCreators,
    };
  }

  async submitPaymentProof(input: {
    orderId: number;
    proofUrl: string;
    proofNote: string | null;
  }): Promise<PaymentOrderEntity> {
    await this.db.execute(
      `UPDATE payment_orders
       SET payment_proof_url = ?,
           payment_proof_note = ?,
           payment_confirmed_at = NOW()
       WHERE id = ?`,
      [input.proofUrl, input.proofNote, input.orderId]
    );
    const updated = await this.findPaymentOrderById(input.orderId);
    if (!updated) {
      throw new AppError('Pesanan pembayaran tidak ditemukan.', 404, 'ORDER_NOT_FOUND');
    }
    return updated;
  }

  async updatePaymentOrderStatus(input: {
    orderId: number;
    status: PaymentStatus;
    verifiedBy: number;
    verificationNote: string | null;
    payoutStatus?: PayoutStatus;
    payoutAmountIdr?: number;
  }): Promise<PaymentOrderEntity> {
    if (input.payoutStatus !== undefined) {
      await this.db.execute(
        `UPDATE payment_orders
         SET status = ?,
             verified_by = ?,
             verified_at = NOW(),
             verification_note = ?,
             payout_status = ?,
             payout_amount_idr = ?
         WHERE id = ?`,
        [
          input.status,
          input.verifiedBy,
          input.verificationNote,
          input.payoutStatus,
          input.payoutAmountIdr ?? 0,
          input.orderId,
        ]
      );
    } else {
      await this.db.execute(
        `UPDATE payment_orders
         SET status = ?,
             verified_by = ?,
             verified_at = NOW(),
             verification_note = ?
         WHERE id = ?`,
        [input.status, input.verifiedBy, input.verificationNote, input.orderId]
      );
    }
    const updated = await this.findPaymentOrderById(input.orderId);
    if (!updated) {
      throw new AppError('Pesanan pembayaran tidak ditemukan.', 404, 'ORDER_NOT_FOUND');
    }
    return updated;
  }

  async listCreatorPayoutsPaginated(
    input: ListCreatorPayoutsRepoInput
  ): Promise<PaginatedPayoutOrdersResult> {
    const safePageSize = Math.min(50, Math.max(1, Math.floor(input.pageSize)));
    const baseConditions = [`po.status = 'VERIFIED'`, `po.payout_status IN ('UNPAID', 'PAID')`];
    const baseParams: unknown[] = [];

    if (input.creatorId !== null) {
      baseConditions.push('c.creator_id = ?');
      baseParams.push(input.creatorId);
    }

    const baseWhere = `WHERE ${baseConditions.join(' AND ')}`;
    const feeWhere =
      input.creatorId !== null
        ? `WHERE po.status = 'VERIFIED' AND c.creator_id = ?`
        : `WHERE po.status = 'VERIFIED'`;

    const [[summaryRows], [feeRows], [creatorRows]] = await Promise.all([
      this.db.query<
        Array<
          RowDataPacket & {
            unpaid_count: number;
            unpaid_amount: number;
            paid_count: number;
            paid_amount: number;
          }
        >
      >(
        `SELECT
           COALESCE(SUM(CASE WHEN po.payout_status = 'UNPAID' THEN 1 ELSE 0 END), 0) AS unpaid_count,
           COALESCE(SUM(CASE WHEN po.payout_status = 'UNPAID' THEN po.payout_amount_idr ELSE 0 END), 0) AS unpaid_amount,
           COALESCE(SUM(CASE WHEN po.payout_status = 'PAID' THEN 1 ELSE 0 END), 0) AS paid_count,
           COALESCE(SUM(CASE WHEN po.payout_status = 'PAID' THEN po.payout_amount_idr ELSE 0 END), 0) AS paid_amount
         FROM payment_orders po
         INNER JOIN courses c ON c.id = po.course_id
         ${baseWhere}`,
        baseParams
      ),
      this.db.query<Array<RowDataPacket & { total_fee: number }>>(
        `SELECT COALESCE(SUM(po.platform_fee_idr), 0) AS total_fee
         FROM payment_orders po
         INNER JOIN courses c ON c.id = po.course_id
         ${feeWhere}`,
        baseParams
      ),
      this.db.query<Array<RowDataPacket & { id: number; full_name: string }>>(
        `SELECT DISTINCT u.id, u.full_name
         FROM payment_orders po
         INNER JOIN courses c ON c.id = po.course_id
         INNER JOIN users u ON u.id = c.creator_id
         WHERE po.status = 'VERIFIED' AND po.payout_status IN ('UNPAID', 'PAID')
         ORDER BY u.full_name ASC`
      ),
    ]);

    const summary = {
      unpaidCount: Number(summaryRows[0]?.unpaid_count ?? 0),
      unpaidAmountIdr: Number(summaryRows[0]?.unpaid_amount ?? 0),
      paidCount: Number(summaryRows[0]?.paid_count ?? 0),
      paidAmountIdr: Number(summaryRows[0]?.paid_amount ?? 0),
      totalPlatformFeeIdr: Number(feeRows[0]?.total_fee ?? 0),
    };

    const totalItems =
      input.payoutFilter === 'UNPAID'
        ? summary.unpaidCount
        : input.payoutFilter === 'PAID'
          ? summary.paidCount
          : summary.unpaidCount + summary.paidCount;
    const totalPages = Math.max(1, Math.ceil(totalItems / safePageSize));
    const safePage = Math.min(Math.max(1, Math.floor(input.page)), totalPages);
    const offset = (safePage - 1) * safePageSize;

    const listConditions = [...baseConditions];
    const listParams = [...baseParams];
    if (input.payoutFilter !== 'ALL') {
      listConditions.push('po.payout_status = ?');
      listParams.push(input.payoutFilter);
    }

    const sql = `${PAYMENT_ORDER_SELECT}
      WHERE ${listConditions.join(' AND ')}
      ORDER BY FIELD(po.payout_status, 'UNPAID', 'PAID'), po.verified_at DESC, po.id DESC
      LIMIT ? OFFSET ?`;
    listParams.push(safePageSize, offset);

    const [rows] = await this.db.query<PaymentOrderRow[]>(sql, listParams);
    return {
      items: rows.map(mapPaymentOrderRow),
      page: safePage,
      pageSize: safePageSize,
      totalItems,
      totalPages,
      payoutFilter: input.payoutFilter,
      creatorFilterId: input.creatorId,
      summary,
      availableCreators: creatorRows.map((row) => ({
        id: Number(row.id),
        fullName: row.full_name,
      })),
    };
  }

  async disburseCreatorPayout(input: {
    orderId: number;
    payoutBy: number;
    payoutNote: string | null;
    payoutProofUrl: string | null;
  }): Promise<PaymentOrderEntity> {
    await this.db.execute(
      `UPDATE payment_orders
       SET payout_status = 'PAID',
           payout_at = NOW(),
           payout_by = ?,
           payout_note = ?,
           payout_proof_url = COALESCE(?, payout_proof_url)
       WHERE id = ?`,
      [input.payoutBy, input.payoutNote, input.payoutProofUrl, input.orderId]
    );
    const updated = await this.findPaymentOrderById(input.orderId);
    if (!updated) {
      throw new AppError('Pesanan pembayaran tidak ditemukan.', 404, 'ORDER_NOT_FOUND');
    }
    return updated;
  }

  async listLearnerDashboardItems(userId: number): Promise<LearnerCourseSummary[]> {
    await this.expireOverduePendingOrders();
    const [enrolledRows] = await this.db.query<LearnerEnrollmentRow[]>(
      `SELECT
        e.id AS enrollment_id,
        c.id AS course_id,
        c.slug AS course_slug,
        c.title AS course_title,
        c.thumbnail_url AS course_thumbnail_url,
        u.full_name AS creator_name,
        c.pricing_type,
        c.price_idr,
        (SELECT COUNT(*) FROM course_lessons l WHERE l.course_id = c.id) AS total_lessons,
        (SELECT COUNT(*) FROM lesson_progress lp WHERE lp.enrollment_id = e.id) AS completed_lessons,
        cert.certificate_code,
        c.deleted_at AS course_deleted_at,
        e.enrolled_at
       FROM enrollments e
       INNER JOIN courses c ON c.id = e.course_id
       INNER JOIN users u ON u.id = c.creator_id
       LEFT JOIN certificates cert ON cert.enrollment_id = e.id
       WHERE e.user_id = ?
       ORDER BY e.enrolled_at DESC`,
      [userId]
    );

    const enrolledCourseIds = new Set(enrolledRows.map((row) => Number(row.course_id)));
    const items: LearnerCourseSummary[] = enrolledRows.map((row) => {
      const total = Number(row.total_lessons);
      const completed = Number(row.completed_lessons);
      return {
        enrollmentId: Number(row.enrollment_id),
        orderId: null,
        courseId: Number(row.course_id),
        courseSlug: row.course_slug,
        courseTitle: row.course_title,
        courseThumbnailUrl: row.course_thumbnail_url,
        creatorName: row.creator_name,
        pricingType: row.pricing_type,
        priceIdr: Number(row.price_idr),
        basePriceIdr: Number(row.price_idr),
        platformFeeIdr: 0,
        accessStatus: 'ENROLLED',
        orderCode: null,
        bankName: null,
        bankAccountNumber: null,
        bankAccountHolder: null,
        paymentProofSubmitted: false,
        paymentConfirmedAt: null,
        totalLessons: total,
        completedLessons: completed,
        progressPercent: calculateProgressPercent(completed, total),
        certificateCode: row.certificate_code,
        courseArchived: Boolean(row.course_deleted_at),
        updatedAt: new Date(row.enrolled_at),
      };
    });

    const [orderRows] = await this.db.query<LearnerOrderRow[]>(
      `SELECT
        po.id AS order_id,
        po.course_id,
        c.slug AS course_slug,
        c.title AS course_title,
        c.thumbnail_url AS course_thumbnail_url,
        u.full_name AS creator_name,
        c.pricing_type,
        po.base_price_idr,
        po.platform_fee_idr,
        po.amount_idr,
        po.order_code,
        po.bank_name,
        po.bank_account_number,
        po.bank_account_holder,
        po.payment_proof_url,
        po.payment_confirmed_at,
        po.status,
        (SELECT COUNT(*) FROM course_lessons l WHERE l.course_id = c.id) AS total_lessons,
        c.deleted_at AS course_deleted_at,
        po.updated_at
       FROM payment_orders po
       INNER JOIN courses c ON c.id = po.course_id
       INNER JOIN users u ON u.id = c.creator_id
       WHERE po.user_id = ? AND po.status IN ('PENDING', 'EXPIRED', 'CANCELLED')
       ORDER BY po.id DESC`,
      [userId]
    );

    const seenOrderCourses = new Set<number>();
    for (const row of orderRows) {
      const courseId = Number(row.course_id);
      if (enrolledCourseIds.has(courseId) || seenOrderCourses.has(courseId)) {
        continue;
      }
      seenOrderCourses.add(courseId);
      const mappedAccessStatus =
        row.status === PAYMENT_STATUSES.PENDING
          ? 'PENDING_PAYMENT'
          : row.status === PAYMENT_STATUSES.EXPIRED
            ? 'EXPIRED_PAYMENT'
            : 'CANCELLED_PAYMENT';
      const totalAmount = Number(row.amount_idr);
      const baseAmount =
        Number(row.base_price_idr) > 0 ? Number(row.base_price_idr) : totalAmount;
      items.push({
        enrollmentId: null,
        orderId: Number(row.order_id),
        courseId,
        courseSlug: row.course_slug,
        courseTitle: row.course_title,
        courseThumbnailUrl: row.course_thumbnail_url,
        creatorName: row.creator_name,
        pricingType: row.pricing_type,
        priceIdr: totalAmount,
        basePriceIdr: baseAmount,
        platformFeeIdr: Number(row.platform_fee_idr) || 0,
        accessStatus: mappedAccessStatus,
        orderCode: row.order_code,
        bankName: row.bank_name,
        bankAccountNumber: row.bank_account_number,
        bankAccountHolder: row.bank_account_holder,
        paymentProofSubmitted: Boolean(row.payment_proof_url),
        paymentConfirmedAt: row.payment_confirmed_at ? new Date(row.payment_confirmed_at) : null,
        totalLessons: Number(row.total_lessons),
        completedLessons: 0,
        progressPercent: 0,
        certificateCode: null,
        courseArchived: Boolean(row.course_deleted_at),
        updatedAt: new Date(row.updated_at),
      });
    }

    return items;
  }

  async findCertificateByEnrollment(enrollmentId: number): Promise<CertificateEntity | null> {
    const [rows] = await this.db.query<CertificateRow[]>(
      `SELECT
        cert.id, cert.certificate_code, cert.enrollment_id, cert.user_id,
        cert.course_id, c.slug AS course_slug, cert.recipient_name,
        cert.course_title, cert.creator_name, cert.issued_at
       FROM certificates cert
       INNER JOIN courses c ON c.id = cert.course_id
       WHERE cert.enrollment_id = ?
       LIMIT 1`,
      [enrollmentId]
    );
    return rows.length > 0 ? mapCertificateRow(rows[0]) : null;
  }

  async findCertificateByCode(code: string): Promise<CertificateEntity | null> {
    const [rows] = await this.db.query<CertificateRow[]>(
      `SELECT
        cert.id, cert.certificate_code, cert.enrollment_id, cert.user_id,
        cert.course_id, c.slug AS course_slug, cert.recipient_name,
        cert.course_title, cert.creator_name, cert.issued_at
       FROM certificates cert
       INNER JOIN courses c ON c.id = cert.course_id
       WHERE cert.certificate_code = ?
       LIMIT 1`,
      [code.trim()]
    );
    return rows.length > 0 ? mapCertificateRow(rows[0]) : null;
  }

  async createCertificate(input: {
    certificateCode: string;
    enrollmentId: number;
    userId: number;
    courseId: number;
    recipientName: string;
    courseTitle: string;
    creatorName: string;
  }): Promise<CertificateEntity> {
    await this.db.execute(
      `INSERT IGNORE INTO certificates (
        certificate_code, enrollment_id, user_id, course_id,
        recipient_name, course_title, creator_name
      ) VALUES (?, ?, ?, ?, ?, ?, ?)`,
      [
        input.certificateCode,
        input.enrollmentId,
        input.userId,
        input.courseId,
        input.recipientName,
        input.courseTitle,
        input.creatorName,
      ]
    );
    const cert = await this.findCertificateByEnrollment(input.enrollmentId);
    if (!cert) {
      throw new AppError('Gagal menerbitkan sertifikat kelulusan.', 500, 'CERTIFICATE_FAILED');
    }
    return cert;
  }
}

export class MysqlEmailLogRepository implements IEmailLogRepository {
  constructor(private readonly db: Pool) {}

  async create(input: CreateEmailLogRepoInput): Promise<EmailLogEntity> {
    const [result] = await this.db.execute<ResultSetHeader>(
      `INSERT INTO email_logs (
        payment_order_id, recipient_email, subject, html_body, delivery_status, error_message
      ) VALUES (?, ?, ?, ?, ?, ?)`,
      [
        input.paymentOrderId,
        input.recipientEmail,
        input.subject,
        input.htmlBody,
        input.deliveryStatus,
        input.errorMessage,
      ]
    );
    const created = await this.findById(result.insertId);
    if (!created) {
      throw new AppError('Gagal mencatat log email.', 500, 'EMAIL_LOG_FAILED');
    }
    return created;
  }

  async findById(emailLogId: number): Promise<EmailLogEntity | null> {
    const [rows] = await this.db.query<EmailLogRow[]>(
      `SELECT id, payment_order_id, recipient_email, subject, html_body, delivery_status, error_message, created_at
       FROM email_logs
       WHERE id = ?
       LIMIT 1`,
      [emailLogId]
    );
    return rows.length > 0 ? mapEmailLogRow(rows[0]) : null;
  }

  async findLatestByOrderId(
    paymentOrderId: number,
    recipientEmail?: string
  ): Promise<EmailLogEntity | null> {
    const sql = recipientEmail
      ? `SELECT id, payment_order_id, recipient_email, subject, html_body, delivery_status, error_message, created_at
         FROM email_logs
         WHERE payment_order_id = ? AND recipient_email = ?
         ORDER BY id DESC
         LIMIT 1`
      : `SELECT id, payment_order_id, recipient_email, subject, html_body, delivery_status, error_message, created_at
         FROM email_logs
         WHERE payment_order_id = ?
         ORDER BY id DESC
         LIMIT 1`;
    const params = recipientEmail ? [paymentOrderId, recipientEmail] : [paymentOrderId];
    const [rows] = await this.db.query<EmailLogRow[]>(sql, params);
    return rows.length > 0 ? mapEmailLogRow(rows[0]) : null;
  }

  async listByVerifier(creatorId: number | null): Promise<EmailLogEntity[]> {
    const sql =
      creatorId === null
        ? `SELECT id, payment_order_id, recipient_email, subject, html_body, delivery_status, error_message, created_at
           FROM email_logs
           ORDER BY id DESC
           LIMIT 50`
        : `SELECT el.id, el.payment_order_id, el.recipient_email, el.subject, el.html_body, el.delivery_status, el.error_message, el.created_at
           FROM email_logs el
           INNER JOIN payment_orders po ON po.id = el.payment_order_id
           INNER JOIN courses c ON c.id = po.course_id
           WHERE c.creator_id = ?
           ORDER BY el.id DESC
           LIMIT 50`;
    const params = creatorId === null ? [] : [creatorId];
    const [rows] = await this.db.query<EmailLogRow[]>(sql, params);
    return rows.map(mapEmailLogRow);
  }
}
