import type {
  CourseDetail,
  CourseLessonEntity,
  CourseSummary,
} from '@/modules/course/domain/Course';
import {
  PLATFORM_FEE_PERCENT,
  PLATFORM_SUPPORT_EMAIL,
  PRICING_TYPES,
} from '@/shared/constants/platform';
import {
  calculatePaymentBreakdown,
  formatDurationSeconds,
  formatRupiah,
  resolvePlayableVideo,
  splitDurationSeconds,
} from '@/shared/utils/formatters';
import { lessonSummaryToPlainText } from '@/shared/utils/sanitizeLessonHtml';
import { formatW3cDate, resolveAbsoluteUrl } from '@/shared/utils/sitemapXml';

export const BRAND_NAME = 'Akademi Cendekia';
export const DEFAULT_SITE_OG_IMAGE = '/images/illustrations/hero-learner-hexagon.jpg';
export const ORGANIZATION_LOGO_PATH = '/android-chrome-512x512.png';

export interface GeoFactItem {
  label: string;
  value: string;
}

export interface GeoFaqItem {
  question: string;
  answer: string;
}

export interface PageSeoGeoMetadata {
  title: string;
  seoDescription: string;
  geoDescription: string;
  keywords: string;
  author: string;
  canonicalUrl: string;
  robots: string;
  ogType: string;
  ogImage: string;
  ogImageAlt: string;
  jsonLd: Array<Record<string, unknown>>;
}

export interface CourseDetailSeoGeo extends PageSeoGeoMetadata {
  geoKeyFacts: GeoFactItem[];
  geoFaqItems: GeoFaqItem[];
}

export interface ClassroomSeoGeo extends PageSeoGeoMetadata {
  classroomFacts: GeoFactItem[];
  activeLessonTitle: string | null;
}

export function serializeJsonLd(payload: unknown): string {
  return JSON.stringify(payload)
    .replace(/</g, '\\u003c')
    .replace(/>/g, '\\u003e')
    .replace(/&/g, '\\u0026')
    .replace(/\u2028/g, '\\u2028')
    .replace(/\u2029/g, '\\u2029');
}

export function toIso8601Duration(totalSeconds: number): string {
  const { hours, minutes, seconds } = splitDurationSeconds(totalSeconds);
  let iso = 'PT';
  if (hours > 0) iso += `${hours}H`;
  if (minutes > 0) iso += `${minutes}M`;
  if (seconds > 0 || iso === 'PT') iso += `${seconds}S`;
  return iso;
}

export function truncateAtWord(rawText: string, maxLength: number): string {
  const normalized = rawText.replace(/\s+/g, ' ').trim();
  if (normalized.length <= maxLength) {
    return normalized;
  }
  const slice = normalized.slice(0, Math.max(1, maxLength - 3)).trimEnd();
  const lastSpace = slice.lastIndexOf(' ');
  const cut = lastSpace > Math.floor(maxLength * 0.6) ? slice.slice(0, lastSpace) : slice;
  return `${cut.replace(/[.,;:!?-]+$/, '')}...`;
}

function buildOrganizationNode(origin: string): Record<string, unknown> {
  const logoUrl =
    resolveAbsoluteUrl(ORGANIZATION_LOGO_PATH, origin) ??
    `${origin}${ORGANIZATION_LOGO_PATH}`;
  return {
    '@type': 'Organization',
    name: BRAND_NAME,
    alternateName: 'Cendekia',
    url: origin,
    logo: logoUrl,
    email: PLATFORM_SUPPORT_EMAIL,
    contactPoint: [
      {
        '@type': 'ContactPoint',
        contactType: 'customer support',
        email: PLATFORM_SUPPORT_EMAIL,
        availableLanguage: ['Indonesian'],
      },
    ],
  };
}

function buildInstructorNode(course: CourseSummary): Record<string, unknown> {
  return {
    '@type': 'Person',
    name: course.creatorName,
    ...(course.creatorProfession ? { jobTitle: course.creatorProfession } : {}),
  };
}

