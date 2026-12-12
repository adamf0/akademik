import mysql, { type Pool } from 'mysql2/promise';
import { getAppConfig } from '@/shared/config/env';

let sharedPool: Pool | null = null;

export function getDatabasePool(): Pool {
  if (!sharedPool) {
    const { db } = getAppConfig();
    sharedPool = mysql.createPool({
      host: db.socketPath ? undefined : db.host,
      port: db.socketPath ? undefined : db.port,
      socketPath: db.socketPath || undefined,
      user: db.user,
      password: db.password,
      database: db.database,
      waitForConnections: true,
      connectionLimit: 10,
      namedPlaceholders: false,
      timezone: 'Z',
    });
  }
  return sharedPool;
}

export async function closeDatabasePool(): Promise<void> {
  if (sharedPool) {
    await sharedPool.end();
    sharedPool = null;
  }
}
