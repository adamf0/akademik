import { PLATFORM_FEE_PERCENT } from '@/shared/constants/platform';

function randomHexToken(byteCount: number): string {
  const bytes = new Uint8Array(byteCount);
  globalThis.crypto.getRandomValues(bytes);
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0'))
    .join('')
    .toUpperCase();
}

const IDR_CURRENCY_FORMATTER = new Intl.NumberFormat('id-ID', {
  style: 'currency',
  currency: 'IDR',
  maximumFractionDigits: 0,
});

export function formatRupiah(
  amountIdr: number,
  options?: { freeOnZero?: boolean }
): string {
  const safe = Number.isFinite(amountIdr) && amountIdr > 0 ? amountIdr : 0;
  if (safe === 0 && options?.freeOnZero !== false) {
    return 'Gratis';
  }
  return IDR_CURRENCY_FORMATTER.format(safe);
}

export function formatRupiahInput(amountIdr: number): string {
  if (!Number.isFinite(amountIdr) || amountIdr <= 0) {
    return '';
  }
  return new Intl.NumberFormat('id-ID', {
    maximumFractionDigits: 0,
  }).format(Math.floor(amountIdr));
}

export function parseRupiahInput(rawValue: string): number {
  const digits = rawValue.replace(/\D/g, '');
  if (!digits) {
    return 0;
  }
  const parsed = Number.parseInt(digits, 10);
  return Number.isSafeInteger(parsed) ? parsed : 0;
}

export function formatDateIndonesia(dateInput: Date | string): string {
  const date = typeof dateInput === 'string' ? new Date(dateInput) : dateInput;
  if (Number.isNaN(date.getTime())) {
    return '-';
  }
  return new Intl.DateTimeFormat('id-ID', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  }).format(date);
}

export function formatDateTimeIndonesia(dateInput: Date | string): string {
  const date = typeof dateInput === 'string' ? new Date(dateInput) : dateInput;
  if (Number.isNaN(date.getTime())) {
    return '-';
  }
  return new Intl.DateTimeFormat('id-ID', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).format(date);
}

export interface DurationParts {
  hours: number;
  minutes: number;
  seconds: number;
}

export function splitDurationSeconds(totalSeconds: number): DurationParts {
  const safe = Number.isFinite(totalSeconds) ? Math.max(0, Math.round(totalSeconds)) : 0;
  const hours = Math.floor(safe / 3600);
  const minutes = Math.floor((safe % 3600) / 60);
  const seconds = safe % 60;
  return { hours, minutes, seconds };
}

export function combineDurationSeconds(
  hours: number,
  minutes: number,
  seconds: number
): number {
  const h = Number.isFinite(hours) ? Math.max(0, Math.floor(hours)) : 0;
  const m = Number.isFinite(minutes) ? Math.max(0, Math.floor(minutes)) : 0;
  const s = Number.isFinite(seconds) ? Math.max(0, Math.floor(seconds)) : 0;
  return h * 3600 + m * 60 + s;
}

export function formatDurationSeconds(totalSeconds: number): string {
  const { hours, minutes, seconds } = splitDurationSeconds(totalSeconds);
  const parts: string[] = [];
  if (hours > 0) parts.push(`${hours} jam`);
  if (minutes > 0) parts.push(`${minutes} menit`);
  if (seconds > 0 || parts.length === 0) parts.push(`${seconds} detik`);
  return parts.join(' ');
}