function buildPricingSummaryPhrase(course: CourseSummary): string {
  if (course.pricingType === PRICING_TYPES.FREE) {
    return 'gratis penuh tanpa biaya';
  }
  const breakdown = calculatePaymentBreakdown(course.priceIdr);
  const previewNote =
    course.freePreviewCount > 0 ? ` dan ${course.freePreviewCount} video preview gratis` : '';
  return `harga kelas ${formatRupiah(breakdown.basePriceIdr)} (total ${formatRupiah(breakdown.totalPayableIdr)} termasuk biaya aplikasi ${PLATFORM_FEE_PERCENT}%)${previewNote}`;
}

function buildKeywordsList(items: Array<string | null | undefined>): string {
  const seen = new Set<string>();
  const result: string[] = [];
  for (const item of items) {
    const clean = (item ?? '').replace(/\s+/g, ' ').trim();
    if (!clean) continue;
    const key = clean.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    result.push(clean);
    if (result.length >= 12) break;
  }
  return result.join(', ');
}

function buildVideoObjectNode(
  course: CourseDetail,
  moduleTitle: string,
  lesson: CourseLessonEntity,
  origin: string
): Record<string, unknown> {
  const encodedSlug = encodeURIComponent(course.slug);
  const lessonPageUrl = `${origin}/belajar/${encodedSlug}?lesson=${lesson.id}`;
  const isPubliclyWatchable =
    course.pricingType === PRICING_TYPES.FREE || lesson.isFreePreview;
  const playable = resolvePlayableVideo(lesson.videoUrl);
  const thumbnailUrl =
    resolveAbsoluteUrl(course.thumbnailUrl, origin) ??
    resolveAbsoluteUrl(DEFAULT_SITE_OG_IMAGE, origin) ??
    `${origin}${DEFAULT_SITE_OG_IMAGE}`;
  const plainSummary = lessonSummaryToPlainText(lesson.summary, 280);
  const punctuatedSummary = plainSummary
    ? /[.!?]$/.test(plainSummary)
      ? plainSummary
      : `${plainSummary}.`
    : '';
  const description = punctuatedSummary
    ? `${punctuatedSummary} Bagian dari modul "${moduleTitle}" pada pelatihan "${course.title}" di ${BRAND_NAME}.`
    : `Materi video "${lesson.title}" dalam modul "${moduleTitle}" pada pelatihan "${course.title}" oleh ${course.creatorName} di ${BRAND_NAME}.`;
  const uploadDate = formatW3cDate(lesson.createdAt ?? course.createdAt);

  const node: Record<string, unknown> = {
    '@type': 'VideoObject',
    name: lesson.title,
    description,
    thumbnailUrl: [thumbnailUrl],
    inLanguage: 'id',
    isAccessibleForFree: isPubliclyWatchable,
    ...(lesson.durationSeconds > 0 ? { duration: toIso8601Duration(lesson.durationSeconds) } : {}),
    ...(uploadDate ? { uploadDate } : {}),
    author: buildInstructorNode(course),
    publisher: buildOrganizationNode(origin),
  };

  if (isPubliclyWatchable) {
    if (playable.kind === 'direct') {
      const contentUrl = resolveAbsoluteUrl(playable.url, origin);
      if (contentUrl) node.contentUrl = contentUrl;
    } else {
      const embedUrl = resolveAbsoluteUrl(playable.url, origin);
      if (embedUrl) node.embedUrl = embedUrl;
    }
  } else {
    // Keep paid locked video files private while exposing discoverable watch-page metadata.
    node.embedUrl = lessonPageUrl;
  }

  return node;
}

