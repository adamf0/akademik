export const USER_ROLES = {
  LEARNER: 'LEARNER',
  CREATOR: 'CREATOR',
  ADMIN: 'ADMIN',
} as const;

export type UserRole = (typeof USER_ROLES)[keyof typeof USER_ROLES];

export const PRICING_TYPES = {
  FREE: 'FREE',
  PAID: 'PAID',
} as const;

export type PricingType = (typeof PRICING_TYPES)[keyof typeof PRICING_TYPES];

export const PRICING_LABELS: Record<PricingType, string> = {
  FREE: 'Gratis',
  PAID: 'Berbayar',
};

export const PAYMENT_STATUSES = {
  PENDING: 'PENDING',
  VERIFIED: 'VERIFIED',
  EXPIRED: 'EXPIRED',
  CANCELLED: 'CANCELLED',
} as const;

export type PaymentStatus = (typeof PAYMENT_STATUSES)[keyof typeof PAYMENT_STATUSES];

export const PAYMENT_STATUS_LABELS: Record<PaymentStatus, string> = {
  PENDING: 'Menunggu Verifikasi',
  VERIFIED: 'Sudah Dibayar',
  EXPIRED: 'Expired',
  CANCELLED: 'Cancel',
};

export const PAYMENT_EXPIRY_HOURS = 24;
export const PAYMENT_ORDERS_PAGE_SIZE = 10;
export const PLATFORM_FEE_PERCENT = 10;
export const PLATFORM_SUPPORT_EMAIL = 'akademicendekia2@gmail.com';

export const PAYOUT_STATUSES = {
  NOT_APPLICABLE: 'NOT_APPLICABLE',
  UNPAID: 'UNPAID',
  PAID: 'PAID',
} as const;

export type PayoutStatus = (typeof PAYOUT_STATUSES)[keyof typeof PAYOUT_STATUSES];

export const PAYOUT_STATUS_LABELS: Record<PayoutStatus, string> = {
  NOT_APPLICABLE: 'Produk Admin',
  UNPAID: 'Belum Dicairkan',
  PAID: 'Sudah Dicairkan',
};

export const ENROLLMENT_ACCESS_TYPES = {
  FREE: 'FREE',
  PAID_VERIFIED: 'PAID_VERIFIED',
} as const;

export type EnrollmentAccessType =
  (typeof ENROLLMENT_ACCESS_TYPES)[keyof typeof ENROLLMENT_ACCESS_TYPES];

export const EMAIL_DELIVERY_STATUSES = {
  SENT: 'SENT',
  PREVIEW_ONLY: 'PREVIEW_ONLY',
  FAILED: 'FAILED',
} as const;

export type EmailDeliveryStatus =
  (typeof EMAIL_DELIVERY_STATUSES)[keyof typeof EMAIL_DELIVERY_STATUSES];

export const COURSE_LEVELS = [
  'Semua Tingkat',
  'Pemula',
  'Menengah',
  'Lanjutan',
] as const;

