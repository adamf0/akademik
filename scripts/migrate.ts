import 'dotenv/config';
import fs from 'node:fs/promises';
import path from 'node:path';
import mysql from 'mysql2/promise';
import { getAppConfig } from '../src/shared/config/env';

async function runMigration() {
  const { db } = getAppConfig();
  const schemaPath = path.resolve(process.cwd(), 'database/schema.sql');
  const sql = await fs.readFile(schemaPath, 'utf8');

  const connection = await mysql.createConnection({
    host: db.host,
    port: db.port,
    user: db.user,
    password: db.password,
    multipleStatements: true,
  });

  try {
    await connection.query(sql);

    async function ensureColumn(
      table: string,
      column: string,
      alterSql: string
    ) {
      const [rows] = await connection.query<mysql.RowDataPacket[]>(
        `SELECT COLUMN_NAME
         FROM information_schema.COLUMNS
         WHERE TABLE_SCHEMA = ? AND TABLE_NAME = ? AND COLUMN_NAME = ?
         LIMIT 1`,
        [db.database, table, column]
      );
      if (rows.length === 0) {
        await connection.query(alterSql);
        console.log(`Kolom '${table}.${column}' ditambahkan pada '${db.database}'.`);
      }
    }

    await ensureColumn(
      'courses',
      'deleted_at',
      `ALTER TABLE \`${db.database}\`.courses
       ADD COLUMN deleted_at TIMESTAMP NULL DEFAULT NULL AFTER is_published,
       ADD INDEX idx_courses_deleted (deleted_at)`
    );

    await ensureColumn(
      'users',
      'creator_fee_agreed_at',
      `ALTER TABLE \`${db.database}\`.users
       ADD COLUMN creator_fee_agreed_at TIMESTAMP NULL DEFAULT NULL AFTER profile_completed`
    );

    await ensureColumn(
      'payment_orders',
      'base_price_idr',
      `ALTER TABLE \`${db.database}\`.payment_orders
       ADD COLUMN base_price_idr INT UNSIGNED NOT NULL DEFAULT 0 AFTER course_id,
       ADD COLUMN platform_fee_idr INT UNSIGNED NOT NULL DEFAULT 0 AFTER base_price_idr`
    );

    await ensureColumn(
      'payment_orders',
      'payment_proof_url',
      `ALTER TABLE \`${db.database}\`.payment_orders
       ADD COLUMN payment_proof_url VARCHAR(500) NULL DEFAULT NULL AFTER expires_at,
       ADD COLUMN payment_proof_note VARCHAR(300) NULL DEFAULT NULL AFTER payment_proof_url,
       ADD COLUMN payment_confirmed_at TIMESTAMP NULL DEFAULT NULL AFTER payment_proof_note`
    );

    await ensureColumn(
      'payment_orders',
      'payout_status',
      `ALTER TABLE \`${db.database}\`.payment_orders
       ADD COLUMN payout_status ENUM('NOT_APPLICABLE', 'UNPAID', 'PAID') NOT NULL DEFAULT 'NOT_APPLICABLE' AFTER verified_at,
       ADD COLUMN payout_amount_idr INT UNSIGNED NOT NULL DEFAULT 0 AFTER payout_status,
       ADD COLUMN payout_at TIMESTAMP NULL DEFAULT NULL AFTER payout_amount_idr,
       ADD COLUMN payout_by INT NULL DEFAULT NULL AFTER payout_at,
       ADD COLUMN payout_note VARCHAR(300) NULL DEFAULT NULL AFTER payout_by,
       ADD COLUMN payout_proof_url VARCHAR(500) NULL DEFAULT NULL AFTER payout_note,
       ADD INDEX idx_orders_payout_status (status, payout_status),
       ADD CONSTRAINT fk_orders_payout_by FOREIGN KEY (payout_by) REFERENCES users(id) ON DELETE SET NULL`
    );

    // Backfill historical orders created before platform fee tracking
    await connection.query(
      `UPDATE \`${db.database}\`.payment_orders
       SET base_price_idr = amount_idr
       WHERE base_price_idr = 0 AND platform_fee_idr = 0 AND amount_idr > 0`
    );

    console.log(`Migrasi skema berhasil pada database '${db.database}'.`);
  } finally {
    await connection.end();
  }
}

runMigration().catch((error) => {
  console.error('Migrasi gagal:', error);
  process.exit(1);
});
