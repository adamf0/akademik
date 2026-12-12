function randomHexToken(byteCount: number): string {
  const bytes = new Uint8Array(byteCount);
  globalThis.crypto.getRandomValues(bytes);
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0'))
    .join('')
    .toUpperCase();
}

export function formatRupiah(amountIdr: number): string {
  if (!Number.isFinite(amountIdr) || amountIdr <= 0) {
    return 'Gratis';
  }
  return new Intl.NumberFormat('id-ID', {
    style: 'currency',
    currency: 'IDR',
    maximumFractionDigits: 0,
  }).format(amountIdr);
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

export interface PlayableVideoDescriptor {
  kind: 'embed' | 'direct';
  url: string;
  provider: 'youtube' | 'vimeo' | 'direct';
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
