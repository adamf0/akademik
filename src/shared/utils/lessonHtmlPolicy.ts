export const LESSON_HTML_MAX_LENGTH = 15_000;

export const LESSON_ALLOWED_TAGS = [
  'p',
  'br',
  'strong',
  'b',
  'em',
  'i',
  'u',
  's',
  'code',
  'pre',
  'blockquote',
  'ul',
  'ol',
  'li',
  'h3',
  'h4',
  'hr',
  'a',
  'table',
  'thead',
  'tbody',
  'tr',
  'th',
  'td',
  'figure',
  'span',
] as const;

export const LESSON_ALLOWED_ATTRIBUTES = [
  'href',
  'target',
  'rel',
  'colspan',
  'rowspan',
] as const;

const ALL_CONTROL_CHARS_RE = /[\u0000-\u001f\u007f]/g;
const PATH_TRAVERSAL_RE = /(?:^|[\\/])\.\.(?:[\\/]|$)|%2e%2e/i;

/**
 * Validasi ketat URL tautan agar hanya mengizinkan http:, https:, atau mailto:.
 * Menolak javascript:, data:, vbscript:, file:, php:, phar:, protocol-relative //, dan path traversal.
 */
export function sanitizeSafeHref(rawHref: string | null | undefined): string | null {
  if (!rawHref) return null;
  const cleaned = rawHref.replace(ALL_CONTROL_CHARS_RE, '').trim();
  if (!cleaned || cleaned.startsWith('//') || cleaned.includes('\\')) {
    return null;
  }
  if (PATH_TRAVERSAL_RE.test(cleaned)) {
    return null;
  }

  let parsed: URL;
  try {
    parsed = new URL(cleaned);
  } catch {
    return null;
  }

  if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
    if (!parsed.hostname) return null;
    return parsed.toString();
  }
  if (parsed.protocol === 'mailto:') {
    return parsed.toString();
  }
  return null;
}