export function buildCourseDetailSeoGeo(
  course: CourseDetail,
  origin: string
): CourseDetailSeoGeo {
  const encodedSlug = encodeURIComponent(course.slug);
  const canonicalUrl = `${origin}/pelatihan/${encodedSlug}`;
  const ogImage =
    resolveAbsoluteUrl(course.thumbnailUrl, origin) ??
    `${origin}${DEFAULT_SITE_OG_IMAGE}`;
  const durationLabel = formatDurationSeconds(course.totalDurationSeconds);
  const creatorAttribution = course.creatorProfession
    ? `${course.creatorName} (${course.creatorProfession})`
    : course.creatorName;
  const moduleTitles = course.modules.map((mod) => mod.title).filter(Boolean);
  const topTopics = moduleTitles.slice(0, 4).join(', ');
  const breakdown =
    course.pricingType === PRICING_TYPES.PAID
      ? calculatePaymentBreakdown(course.priceIdr)
      : null;

  const shortPricing =
    course.pricingType === PRICING_TYPES.FREE
      ? 'Gratis penuh'
      : `Mulai ${formatRupiah(course.priceIdr)}${course.freePreviewCount > 0 ? ` (${course.freePreviewCount} preview gratis)` : ''}`;

  const seoDescription = truncateAtWord(
    `Pelatihan video ${course.title} oleh ${course.creatorName} di ${BRAND_NAME}. ${course.moduleCount} modul, ${course.lessonCount} video (${durationLabel}), tingkat ${course.levelLabel}, ${shortPricing}, bersertifikat resmi.`,
    160
  );

  const topicSentence = topTopics
    ? ` Topik utama mencakup ${topTopics}${moduleTitles.length > 4 ? ` serta ${moduleTitles.length - 4} modul lanjutan lainnya` : ''}.`
    : '';

  const geoDescription = truncateAtWord(
    `${course.title} adalah pelatihan video mandiri berbahasa Indonesia di ${BRAND_NAME} yang disusun oleh ${creatorAttribution} untuk tingkat ${course.levelLabel}. Kurikulum terdiri dari ${course.moduleCount} modul dan ${course.lessonCount} materi video dengan total durasi ${durationLabel}.${topicSentence} Skema akses ${buildPricingSummaryPhrase(course)}. Seluruh materi dipelajari secara fokus tanpa distraksi forum atau chat dan menghasilkan sertifikat kelulusan resmi berkode verifikasi unik setelah semua video diselesaikan.`,
    520
  );

  const geoKeyFacts: GeoFactItem[] = [
    { label: 'Pengajar', value: creatorAttribution },
    { label: 'Tingkat Materi', value: course.levelLabel },
    {
      label: 'Struktur Kurikulum',
      value: `${course.moduleCount} modul, ${course.lessonCount} materi video`,
    },
    { label: 'Total Durasi Video', value: durationLabel },
    {
      label: 'Skema Biaya',
      value:
        breakdown !== null
          ? `${formatRupiah(breakdown.basePriceIdr)} + biaya aplikasi ${PLATFORM_FEE_PERCENT}% (${formatRupiah(breakdown.platformFeeIdr)}) = ${formatRupiah(breakdown.totalPayableIdr)}`
          : 'Gratis penuh (Rp 0)',
    },
    {
      label: 'Materi Preview Gratis',
      value:
        course.pricingType === PRICING_TYPES.FREE
          ? `Semua ${course.lessonCount} video terbuka gratis`
          : course.freePreviewCount > 0
            ? `${course.freePreviewCount} video dapat ditonton gratis sebelum membeli`
            : 'Akses terbuka setelah pembayaran terverifikasi',
    },
    {
      label: 'Sertifikat Kelulusan',
      value: 'Sertifikat resmi berkode unik otomatis setelah seluruh video selesai',
    },
    {
      label: 'Bahasa & Format',
      value: 'Bahasa Indonesia, video belajar mandiri terstruktur',
    },
  ];

  const geoFaqItems: GeoFaqItem[] = [
    {
      question: `Apa saja materi yang dipelajari pada pelatihan ${course.title}?`,
      answer:
        moduleTitles.length > 0
          ? `Pelatihan ${course.title} terdiri dari ${course.moduleCount} modul dan ${course.lessonCount} materi video berdurasi total ${durationLabel}, meliputi ${moduleTitles.slice(0, 6).join(', ')}${moduleTitles.length > 6 ? ', dan modul pelengkap lainnya' : ''}.`
          : `Pelatihan ${course.title} disusun sebagai materi video terstruktur untuk tingkat ${course.levelLabel} oleh ${creatorAttribution} di ${BRAND_NAME}.`,
    },
    {
      question: `Berapa biaya mengikuti pelatihan ${course.title} dan bagaimana cara pembayarannya?`,
      answer:
        breakdown !== null
          ? `Harga kelas ${course.title} adalah ${formatRupiah(breakdown.basePriceIdr)}. Sistem menambahkan biaya aplikasi ${PLATFORM_FEE_PERCENT}% (${formatRupiah(breakdown.platformFeeIdr)}), sehingga total yang ditransfer peserta adalah ${formatRupiah(breakdown.totalPayableIdr)} ke rekening bank resmi Admin ${BRAND_NAME}. Setelah mengunggah bukti transfer, Admin memverifikasi pembayaran untuk membuka akses penuh.`
          : `Pelatihan ${course.title} tersedia secara gratis penuh (Rp 0). Peserta cukup masuk ke akun ${BRAND_NAME} dan langsung mengakses seluruh ${course.lessonCount} materi video tanpa biaya transfer.`,
    },
    {
      question: `Apakah ada video preview gratis pada pelatihan ${course.title}?`,
      answer:
        course.pricingType === PRICING_TYPES.FREE
          ? `Ya, seluruh ${course.lessonCount} video pada pelatihan ${course.title} dapat diakses dan dipelajari secara gratis penuh.`
          : course.freePreviewCount > 0
            ? `Ya, tersedia ${course.freePreviewCount} materi video preview gratis yang dapat langsung Anda tonton di ruang belajar ${origin}/belajar/${encodedSlug} sebelum memutuskan membeli akses penuh.`
            : `Saat ini pelatihan ${course.title} menggunakan skema berbayar penuh. Anda dapat meninjau silabus lengkap dan ringkasan materi di halaman ini sebelum melakukan pendaftaran.`,
    },
    {
      question: `Siapa pengajar pelatihan ${course.title} dan apakah peserta memperoleh sertifikat?`,
      answer: `Pelatihan ini disusun oleh ${creatorAttribution}. Setiap peserta yang menyelesaikan seluruh ${course.lessonCount} materi video di ruang belajar ${BRAND_NAME} otomatis memperoleh sertifikat kelulusan resmi berkode verifikasi unik yang dapat diunduh.`,
    },
  ];

  const isIndexable = course.isPublished && !course.deletedAt;
  const datePublished = formatW3cDate(course.createdAt);
  const dateModified = formatW3cDate(course.updatedAt ?? course.createdAt);

  const courseSchema: Record<string, unknown> = {
    '@context': 'https://schema.org',
    '@type': 'Course',
    name: course.title,
    description: geoDescription,
    url: canonicalUrl,
    image: [ogImage],
    inLanguage: 'id',
    educationalLevel: course.levelLabel,
    isAccessibleForFree: course.pricingType === PRICING_TYPES.FREE,
    educationalCredentialAwarded: `Sertifikat Kelulusan Resmi ${BRAND_NAME}`,
    provider: buildOrganizationNode(origin),
    instructor: buildInstructorNode(course),
    ...(datePublished ? { datePublished } : {}),
    ...(dateModified ? { dateModified } : {}),
    hasCourseInstance: {
      '@type': 'CourseInstance',
      courseMode: 'online',
      inLanguage: 'id',
      ...(course.totalDurationSeconds > 0
        ? { courseWorkload: toIso8601Duration(course.totalDurationSeconds) }
        : {}),
      instructor: buildInstructorNode(course),
    },
    offers: {
      '@type': 'Offer',
      category: course.pricingType === PRICING_TYPES.FREE ? 'Free' : 'Paid',
      price: breakdown ? breakdown.totalPayableIdr : 0,
      priceCurrency: 'IDR',
      availability: isIndexable
        ? 'https://schema.org/InStock'
        : 'https://schema.org/Discontinued',
      url: canonicalUrl,
      ...(breakdown
        ? {
            description: `Harga kelas ${formatRupiah(breakdown.basePriceIdr)} ditambah biaya aplikasi ${PLATFORM_FEE_PERCENT}% (${formatRupiah(breakdown.platformFeeIdr)}).`,
          }
        : {}),
    },
    ...(course.modules.length > 0
      ? {
          syllabusSections: course.modules.map((mod) => ({
            '@type': 'Syllabus',
            name: mod.title,
            description: `${mod.lessons.length} materi video: ${mod.lessons
              .slice(0, 5)
              .map((l) => l.title)
              .join(', ')}`,
          })),
        }
      : {}),
  };

  const breadcrumbSchema: Record<string, unknown> = {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: [
      {
        '@type': 'ListItem',
        position: 1,
        name: 'Beranda',
        item: origin,
      },
      {
        '@type': 'ListItem',
        position: 2,
        name: 'Pelatihan',
        item: `${origin}/pelatihan`,
      },
      {
        '@type': 'ListItem',
        position: 3,
        name: course.title,
        item: canonicalUrl,
      },
    ],
  };

  const faqSchema: Record<string, unknown> = {
    '@context': 'https://schema.org',
    '@type': 'FAQPage',
    mainEntity: geoFaqItems.map((item) => ({
      '@type': 'Question',
      name: item.question,
      acceptedAnswer: {
        '@type': 'Answer',
        text: item.answer,
      },
    })),
  };

  return {
    title: course.title,
    seoDescription,
    geoDescription,
    keywords: buildKeywordsList([
      course.title,
      course.levelLabel,
      course.creatorName,
      ...moduleTitles.slice(0, 4),
      'pelatihan video online',
      'kursus bersertifikat',
      BRAND_NAME,
    ]),
    author: creatorAttribution,
    canonicalUrl,
    robots: isIndexable
      ? 'index, follow, noarchive, max-image-preview:large, max-video-preview:-1'
      : 'noindex, nofollow, noarchive',
    ogType: 'website',
    ogImage,
    ogImageAlt: `Sampul pelatihan ${course.title} oleh ${course.creatorName}`,
    geoKeyFacts,
    geoFaqItems,
    jsonLd: [courseSchema, breadcrumbSchema, faqSchema],
  };
}

