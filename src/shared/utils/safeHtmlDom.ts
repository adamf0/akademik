import {
  LESSON_ALLOWED_ATTRIBUTES,
  LESSON_ALLOWED_TAGS,
  sanitizeSafeHref,
} from '@/shared/utils/lessonHtmlPolicy';

interface NativeSanitizerElement extends Element {
  setHTML(
    input: string,
    options?: {
      sanitizer?: {
        elements?: string[];
        attributes?: string[];
      };
    }
  ): void;
}

type DomPurifyModule = typeof import('dompurify');
let domPurifyPromise: Promise<DomPurifyModule['default']> | null = null;

function loadDOMPurify(): Promise<DomPurifyModule['default']> {
  domPurifyPromise ??= import('dompurify').then((mod) => mod.default ?? (mod as unknown as DomPurifyModule['default']));
  return domPurifyPromise;
}

function hardenRenderedAnchorsAndTables(root: HTMLElement): void {
  const anchors = root.querySelectorAll('a');
  for (const anchor of anchors) {
    const safeHref = sanitizeSafeHref(anchor.getAttribute('href'));
    if (!safeHref) {
      const replacement = document.createTextNode(anchor.textContent ?? '');
      anchor.replaceWith(replacement);
      continue;
    }
    anchor.setAttribute('href', safeHref);
    if (safeHref.startsWith('mailto:')) {
      anchor.removeAttribute('target');
      anchor.removeAttribute('rel');
    } else {
      anchor.setAttribute('target', '_blank');
      anchor.setAttribute('rel', 'noopener noreferrer nofollow');
    }
  }

  const cells = root.querySelectorAll('th, td');
  for (const cell of cells) {
    for (const attr of ['colspan', 'rowspan']) {
      const val = cell.getAttribute(attr);
      if (!val) continue;
      const num = Number.parseInt(val, 10);
      if (!Number.isInteger(num) || num < 2) {
        cell.removeAttribute(attr);
      } else {
        cell.setAttribute(attr, String(Math.min(num, 20)));
      }
    }
  }
}

/**
 * Menyisipkan HTML ringkasan materi secara aman ke DOM menggunakan
 * native Sanitizer API (Element.setHTML) bila didukung browser,
 * dan fallback lazy-loaded DOMPurify dengan allowlist identik.
 */
export async function safeSetLessonHtml(
  el: HTMLElement | null,
  rawHtml: string | null | undefined
): Promise<void> {
  if (!el || typeof window === 'undefined') return;
  const html = (rawHtml ?? '').trim();
  if (!html) {
    el.textContent = '';
    return;
  }

  const elements = [...LESSON_ALLOWED_TAGS];
  const attributes = [...LESSON_ALLOWED_ATTRIBUTES];

  if ('setHTML' in Element.prototype) {
    (el as unknown as NativeSanitizerElement).setHTML(html, {
      sanitizer: { elements, attributes },
    });
  } else {
    const DOMPurify = await loadDOMPurify();
    el.innerHTML = DOMPurify.sanitize(html, {
      ALLOWED_TAGS: [...elements, '#text'],
      ALLOWED_ATTR: attributes,
      ALLOW_ARIA_ATTR: false,
      ALLOW_DATA_ATTR: false,
      KEEP_CONTENT: false,
      ALLOWED_URI_REGEXP: /^(?:https?:|mailto:)/i,
    });
  }

  hardenRenderedAnchorsAndTables(el);
}