export function parseIso8601DurationSeconds(iso: string): number | null {
  const match = /^PT(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?$/i.exec(iso.trim());
  if (!match) return null;
  const hours = Number.parseInt(match[1] || '0', 10);
  const minutes = Number.parseInt(match[2] || '0', 10);
  const seconds = Number.parseInt(match[3] || '0', 10);
  const total = combineDurationSeconds(hours, minutes, seconds);
  return total > 0 ? total : null;
}

const YOUTUBE_ID_PATTERN = /^[a-zA-Z0-9_-]{11}$/;
const VIMEO_ID_PATTERN = /^\d{4,15}$/;

export function parseYouTubeVideoId(rawUrl: string): string | null {
  const trimmed = rawUrl.trim();
  if (!trimmed) return null;
  try {
    const parsed = new URL(trimmed);
    const host = parsed.hostname.replace(/^www\./, '').toLowerCase();
    let candidate: string | null = null;
    if (host === 'youtu.be') {
      candidate = parsed.pathname.split('/').filter(Boolean)[0] ?? null;
    } else if (host === 'youtube.com' || host === 'm.youtube.com' || host === 'music.youtube.com' || host === 'youtube-nocookie.com') {
      if (parsed.pathname === '/watch') {
        candidate = parsed.searchParams.get('v');
      } else {
        const segments = parsed.pathname.split('/').filter(Boolean);
        if (
          segments.length >= 2 &&
          (segments[0] === 'embed' || segments[0] === 'shorts' || segments[0] === 'live')
        ) {
          candidate = segments[1];
        }
      }
    }
    return candidate && YOUTUBE_ID_PATTERN.test(candidate) ? candidate : null;
  } catch {
    return null;
  }
}

export function parseVimeoVideoId(rawUrl: string): string | null {
  const trimmed = rawUrl.trim();
  if (!trimmed) return null;
  try {
    const parsed = new URL(trimmed);
    const host = parsed.hostname.replace(/^www\./, '').toLowerCase();
    const segments = parsed.pathname.split('/').filter(Boolean);
    if (host === 'vimeo.com' && segments[0] && VIMEO_ID_PATTERN.test(segments[0])) {
      return segments[0];
    }
    if (
      host === 'player.vimeo.com' &&
      segments[0] === 'video' &&
      segments[1] &&
      VIMEO_ID_PATTERN.test(segments[1])
    ) {
      return segments[1];
    }
    return null;
  } catch {
    return null;
  }
}

const GOOGLE_DRIVE_FILE_ID_PATTERN = /^[A-Za-z0-9_-]{10,100}$/;

export function parseGoogleDriveFileId(rawUrl: string): string | null {
  const trimmed = rawUrl.trim();
  if (!trimmed) return null;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return null;
    const host = parsed.hostname.replace(/^www\./, '').toLowerCase();
    if (host !== 'drive.google.com' && host !== 'drive.usercontent.google.com') {
      return null;
    }

    const segments = parsed.pathname.split('/').filter(Boolean);
    // Matches /file/d/<ID>/... and /file/u/<n>/d/<ID>/...
    const dIndex = segments.indexOf('d');
    if (
      segments[0] === 'file' &&
      dIndex >= 1 &&
      segments[dIndex + 1] &&
      GOOGLE_DRIVE_FILE_ID_PATTERN.test(segments[dIndex + 1])
    ) {
      return segments[dIndex + 1];
    }

    // Matches /open?id=<ID>, /uc?id=<ID>, and /download?id=<ID>
    const queryId = parsed.searchParams.get('id')?.trim() ?? '';
    if (
      (segments[0] === 'open' || segments[0] === 'uc' || segments[0] === 'download') &&
      GOOGLE_DRIVE_FILE_ID_PATTERN.test(queryId)
    ) {
      return queryId;
    }

    return null;
  } catch {
    return null;
  }
}

export type GoogleDriveAvailability =
  | 'ok'
  | 'restricted'
  | 'unavailable'
  | 'not_video'
  | 'unknown';

export interface GoogleDrivePreviewMetadata {
  availability: GoogleDriveAvailability;
  warningMessage: string | null;
}

export function parseGoogleDrivePreviewMetadata(
  html: string,
  finalUrl: string,
  status: number
): GoogleDrivePreviewMetadata {
  if (status === 404) {
    return {
      availability: 'unavailable',
      warningMessage: 'File Google Drive tidak ditemukan atau sudah dihapus.',
    };
  }

  if (
    status === 401 ||
    status === 403 ||
    /^https?:\/\/accounts\.google\.com\//i.test(finalUrl)
  ) {
    return {
      availability: 'restricted',
      warningMessage: 'File Google Drive ini masih dibatasi (Restricted).',
    };
  }

  if (status >= 200 && status < 300) {
    const mimeMatch = /"docs-dm"\s*:\s*"([^"]+)"/.exec(html);
    if (mimeMatch) {
      const mime = mimeMatch[1].toLowerCase();
      if (!mime.startsWith('video/') && mime !== 'application/octet-stream') {
        return {
          availability: 'not_video',
          warningMessage: 'Tautan Google Drive ini bukan file video.',
        };
      }
    }

    if (html.includes('itemJson:') || /"docs-dm"\s*:\s*"video\//i.test(html)) {
      return { availability: 'ok', warningMessage: null };
    }
  }

  return { availability: 'unknown', warningMessage: null };
}

export function parseMp4DurationSeconds(bytes: Uint8Array): number | null {
  if (bytes.byteLength < 32) return null;
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const limit = bytes.byteLength - 24;

  for (let pos = 4; pos <= limit; pos += 1) {
    if (
      bytes[pos] !== 0x6d || // 'm'
      bytes[pos + 1] !== 0x76 || // 'v'
      bytes[pos + 2] !== 0x68 || // 'h'
      bytes[pos + 3] !== 0x64 // 'd'
    ) {
      continue;
    }

    const boxSize = view.getUint32(pos - 4, false);
    const version = bytes[pos + 4];
    const flags = (bytes[pos + 5] << 16) | (bytes[pos + 6] << 8) | bytes[pos + 7];
    if (flags !== 0 || boxSize < 96 || boxSize > 256) continue;

    let timescale = 0;
    let duration = 0;
    if (version === 0 && pos + 24 <= bytes.byteLength) {
      timescale = view.getUint32(pos + 16, false);
      duration = view.getUint32(pos + 20, false);
    } else if (version === 1 && pos + 36 <= bytes.byteLength) {
      timescale = view.getUint32(pos + 24, false);
      const hi = view.getUint32(pos + 28, false);
      const lo = view.getUint32(pos + 32, false);
      duration = hi * 4294967296 + lo;
    } else {
      continue;
    }

    if (timescale > 0 && timescale <= 10_000_000 && duration > 0) {
      const seconds = Math.round(duration / timescale);
      if (seconds >= 1 && seconds <= 86400 * 7) {
        return seconds;
      }
    }
  }

  return null;
}