export function buildClassroomSeoGeo(
  course: CourseDetail,
  origin: string,
  activeLesson?: CourseLessonEntity | null
): ClassroomSeoGeo {
  const encodedSlug = encodeURIComponent(course.slug);
  const canonicalUrl = `${origin}/belajar/${encodedSlug}`;
  const detailUrl = `${origin}/pelatihan/${encodedSlug}`;
  const ogImage =
    resolveAbsoluteUrl(course.thumbnailUrl, origin) ??
    `${origin}${DEFAULT_SITE_OG_IMAGE}`;
  const durationLabel = formatDurationSeconds(course.totalDurationSeconds);
  const creatorAttribution = course.creatorProfession
    ? `${course.creatorName} (${course.creatorProfession})`
    : course.creatorName;
  const allLessons = course.modules.flatMap((mod) =>
    mod.lessons.map((lesson) => ({ moduleTitle: mod.title, lesson }))
  );
  const moduleTitles = course.modules.map((mod) => mod.title).filter(Boolean);

  const activeLessonPlain = activeLesson
    ? lessonSummaryToPlainText(activeLesson.summary, 180)
    : '';

  const pageTitle = activeLesson
    ? `${activeLesson.title} | Belajar ${course.title}`
    : `Belajar ${course.title}`;

  const seoDescription = activeLesson
    ? truncateAtWord(
        `Tonton materi "${activeLesson.title}" (${formatDurationSeconds(activeLesson.durationSeconds)}) pada ruang belajar ${course.title} oleh ${course.creatorName} di ${BRAND_NAME}.${activeLessonPlain ? ` ${activeLessonPlain}` : ''}`,
        160
      )
    : truncateAtWord(
        `Ruang belajar video ${course.title} oleh ${course.creatorName} di ${BRAND_NAME}. ${course.moduleCount} modul, ${course.lessonCount} video (${durationLabel}), ${course.pricingType === PRICING_TYPES.FREE ? 'akses gratis penuh' : course.freePreviewCount > 0 ? `${course.freePreviewCount} preview gratis` : 'kurikulum terstruktur'} hingga sertifikat resmi.`,
        160
      );

  const activeLessonSentence = activeLesson
    ? ` Materi yang sedang dibuka adalah "${activeLesson.title}" berdurasi ${formatDurationSeconds(activeLesson.durationSeconds)}${activeLessonPlain ? ` yang membahas ${activeLessonPlain}` : ''}.`
    : '';

  const geoDescription = truncateAtWord(
    `Halaman ruang belajar resmi untuk pelatihan video "${course.title}" (${course.levelLabel}) oleh ${creatorAttribution} di ${BRAND_NAME}. Ruang belajar ini memuat ${course.moduleCount} modul dan ${course.lessonCount} video terstruktur dengan total durasi ${durationLabel}${moduleTitles.length > 0 ? `, meliputi ${moduleTitles.slice(0, 5).join(', ')}` : ''}.${activeLessonSentence} ${course.pricingType === PRICING_TYPES.FREE ? 'Seluruh video dapat diputar gratis penuh.' : course.freePreviewCount > 0 ? `Tersedia ${course.freePreviewCount} video preview gratis sebelum membeli akses penuh.` : 'Seluruh video terbuka setelah pembayaran diverifikasi Admin.'} Penyelesaian seluruh video otomatis menerbitkan sertifikat kelulusan resmi berkode unik.`,
    520
  );

  const classroomFacts: GeoFactItem[] = [
    { label: 'Pelatihan', value: course.title },
    { label: 'Pengajar', value: creatorAttribution },
    { label: 'Tingkat', value: course.levelLabel },
    {
      label: 'Total Materi',
      value: `${course.moduleCount} modul, ${course.lessonCount} video (${durationLabel})`,
    },
    {
      label: 'Akses Video',
      value:
        course.pricingType === PRICING_TYPES.FREE
          ? 'Gratis penuh'
          : course.freePreviewCount > 0
            ? `${course.freePreviewCount} preview gratis, akses penuh berbayar`
            : 'Akses penuh setelah verifikasi pembayaran',
    },
    {
      label: 'Kelulusan',
      value: 'Sertifikat resmi berkode unik otomatis setelah 100% materi selesai',
    },
  ];

  const isIndexable = course.isPublished && !course.deletedAt;
  const datePublished = formatW3cDate(course.createdAt);
  const dateModified = formatW3cDate(course.updatedAt ?? course.createdAt);

  const videoNodes = allLessons
    .slice(0, 50)
    .map(({ moduleTitle, lesson }) =>
      buildVideoObjectNode(course, moduleTitle, lesson, origin)
    );

  const learningResourceSchema: Record<string, unknown> = {
    '@context': 'https://schema.org',
    '@type': 'LearningResource',
    name: activeLesson ? `${activeLesson.title} - ${course.title}` : `Ruang Belajar ${course.title}`,
    description: geoDescription,
    url: canonicalUrl,
    image: [ogImage],
    inLanguage: 'id',
    learningResourceType: 'Video Pelatihan Terstruktur',
    educationalLevel: course.levelLabel,
    isAccessibleForFree: course.pricingType === PRICING_TYPES.FREE,
    ...(course.totalDurationSeconds > 0
      ? { timeRequired: toIso8601Duration(course.totalDurationSeconds) }
      : {}),
    ...(datePublished ? { datePublished } : {}),
    ...(dateModified ? { dateModified } : {}),
    author: buildInstructorNode(course),
    provider: buildOrganizationNode(origin),
    isPartOf: {
      '@type': 'Course',
      name: course.title,
      url: detailUrl,
    },
    ...(moduleTitles.length > 0 ? { about: moduleTitles } : {}),
    ...(videoNodes.length > 0 ? { hasPart: videoNodes } : {}),
  };

  const breadcrumbSchema: Record<string, unknown> = {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: [
      {
        '@type': 'ListItem',
        position: 1,
        name: 'Beranda',
        item: origin,
      },
      {
        '@type': 'ListItem',
        position: 2,
        name: course.title,
        item: detailUrl,
      },
      {
        '@type': 'ListItem',
        position: 3,
        name: 'Ruang Belajar',
        item: canonicalUrl,
      },
    ],
  };

  return {
    title: pageTitle,
    seoDescription,
    geoDescription,
    keywords: buildKeywordsList([
      course.title,
      activeLesson?.title,
      `belajar ${course.title}`,
      course.levelLabel,
      course.creatorName,
      ...moduleTitles.slice(0, 3),
      'ruang belajar video',
      BRAND_NAME,
    ]),
    author: creatorAttribution,
    canonicalUrl,
    robots: isIndexable
      ? 'index, follow, noarchive, max-image-preview:large, max-video-preview:-1'
      : 'noindex, nofollow, noarchive',
    ogType: 'video.other',
    ogImage,
    ogImageAlt: `Ruang belajar video ${course.title} di ${BRAND_NAME}`,
    classroomFacts,
    activeLessonTitle: activeLesson?.title ?? null,
    jsonLd: [learningResourceSchema, breadcrumbSchema],
  };
}

