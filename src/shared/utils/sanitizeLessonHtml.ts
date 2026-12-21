import sanitizeHtml from 'sanitize-html';
import {
  LESSON_ALLOWED_ATTRIBUTES,
  LESSON_ALLOWED_TAGS,
  LESSON_HTML_MAX_LENGTH,
  sanitizeSafeHref,
} from '@/shared/utils/lessonHtmlPolicy';

export {
  LESSON_ALLOWED_ATTRIBUTES,
  LESSON_ALLOWED_TAGS,
  LESSON_HTML_MAX_LENGTH,
  sanitizeSafeHref,
};

const CONTROL_CHARS_RE = /[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g;

function clampTableSpan(rawValue: string | undefined): string | undefined {
  if (!rawValue) return undefined;
  const n = Number.parseInt(rawValue, 10);
  if (!Number.isInteger(n) || n < 2) return undefined;
  return String(Math.min(n, 20));
}

function sanitizeTableCell(
  tagName: string,
  attribs: sanitizeHtml.Attributes
): sanitizeHtml.Tag {
  const nextAttribs: sanitizeHtml.Attributes = {};
  const colspan = clampTableSpan(attribs.colspan);
  const rowspan = clampTableSpan(attribs.rowspan);
  if (colspan) nextAttribs.colspan = colspan;
  if (rowspan) nextAttribs.rowspan = rowspan;
  return { tagName, attribs: nextAttribs };
}

/**
 * Sanitasi ketat HTML ringkasan materi di sisi server.
 * Mencegah XSS (script, on*, svg, iframe, style, javascript:/data:),
 * mXSS, serta vektor XSS-to-LFI (file://, php://, path traversal, img/object/embed).
 */
export function sanitizeLessonHtml(rawInput: string | null | undefined): string | null {
  if (!rawInput || typeof rawInput !== 'string') {
    return null;
  }

  const normalized = rawInput.replace(CONTROL_CHARS_RE, '').trim();
  if (!normalized) {
    return null;
  }

  const bounded = normalized.slice(0, LESSON_HTML_MAX_LENGTH);

  const sanitized = sanitizeHtml(bounded, {
    allowedTags: [...LESSON_ALLOWED_TAGS],
    allowedAttributes: {
      a: ['href', 'target', 'rel'],
      th: ['colspan', 'rowspan'],
      td: ['colspan', 'rowspan'],
    },
    allowedSchemes: ['http', 'https', 'mailto'],
    allowedSchemesByTag: {
      a: ['http', 'https', 'mailto'],
    },
    allowProtocolRelative: false,
    disallowedTagsMode: 'discard',
    enforceHtmlBoundary: true,
    nonTextTags: [
      'style',
      'script',
      'textarea',
      'option',
      'noscript',
      'iframe',
      'frame',
      'frameset',
      'object',
      'embed',
      'applet',
      'svg',
      'math',
      'template',
      'head',
      'title',
    ],
    transformTags: {
      h1: () => ({ tagName: 'h3', attribs: {} }),
      h2: () => ({ tagName: 'h3', attribs: {} }),
      h5: () => ({ tagName: 'h4', attribs: {} }),
      h6: () => ({ tagName: 'h4', attribs: {} }),
      a: (_tagName, attribs): sanitizeHtml.Tag => {
        const safeHref = sanitizeSafeHref(attribs.href);
        if (!safeHref) {
          return { tagName: 'span', attribs: {} };
        }
        if (safeHref.startsWith('mailto:')) {
          return {
            tagName: 'a',
            attribs: { href: safeHref },
          };
        }
        return {
          tagName: 'a',
          attribs: {
            href: safeHref,
            target: '_blank',
            rel: 'noopener noreferrer nofollow',
          },
        };
      },
      th: sanitizeTableCell,
      td: sanitizeTableCell,
    },
    exclusiveFilter: (frame) => {
      if (frame.tag === 'figure' && !frame.text.trim()) {
        return true;
      }
      return false;
    },
  }).trim();

  if (!sanitized) {
    return null;
  }

  const plainCheck = lessonSummaryToPlainText(sanitized, 0);
  if (!plainCheck) {
    return null;
  }

  return sanitized;
}

export function lessonSummaryToPlainText(
  summary: string | null | undefined,
  maxLength = 220
): string {
  if (!summary) return '';
  const spacedBlocks = summary.replace(
    /<\/(?:p|div|li|h[1-6]|blockquote|tr|pre|td|th)>|<br\s*\/?>/gi,
    ' '
  );
  const stripped = sanitizeHtml(spacedBlocks, {
    allowedTags: [],
    allowedAttributes: {},
    nonTextTags: [
      'style',
      'script',
      'textarea',
      'option',
      'noscript',
      'iframe',
      'object',
      'embed',
      'svg',
      'math',
      'template',
    ],
  })
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/gi, "'")
    .replace(/\s+/g, ' ')
    .trim();

  if (!maxLength || stripped.length <= maxLength) {
    return stripped;
  }
  return `${stripped.slice(0, Math.max(1, maxLength - 1)).trimEnd()}…`;
}
