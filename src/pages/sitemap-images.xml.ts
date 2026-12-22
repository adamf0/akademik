import type { APIRoute } from 'astro';
import { getMediator } from '@/mediator/bootstrap';
import {
  COURSE_QUERY_TYPES,
  type ListPublishedCourseDetailsQuery,
} from '@/modules/course/application/CourseQueries';
import type { CourseDetail } from '@/modules/course/domain/Course';
import { discoverPublicLandingImages } from '@/shared/infrastructure/sitemapAssets';
import {
  buildImagesSitemapXml,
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

  const xml = buildImagesSitemapXml(origin, courses, landingImages);

  return new Response(xml, {
    status: 200,
    headers: {
      'Content-Type': 'application/xml; charset=utf-8',
      'Cache-Control': 'public, max-age=300, stale-while-revalidate=600',
    },
  });
};