export function buildLandingSeoGeo(
  origin: string,
  courses: CourseSummary[],
  faqItems: GeoFaqItem[]
): PageSeoGeoMetadata {
  const ogImage = `${origin}${DEFAULT_SITE_OG_IMAGE}`;
  const totalLessons = courses.reduce((sum, c) => sum + c.lessonCount, 0);
  const seoDescription = truncateAtWord(
    `${BRAND_NAME}: platform pelatihan video mandiri terstruktur dengan ${courses.length} kelas aktif dan ${totalLessons} materi video untuk mahasiswa, dosen, dan profesional, lengkap sertifikat resmi.`,
    160
  );
  const geoDescription = `${BRAND_NAME} (${origin}) adalah platform pelatihan video mandiri berbahasa Indonesia yang menyediakan ${courses.length} kelas terstruktur dengan total ${totalLessons} materi video untuk mahasiswa, dosen, peneliti, dan profesional lintas bidang. Tersedia kelas gratis penuh, kelas berbayar dengan preview video gratis, pembayaran transfer bank terpusat dengan verifikasi transparan, serta sertifikat kelulusan resmi berkode unik tanpa distraksi forum atau chat.`;

  const organizationSchema: Record<string, unknown> = {
    '@context': 'https://schema.org',
    ...buildOrganizationNode(origin),
    description: geoDescription,
  };

  const websiteSchema: Record<string, unknown> = {
    '@context': 'https://schema.org',
    '@type': 'WebSite',
    name: BRAND_NAME,
    alternateName: 'Cendekia',
    url: origin,
    inLanguage: 'id',
    description: seoDescription,
  };

  const itemListSchema: Record<string, unknown> = {
    '@context': 'https://schema.org',
    '@type': 'ItemList',
    name: `Katalog Pelatihan Video ${BRAND_NAME}`,
    numberOfItems: courses.length,
    itemListElement: courses.slice(0, 30).map((course, idx) => ({
      '@type': 'ListItem',
      position: idx + 1,
      url: `${origin}/pelatihan/${encodeURIComponent(course.slug)}`,
      name: course.title,
    })),
  };

  const faqSchema: Record<string, unknown> = {
    '@context': 'https://schema.org',
    '@type': 'FAQPage',
    mainEntity: faqItems.map((item) => ({
      '@type': 'Question',
      name: item.question,
      acceptedAnswer: {
        '@type': 'Answer',
        text: item.answer,
      },
    })),
  };

  return {
    title: 'Pelatihan Video Terstruktur untuk Semua Kalangan',
    seoDescription,
    geoDescription,
    keywords:
      'Akademi Cendekia, Cendekia, pelatihan video online, kursus online bersertifikat, pelatihan dosen mahasiswa, belajar mandiri video Indonesia',
    author: BRAND_NAME,
    canonicalUrl: origin,
    robots: 'index, follow, noarchive, max-image-preview:large, max-video-preview:-1',
    ogType: 'website',
    ogImage,
    ogImageAlt: 'Akademi Cendekia platform pelatihan video terstruktur',
    jsonLd: [organizationSchema, websiteSchema, itemListSchema, faqSchema],
  };
}
