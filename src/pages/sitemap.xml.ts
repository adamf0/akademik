import type { APIRoute } from 'astro';
import { getMediator } from '@/mediator/bootstrap';
import {
  COURSE_QUERY_TYPES,
  type ListPublishedCourseDetailsQuery,
} from '@/modules/course/application/CourseQueries';
import type { CourseDetail } from '@/modules/course/domain/Course';
import { discoverPublicLandingImages } from '@/shared/infrastructure/sitemapAssets';
import {
  buildSitemapIndexXml,
  getLatestCourseTimestamp,
  resolveSiteOrigin,
} from '@/shared/utils/sitemapXml';

export const GET: APIRoute = async ({ url }) => {
  const origin = resolveSiteOrigin(url);
  const [courses, landingImages] = await Promise.all([
    getMediator().query<CourseDetail[]>({
      type: COURSE_QUERY_TYPES.LIST_PUBLISHED_DETAILS,
    } satisfies ListPublishedCourseDetailsQuery),
    discoverPublicLandingImages(),
  ]);

  const latestCourseDate = getLatestCourseTimestamp(courses);
  let latestImageMs = latestCourseDate ? latestCourseDate.getTime() : 0;
  for (const img of landingImages) {
    if (!img.lastModified) continue;
    const ms =
      img.lastModified instanceof Date
        ? img.lastModified.getTime()
        : new Date(img.lastModified).getTime();
    if (Number.isFinite(ms) && ms > latestImageMs) {
      latestImageMs = ms;
    }
  }
  const latestImageDate = latestImageMs > 0 ? new Date(latestImageMs) : latestCourseDate;

  const xml = buildSitemapIndexXml(origin, [
    { path: '/sitemap-pages.xml', lastModified: latestCourseDate },
    { path: '/sitemap-images.xml', lastModified: latestImageDate },
    { path: '/sitemap-videos.xml', lastModified: latestCourseDate },
  ]);

  return new Response(xml, {
    status: 200,
    headers: {
      'Content-Type': 'application/xml; charset=utf-8',
      'Cache-Control': 'public, max-age=300, stale-while-revalidate=600',
    },
  });
};