export const INDONESIAN_BANKS = [
  // Bank BUMN (Himbara) & Nasional Utama
  'Bank Central Asia (BCA)',
  'Bank Mandiri',
  'Bank Rakyat Indonesia (BRI)',
  'Bank Negara Indonesia (BNI)',
  'Bank Tabungan Negara (BTN)',
  'Bank Syariah Indonesia (BSI)',
  'Bank CIMB Niaga',
  'Bank Permata',
  'Bank Danamon',
  'Bank OCBC Indonesia (OCBC NISP)',
  'Bank Panin',
  'Bank Maybank Indonesia',
  'Bank Mega',
  'Bank Sinarmas',
  'Bank SMBC Indonesia (BTPN / Jenius)',
  'Bank UOB Indonesia',
  'Bank DBS Indonesia',
  'Bank HSBC Indonesia',
  'Bank KB Indonesia (KB Bukopin)',
  'Bank Mayapada Internasional',
  'Bank Muamalat Indonesia',
  'Bank BCA Syariah',

  // Bank Digital Indonesia
  'Bank Jago',
  'Bank Jago Syariah',
  'SeaBank Indonesia',
  'Bank Digital BCA (blu)',
  'Bank Neo Commerce (BNC)',
  'Allo Bank Indonesia',
  'Superbank Indonesia',
  'Krom Bank Indonesia',
  'Bank Raya Indonesia',
  'Bank Saqu (Bank Jasa Jakarta)',
  'Bank Aladin Syariah',
  'Bank Hibank Indonesia',
  'Bank Amar Indonesia',
  'LINE Bank (Bank KEB Hana Indonesia)',

  // Bank Pembangunan Daerah (BPD) Seluruh Indonesia
  'Bank DKI',
  'Bank bjb (BPD Jawa Barat dan Banten)',
  'Bank bjb Syariah',
  'Bank Jateng (BPD Jawa Tengah)',
  'Bank Jatim (BPD Jawa Timur)',
  'Bank BPD DIY',
  'Bank Banten (BPD Banten)',
  'Bank BPD Bali',
  'Bank Aceh Syariah',
  'Bank Sumut (BPD Sumatera Utara)',
  'Bank Nagari (BPD Sumatera Barat)',
  'Bank Riau Kepri Syariah',
  'Bank Jambi (BPD Jambi)',
  'Bank Sumsel Babel',
  'Bank Bengkulu',
  'Bank Lampung',
  'Bank Kalbar (BPD Kalimantan Barat)',
  'Bank Kalteng (BPD Kalimantan Tengah)',
  'Bank Kalsel (BPD Kalimantan Selatan)',
  'Bankaltimtara (BPD Kalimantan Timur dan Utara)',
  'Bank Sulselbar (BPD Sulawesi Selatan dan Barat)',
  'Bank SulutGo (BPD Sulawesi Utara dan Gorontalo)',
  'Bank Sulteng (BPD Sulawesi Tengah)',
  'Bank Sultra (BPD Sulawesi Tenggara)',
  'Bank NTB Syariah',
  'Bank NTT (BPD Nusa Tenggara Timur)',
  'Bank Maluku Malut',
  'Bank Papua',

  // Bank Umum Syariah & Swasta Nasional Lainnya
  'Bank BTPN Syariah',
  'Bank Mega Syariah',
  'Bank Panin Dubai Syariah',
  'Bank Victoria Syariah',
  'Bank Nano Syariah',
  'Bank KB Bukopin Syariah',
  'Bank Artha Graha Internasional',
  'Bank Bumi Arta',
  'Bank Capital Indonesia',
  'Bank China Construction Bank Indonesia (CCB Indonesia)',
  'Bank CTBC Indonesia',
  'Bank Ganesha',
  'Bank ICBC Indonesia',
  'Bank Ina Perdana',
  'Bank Index Selindo',
  'Bank JTrust Indonesia',
  'Bank Maspion Indonesia',
  'Bank Mestika Dharma',
  'Bank Mandiri Taspen (Mantap)',
  'Bank MNC Internasional (MotionBank)',
  'Bank Multiarta Sentosa (Bank MAS)',
  'Bank Nationalnobu (Nobu Bank)',
  'Bank Oke Indonesia (OK Bank)',
  'Bank QNB Indonesia',
  'Bank Sahabat Sampoerna',
  'Bank SBI Indonesia',
  'Bank Shinhan Indonesia',
  'Bank Victoria Internasional',
  'Bank Woori Saudara Indonesia 1906',
  'Bank IBK Indonesia',
  'Bank Mizuho Indonesia',
  'Bank Resona Perdania',
  'Bank ANZ Indonesia',
  'Bank BNP Paribas Indonesia',
  'Bank of India Indonesia',
  'Bank Prima Master',

  // Kantor Cabang Bank Asing (KCBA) di Indonesia
  'Citibank Indonesia',
  'Standard Chartered Bank Indonesia',
  'MUFG Bank Indonesia',
  'JP Morgan Chase Bank Indonesia',
  'Bank of America Indonesia',
  'Bank of China (Hong Kong) Indonesia',
  'Deutsche Bank Indonesia',
] as const;

export const DEFAULT_COURSE_THUMBNAILS = [
  '/images/illustrations/course-engineering.jpg',
  '/images/illustrations/course-data.jpg',
  '/images/illustrations/course-finance.jpg',
] as const;

export const DEFAULT_COURSE_THUMBNAIL = DEFAULT_COURSE_THUMBNAILS[0];

export const VIDEO_SOURCE_TYPES = {
  UPLOAD: 'upload',
  YOUTUBE: 'youtube',
  OTHER: 'other',
} as const;

export type VideoSourceType =
  (typeof VIDEO_SOURCE_TYPES)[keyof typeof VIDEO_SOURCE_TYPES];

export const ALLOWED_VIDEO_EXTENSIONS = ['.mp4', '.webm', '.mov'] as const;

export const WORKSPACE_MODES = {
  CREATOR: 'creator',
  LEARNER: 'learner',
} as const;

export type WorkspaceMode =
  (typeof WORKSPACE_MODES)[keyof typeof WORKSPACE_MODES];

export const WORKSPACE_MODE_COOKIE_NAME = 'cendekia_mode';
export const SESSION_COOKIE_NAME = 'cendekia_session';
export const SESSION_MAX_AGE_SECONDS = 60 * 60 * 24 * 7; // 7 hari
export const MAX_VIDEO_UPLOAD_BYTES = 500 * 1024 * 1024; // 500 MB
export const VIDEO_UPLOAD_CHUNK_BYTES = 1 * 1024 * 1024; // 1 MB per chunk
export const MAX_IMAGE_UPLOAD_BYTES = 5 * 1024 * 1024; // 5 MB
export const MAX_PAYMENT_PROOF_BYTES = 5 * 1024 * 1024; // 5 MB
