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

    const [deletedAtCol] = await connection.query<mysql.RowDataPacket[]>(
      `SELECT COLUMN_NAME
       FROM information_schema.COLUMNS
       WHERE TABLE_SCHEMA = ? AND TABLE_NAME = 'courses' AND COLUMN_NAME = 'deleted_at'
       LIMIT 1`,
      [db.database]
    );
    if (deletedAtCol.length === 0) {
      await connection.query(
        `ALTER TABLE \`${db.database}\`.courses
         ADD COLUMN deleted_at TIMESTAMP NULL DEFAULT NULL AFTER is_published,
         ADD INDEX idx_courses_deleted (deleted_at)`
      );
      console.log(`Kolom soft-delete 'courses.deleted_at' ditambahkan pada '${db.database}'.`);
    }

    console.log(`Migrasi skema berhasil pada database '${db.database}'.`);
  } finally {
    await connection.end();
  }
}

runMigration().catch((error) => {
  console.error('Migrasi gagal:', error);
  process.exit(1);
});