export type YouTubeAvailability =
  | 'ok'
  | 'private'
  | 'embed_disabled'
  | 'unavailable'
  | 'unknown';

export interface YouTubeWatchMetadata {
  durationSeconds: number | null;
  availability: YouTubeAvailability;
  isUnlisted: boolean;
  warningMessage: string | null;
}

export function parseYouTubeWatchMetadata(html: string): YouTubeWatchMetadata {
  let durationSeconds: number | null = null;

  const lengthMatch = /"lengthSeconds"\s*:\s*"(\d+)"/.exec(html);
  if (lengthMatch) {
    const parsed = Number.parseInt(lengthMatch[1], 10);
    if (Number.isFinite(parsed) && parsed > 0) durationSeconds = parsed;
  }

  if (durationSeconds === null) {
    const approxMsMatch = /"approxDurationMs"\s*:\s*"(\d+)"/.exec(html);
    if (approxMsMatch) {
      const ms = Number.parseInt(approxMsMatch[1], 10);
      if (Number.isFinite(ms) && ms > 0) durationSeconds = Math.round(ms / 1000);
    }
  }

  if (durationSeconds === null) {
    const metaDurationMatch =
      /<meta\s+itemprop=["']duration["']\s+content=["'](PT[^"']+)["']/i.exec(html);
    if (metaDurationMatch) {
      durationSeconds = parseIso8601DurationSeconds(metaDurationMatch[1]);
    }
  }

  const isUnlisted = /"isUnlisted"\s*:\s*true\b/.test(html);
  const psSnippetMatch = /"playabilityStatus"\s*:\s*\{[\s\S]{0,700}/.exec(html);
  const psSnippet = psSnippetMatch ? psSnippetMatch[0] : '';
  const statusMatch = /"status"\s*:\s*"([A-Z_]+)"/.exec(psSnippet);
  const status = statusMatch ? statusMatch[1] : null;
  const reasonMatch = /"reason"\s*:\s*"([^"]+)"/.exec(psSnippet);
  const reasonText = reasonMatch ? reasonMatch[1] : '';
  const embedDisabled = /"playableInEmbed"\s*:\s*false\b/.test(psSnippet);

  if (
    status === 'LOGIN_REQUIRED' &&
    (/private/i.test(reasonText) || /private video/i.test(psSnippet))
  ) {
    return {
      durationSeconds: null,
      availability: 'private',
      isUnlisted: false,
      warningMessage: 'Video YouTube ini disetel ke Pribadi (Private).',
    };
  }

  if (embedDisabled) {
    return {
      durationSeconds,
      availability: 'embed_disabled',
      isUnlisted,
      warningMessage: 'Penyematan (embed) video YouTube ini dinonaktifkan.',
    };
  }

  if (status === 'ERROR' || status === 'UNPLAYABLE') {
    return {
      durationSeconds: null,
      availability: 'unavailable',
      isUnlisted,
      warningMessage: 'Video YouTube ini tidak tersedia atau telah dihapus.',
    };
  }

  if (status === 'OK') {
    return {
      durationSeconds,
      availability: 'ok',
      isUnlisted,
      warningMessage: null,
    };
  }

  return {
    durationSeconds,
    availability: 'unknown',
    isUnlisted,
    warningMessage: null,
  };
}

export interface PlayableVideoDescriptor {
  kind: 'embed' | 'direct';
  url: string;
  provider: 'youtube' | 'vimeo' | 'google-drive' | 'direct';
}

export function resolvePlayableVideo(rawUrl: string): PlayableVideoDescriptor {
  const trimmed = rawUrl.trim();
  const ytId = parseYouTubeVideoId(trimmed);
  if (ytId) {
    return {
      kind: 'embed',
      url: `https://www.youtube.com/embed/${ytId}`,
      provider: 'youtube',
    };
  }
  const vimeoId = parseVimeoVideoId(trimmed);
  if (vimeoId) {
    return {
      kind: 'embed',
      url: `https://player.vimeo.com/video/${vimeoId}`,
      provider: 'vimeo',
    };
  }
  const driveId = parseGoogleDriveFileId(trimmed);
  if (driveId) {
    return {
      kind: 'embed',
      url: `https://drive.google.com/file/d/${driveId}/preview`,
      provider: 'google-drive',
    };
  }
  return {
    kind: 'direct',
    url: trimmed,
    provider: 'direct',
  };
}

export function formatFileSize(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 B';
  if (bytes < 1024) return `${Math.round(bytes)} B`;
  const kb = bytes / 1024;
  if (kb < 1024) {
    return `${new Intl.NumberFormat('id-ID', { maximumFractionDigits: 1 }).format(kb)} KB`;
  }
  const mb = kb / 1024;
  if (mb < 1024) {
    return `${new Intl.NumberFormat('id-ID', { maximumFractionDigits: 2 }).format(mb)} MB`;
  }
  const gb = mb / 1024;
  return `${new Intl.NumberFormat('id-ID', { maximumFractionDigits: 2 }).format(gb)} GB`;
}

export function formatUploadSpeed(bytesPerSecond: number): string {
  if (!Number.isFinite(bytesPerSecond) || bytesPerSecond <= 0) {
    return '0 KB/dtk';
  }
  const kb = bytesPerSecond / 1024;
  if (kb < 1024) {
    return `${new Intl.NumberFormat('id-ID', { maximumFractionDigits: 0 }).format(kb)} KB/dtk`;
  }
  const mb = kb / 1024;
  return `${new Intl.NumberFormat('id-ID', { maximumFractionDigits: 2 }).format(mb)} MB/dtk`;
}

export function slugifyText(rawText: string): string {
  const base = rawText
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[^\w\s-]/g, '')
    .trim()
    .replace(/[\s_-]+/g, '-')
    .replace(/^-+|-+$/g, '');
  return base || 'pelatihan';
}

