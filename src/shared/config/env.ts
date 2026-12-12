export interface AppConfig {
  appName: string;
  appUrl: string;
  sessionSecret: string;
  db: {
    host: string;
    port: number;
    socketPath: string;
    user: string;
    password: string;
    database: string;
  };
  smtp: {
    host: string;
    port: number;
    secure: boolean;
    user: string;
    pass: string;
    from: string;
  };
}

function readEnv(key: string, fallback = ''): string {
  const fromProcess = typeof process !== 'undefined' ? process.env?.[key] : undefined;
  if (fromProcess !== undefined) {
    return fromProcess;
  }
  const metaEnv = (import.meta as unknown as { env?: Record<string, string | undefined> }).env;
  if (metaEnv && metaEnv[key] !== undefined) {
    return metaEnv[key] ?? fallback;
  }
  return fallback;
}

export function getAppConfig(): AppConfig {
  return {
    appName: readEnv('APP_NAME', 'Cendekia'),
    appUrl: readEnv('APP_URL', 'http://localhost:4321'),
    sessionSecret: readEnv(
      'SESSION_SECRET',
      'cendekia-local-dev-secret-do-not-use-in-production'
    ),
    db: {
      host: readEnv('DB_HOST', '127.0.0.1'),
      port: Number(readEnv('DB_PORT', '3306')) || 3306,
      socketPath: readEnv('DB_SOCKET_PATH', ''),
      user: readEnv('DB_USER', 'root'),
      password: readEnv('DB_PASSWORD', ''),
      database: readEnv('DB_NAME', 'cendekia_lms'),
    },
    smtp: {
      host: readEnv('SMTP_HOST', ''),
      port: Number(readEnv('SMTP_PORT', '587')) || 587,
      secure: readEnv('SMTP_SECURE', 'false') === 'true',
      user: readEnv('SMTP_USER', ''),
      pass: readEnv('SMTP_PASS', ''),
      from: readEnv('SMTP_FROM', 'Cendekia <tagihan@cendekia.id>'),
    },
  };
}
