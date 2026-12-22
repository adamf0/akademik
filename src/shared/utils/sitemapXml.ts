import type { CourseDetail, CourseLessonEntity } from '@/modules/course/domain/Course';
import { getAppConfig } from '@/shared/config/env';
import { PRICING_TYPES } from '@/shared/constants/platform';
import {
  parseYouTubeVideoId,
  resolvePlayableVideo,
} from '@/shared/utils/formatters';
import { lessonSummaryToPlainText } from '@/shared/utils/sanitizeLessonHtml';

const XML_INVALID_CHARS_RE = /[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g;
const PRIVATE_PATH_PREFIXES = ['/storage/', '/api/orders/', '/uploads/tmp/'];

export interface SitemapIndexEntry {
  path: string;
  lastModified?: Date | string | null;
}

export interface StaticSitemapPage {
  path: string;
  changefreq: 'always' | 'hourly' | 'daily' | 'weekly' | 'monthly' | 'yearly' | 'never';
  priority: string;
  lastModified?: Date | string | null;
}

export interface PublicImageAsset {
  path: string;
  title: string;
  caption?: string;
  lastModified?: Date | string | null;
}

function isLocalHostname(hostname: string): boolean {
  const lower = hostname.toLowerCase();
  return lower === 'localhost' || lower === '127.0.0.1' || lower === '::1';
}

function parseOrigin(rawUrl?: URL | string | null): URL | null {
  if (!rawUrl) return null;
  try {
    const parsed = rawUrl instanceof URL ? rawUrl : new URL(rawUrl.trim());
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

export function resolveSiteOrigin(
  requestUrl?: URL | string,
  configuredAppUrl?: string
): string {
  const configured = parseOrigin(configuredAppUrl ?? getAppConfig().appUrl);
  if (configured && !isLocalHostname(configured.hostname)) {
    return configured.origin;
  }

  const requested = parseOrigin(requestUrl);
  if (requested && !isLocalHostname(requested.hostname)) {
    return requested.origin;
  }

  return requested?.origin ?? configured?.origin ?? 'https://akademicendekia.com';
}

export function resolveAbsoluteUrl(
  rawPathOrUrl: string | null | undefined,
  origin: string
): string | null {
  if (!rawPathOrUrl || typeof rawPathOrUrl !== 'string') {
    return null;
  }
  const trimmed = rawPathOrUrl.trim();
  if (!trimmed) {
    return null;
  }

  try {
    const base = new URL(origin);
    const resolved = new URL(trimmed, base);
    if (resolved.protocol !== 'http:' && resolved.protocol !== 'https:') {
      return null;
    }
    const lowerPath = resolved.pathname.toLowerCase();
    if (PRIVATE_PATH_PREFIXES.some((prefix) => lowerPath.startsWith(prefix))) {
      return null;
    }
    return resolved.toString();
  } catch {
    return null;
  }
}

export function escapeXml(rawValue: string): string {
  return rawValue
    .replace(XML_INVALID_CHARS_RE, '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

export function formatW3cDate(input?: Date | string | null): string | null {
  if (!input) return null;
  const date = input instanceof Date ? input : new Date(input);
  if (Number.isNaN(date.getTime())) return null;
  return date.toISOString().replace(/\.\d{3}Z$/, 'Z');
}

function truncateText(text: string, maxLength: number): string {
  const clean = text.replace(/\s+/g, ' ').trim();
  if (clean.length <= maxLength) return clean;
  const sliced = clean.slice(0, Math.max(1, maxLength - 3)).trimEnd();
  const lastSpace = sliced.lastIndexOf(' ');
  const bounded = lastSpace > Math.floor(maxLength * 0.6) ? sliced.slice(0, lastSpace) : sliced;
  return `${bounded}...`;
}

function filterPublicCourses(courses: CourseDetail[]): CourseDetail[] {
  return courses.filter((course) => course.isPublished && !course.deletedAt && Boolean(course.slug.trim()));
}

export function getLatestCourseTimestamp(courses: CourseDetail[]): Date | null {
  let latestMs = 0;
  for (const course of filterPublicCourses(courses)) {
    const candidate = course.updatedAt ?? course.createdAt;
    const ms = candidate instanceof Date ? candidate.getTime() : new Date(candidate).getTime();
    if (Number.isFinite(ms) && ms > latestMs) {
      latestMs = ms;
    }
  }
  return latestMs > 0 ? new Date(latestMs) : null;
}

export function buildSitemapIndexXml(
  origin: string,
  entries: SitemapIndexEntry[]
): string {
  const lines = [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<sitemapindex xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
  ];

  for (const entry of entries) {
    const loc = resolveAbsoluteUrl(entry.path, origin);
    if (!loc) continue;
    lines.push('  <sitemap>');
    lines.push(`    <loc>${escapeXml(loc)}</loc>`);
    const lastmod = formatW3cDate(entry.lastModified);
    if (lastmod) {
      lines.push(`    <lastmod>${escapeXml(lastmod)}</lastmod>`);
    }
    lines.push('  </sitemap>');
  }

  lines.push('</sitemapindex>');
  return `${lines.join('\n')}\n`;
}

export const DEFAULT_STATIC_SITEMAP_PAGES: StaticSitemapPage[] = [
  { path: '/', changefreq: 'daily', priority: '1.0' },
  { path: '/syarat-ketentuan', changefreq: 'monthly', priority: '0.4' },
  { path: '/kebijakan-privasi', changefreq: 'monthly', priority: '0.4' },
  { path: '/daftar', changefreq: 'monthly', priority: '0.5' },
  { path: '/masuk', changefreq: 'monthly', priority: '0.3' },
];

export function buildPagesSitemapXml(
  origin: string,
  courses: CourseDetail[],
  staticPages: StaticSitemapPage[] = DEFAULT_STATIC_SITEMAP_PAGES
): string {
  const publicCourses = filterPublicCourses(courses);
  const latestCourseDate = getLatestCourseTimestamp(publicCourses);
  const seenUrls = new Set<string>();

  const lines = [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
  ];

  const appendUrl = (
    path: string,
    changefreq: string,
    priority: string,
    lastModified?: Date | string | null
  ) => {
    const loc = resolveAbsoluteUrl(path, origin);
    if (!loc || seenUrls.has(loc)) return;
    seenUrls.add(loc);
    lines.push('  <url>');
    lines.push(`    <loc>${escapeXml(loc)}</loc>`);
    const lastmod = formatW3cDate(lastModified);
    if (lastmod) {
      lines.push(`    <lastmod>${escapeXml(lastmod)}</lastmod>`);
    }
    lines.push(`    <changefreq>${escapeXml(changefreq)}</changefreq>`);
    lines.push(`    <priority>${escapeXml(priority)}</priority>`);
    lines.push('  </url>');
  };

  for (const page of staticPages) {
    const effectiveLastMod =
      page.path === '/' ? (page.lastModified ?? latestCourseDate) : page.lastModified;
    appendUrl(page.path, page.changefreq, page.priority, effectiveLastMod);
  }

  for (const course of publicCourses) {
    const courseLastMod = course.updatedAt ?? course.createdAt;
    const encodedSlug = encodeURIComponent(course.slug);
    appendUrl(`/pelatihan/${encodedSlug}`, 'weekly', '0.9', courseLastMod);
    appendUrl(`/belajar/${encodedSlug}`, 'weekly', '0.8', courseLastMod);
  }

  lines.push('</urlset>');
  return `${lines.join('\n')}\n`;
}

export function buildImagesSitemapXml(
  origin: string,
  courses: CourseDetail[],
  landingImages: PublicImageAsset[]
): string {
  const publicCourses = filterPublicCourses(courses);

  const lines = [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:image="http://www.google.com/schemas/sitemap-image/1.1">',
  ];

  const appendImageUrlEntry = (
    pagePath: string,
    images: Array<{ loc: string; title: string; caption?: string }>
  ) => {
    const pageLoc = resolveAbsoluteUrl(pagePath, origin);
    if (!pageLoc) return;

    const deduped: Array<{ loc: string; title: string; caption?: string }> = [];
    const seenImg = new Set<string>();
    for (const img of images) {
      const absImg = resolveAbsoluteUrl(img.loc, origin);
      if (!absImg || seenImg.has(absImg)) continue;
      seenImg.add(absImg);
      deduped.push({
        loc: absImg,
        title: truncateText(img.title, 180),
        caption: img.caption ? truncateText(img.caption, 400) : undefined,
      });
      if (deduped.length >= 1000) break;
    }

    if (deduped.length === 0) return;

    lines.push('  <url>');
    lines.push(`    <loc>${escapeXml(pageLoc)}</loc>`);
    for (const img of deduped) {
      lines.push('    <image:image>');
      lines.push(`      <image:loc>${escapeXml(img.loc)}</image:loc>`);
      if (img.caption) {
        lines.push(`      <image:caption>${escapeXml(img.caption)}</image:caption>`);
      }
      if (img.title) {
        lines.push(`      <image:title>${escapeXml(img.title)}</image:title>`);
      }
      lines.push('    </image:image>');
    }
    lines.push('  </url>');
  };

  const homeImages: Array<{ loc: string; title: string; caption?: string }> = [
    ...landingImages.map((asset) => ({
      loc: asset.path,
      title: asset.title,
      caption: asset.caption,
    })),
    ...publicCourses.map((course) => ({
      loc: course.thumbnailUrl,
      title: `Sampul pelatihan ${course.title}`,
      caption: `${course.title} oleh ${course.creatorName} di Akademi Cendekia`,
    })),
  ];
  appendImageUrlEntry('/', homeImages);

  for (const course of publicCourses) {
    const encodedSlug = encodeURIComponent(course.slug);
    const courseImage = {
      loc: course.thumbnailUrl,
      title: `Sampul pelatihan ${course.title}`,
      caption: `${course.title} (${course.levelLabel}) oleh ${course.creatorName}: ${course.subtitle}`,
    };
    appendImageUrlEntry(`/pelatihan/${encodedSlug}`, [courseImage]);
    appendImageUrlEntry(`/belajar/${encodedSlug}`, [
      {
        loc: course.thumbnailUrl,
        title: `Thumbnail ruang belajar ${course.title}`,
        caption: `Ruang belajar video ${course.title} berisi ${course.lessonCount} materi video di Akademi Cendekia`,
      },
    ]);
  }

  lines.push('</urlset>');
  return `${lines.join('\n')}\n`;
}

function buildLessonVideoDescription(
  course: CourseDetail,
  moduleTitle: string,
  lesson: CourseLessonEntity
): string {
  const plainSummary = lessonSummaryToPlainText(lesson.summary, 420);
  if (plainSummary) {
    const punctuated = /[.!?]$/.test(plainSummary) ? plainSummary : `${plainSummary}.`;
    return truncateText(
      `${punctuated} Bagian dari modul "${moduleTitle}" pada pelatihan "${course.title}" oleh ${course.creatorName} di Akademi Cendekia.`,
      2048
    );
  }
  return truncateText(
    `Materi video "${lesson.title}" dalam modul "${moduleTitle}" pada pelatihan "${course.title}" tingkat ${course.levelLabel} oleh ${course.creatorName} di Akademi Cendekia.`,
    2048
  );
}

function buildVideoTags(course: CourseDetail, moduleTitle: string): string[] {
  const rawTags = [
    'Akademi Cendekia',
    'Pelatihan Video',
    course.levelLabel,
    course.pricingType === PRICING_TYPES.FREE ? 'Pelatihan Gratis' : 'Pelatihan Berbayar',
    moduleTitle,
    course.creatorName,
  ];
  const seen = new Set<string>();
  const tags: string[] = [];
  for (const raw of rawTags) {
    const clean = truncateText(raw, 60);
    if (!clean) continue;
    const key = clean.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    tags.push(clean);
    if (tags.length >= 32) break;
  }
  return tags;
}

export function buildVideosSitemapXml(
  origin: string,
  courses: CourseDetail[]
): string {
  const publicCourses = filterPublicCourses(courses);

  const lines = [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:video="http://www.google.com/schemas/sitemap-video/1.1">',
  ];

  for (const course of publicCourses) {
    const encodedSlug = encodeURIComponent(course.slug);
    const classroomPath = `/belajar/${encodedSlug}`;
    const classroomLoc = resolveAbsoluteUrl(classroomPath, origin);
    if (!classroomLoc) continue;

    const lessonEntries: string[] = [];

    for (const mod of course.modules) {
      for (const lesson of mod.lessons) {
        const playable = resolvePlayableVideo(lesson.videoUrl);
        const isPubliclyWatchable =
          course.pricingType === PRICING_TYPES.FREE || lesson.isFreePreview;

        const ytId = parseYouTubeVideoId(lesson.videoUrl);
        const thumbnailLoc =
          resolveAbsoluteUrl(course.thumbnailUrl, origin) ??
          (ytId ? `https://i.ytimg.com/vi/${ytId}/hqdefault.jpg` : null);
        if (!thumbnailLoc) continue;

        let contentLoc: string | null = null;
        let playerLoc: string | null = null;

        if (isPubliclyWatchable) {
          if (playable.kind === 'direct') {
            contentLoc = resolveAbsoluteUrl(playable.url, origin);
          } else {
            playerLoc = resolveAbsoluteUrl(playable.url, origin);
          }
        } else {
          // Paid locked lesson: never expose raw uploaded MP4 or unlisted embed URLs.
          playerLoc = resolveAbsoluteUrl(`${classroomPath}?lesson=${lesson.id}`, origin);
        }

        if (!contentLoc && !playerLoc) continue;

        const videoTitle = truncateText(`${lesson.title} | ${course.title}`, 100);
        const videoDesc = buildLessonVideoDescription(course, mod.title, lesson);
        const duration = Math.round(lesson.durationSeconds);
        const pubDate = formatW3cDate(lesson.createdAt ?? course.createdAt);
        const tags = buildVideoTags(course, mod.title);

        const block: string[] = [];
        block.push('    <video:video>');
        block.push(`      <video:thumbnail_loc>${escapeXml(thumbnailLoc)}</video:thumbnail_loc>`);
        block.push(`      <video:title>${escapeXml(videoTitle)}</video:title>`);
        block.push(`      <video:description>${escapeXml(videoDesc)}</video:description>`);
        if (contentLoc) {
          block.push(`      <video:content_loc>${escapeXml(contentLoc)}</video:content_loc>`);
        }
        if (playerLoc) {
          block.push(`      <video:player_loc>${escapeXml(playerLoc)}</video:player_loc>`);
        }
        if (Number.isFinite(duration) && duration >= 1 && duration <= 28800) {
          block.push(`      <video:duration>${duration}</video:duration>`);
        }
        if (pubDate) {
          block.push(`      <video:publication_date>${escapeXml(pubDate)}</video:publication_date>`);
        }
        block.push('      <video:family_friendly>yes</video:family_friendly>');
        for (const tag of tags) {
          block.push(`      <video:tag>${escapeXml(tag)}</video:tag>`);
        }
        block.push(
          `      <video:requires_subscription>${isPubliclyWatchable ? 'no' : 'yes'}</video:requires_subscription>`
        );
        block.push(`      <video:uploader>${escapeXml(truncateText(course.creatorName, 100))}</video:uploader>`);
        block.push('      <video:live>no</video:live>');
        block.push('    </video:video>');

        lessonEntries.push(block.join('\n'));
      }
    }

    if (lessonEntries.length === 0) continue;

    lines.push('  <url>');
    lines.push(`    <loc>${escapeXml(classroomLoc)}</loc>`);
    lines.push(...lessonEntries);
    lines.push('  </url>');
  }

  lines.push('</urlset>');
  return `${lines.join('\n')}\n`;
}

export function buildRobotsTxt(origin: string): string {
  const sitemapUrl = resolveAbsoluteUrl('/sitemap.xml', origin) ?? 'https://akademicendekia.com/sitemap.xml';
  const disallowLines = [
    'Disallow: /api/',
    'Disallow: /studio',
    'Disallow: /profil',
    'Disallow: /uploads/tmp/',
  ];

  const aiCrawlers = [
    'GPTBot',
    'OAI-SearchBot',
    'ChatGPT-User',
    'PerplexityBot',
    'ClaudeBot',
    'Google-Extended',
  ];

  const blockedArchivers = [
    'ia_archiver',
    'archive.org_bot',
    'heritrix',
    'archive.today',
    'CCBot',
    'HTTrack',
    'WebCopier',
    'SiteSucker',
  ];

  const sections = [
    ['User-agent: *', 'Allow: /', ...disallowLines].join('\n'),
    ...aiCrawlers.map((bot) => [`User-agent: ${bot}`, 'Allow: /', ...disallowLines].join('\n')),
    ...blockedArchivers.map((bot) => [`User-agent: ${bot}`, 'Disallow: /'].join('\n')),
    `Sitemap: ${sitemapUrl}`,
  ];

  return `${sections.join('\n\n')}\n`;
}