export function generateOrderCode(now = new Date()): string {
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const day = String(now.getDate()).padStart(2, '0');
  const suffix = randomHexToken(2);
  return `CDK-${year}${month}${day}-${suffix}`;
}

export function generateCertificateCode(now = new Date()): string {
  const year = now.getFullYear();
  const token = randomHexToken(4);
  return `CERT-CDK-${year}-${token}`;
}

export function escapeHtml(raw: string): string {
  return raw
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function buildPaginationPages(
  currentPage: number,
  totalPages: number
): Array<number | 'ellipsis'> {
  if (totalPages <= 5) {
    return Array.from({ length: totalPages }, (_, idx) => idx + 1);
  }
  const pages: Array<number | 'ellipsis'> = [1];
  const start = Math.max(2, currentPage - 1);
  const end = Math.min(totalPages - 1, currentPage + 1);

  if (start > 2) pages.push('ellipsis');
  for (let p = start; p <= end; p += 1) {
    pages.push(p);
  }
  if (end < totalPages - 1) pages.push('ellipsis');
  pages.push(totalPages);
  return pages;
}

export interface PaymentBreakdown {
  basePriceIdr: number;
  platformFeePercent: number;
  platformFeeIdr: number;
  totalPayableIdr: number;
}

export function calculatePaymentBreakdown(
  basePriceIdr: number,
  feePercent = PLATFORM_FEE_PERCENT
): PaymentBreakdown {
  const safeBase = Number.isFinite(basePriceIdr) && basePriceIdr > 0 ? Math.round(basePriceIdr) : 0;
  if (safeBase === 0) {
    return {
      basePriceIdr: 0,
      platformFeePercent: 0,
      platformFeeIdr: 0,
      totalPayableIdr: 0,
    };
  }
  const safePercent = Number.isFinite(feePercent) && feePercent > 0 ? feePercent : 0;
  const platformFeeIdr = Math.round((safeBase * safePercent) / 100);
  return {
    basePriceIdr: safeBase,
    platformFeePercent: safePercent,
    platformFeeIdr,
    totalPayableIdr: safeBase + platformFeeIdr,
  };
}

export function normalizeWhatsAppDigits(phoneNumber: string | null | undefined): string | null {
  if (!phoneNumber) return null;
  const digits = phoneNumber.replace(/\D/g, '');
  if (digits.length < 9 || digits.length > 16) return null;
  if (digits.startsWith('0')) {
    return `62${digits.slice(1)}`;
  }
  if (digits.startsWith('8')) {
    return `62${digits}`;
  }
  return digits;
}

export function buildWhatsAppUrl(
  phoneNumber: string | null | undefined,
  message: string
): string | null {
  const normalized = normalizeWhatsAppDigits(phoneNumber);
  if (!normalized) return null;
  const text = message.trim();
  return text
    ? `https://wa.me/${normalized}?text=${encodeURIComponent(text)}`
    : `https://wa.me/${normalized}`;
}
