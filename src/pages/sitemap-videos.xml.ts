import type { APIRoute } from 'astro';
import { getMediator } from '@/mediator/bootstrap';
import {
  COURSE_QUERY_TYPES,
  type ListPublishedCourseDetailsQuery,
} from '@/modules/course/application/CourseQueries';
import type { CourseDetail } from '@/modules/course/domain/Course';
import {
  buildVideosSitemapXml,
  resolveSiteOrigin,
} from '@/shared/utils/sitemapXml';

export const GET: APIRoute = async ({ url }) => {
  const origin = resolveSiteOrigin(url);
  const courses = await getMediator().query<CourseDetail[]>({
    type: COURSE_QUERY_TYPES.LIST_PUBLISHED_DETAILS,
  } satisfies ListPublishedCourseDetailsQuery);

  const xml = buildVideosSitemapXml(origin, courses);

  return new Response(xml, {
    status: 200,
    headers: {
      'Content-Type': 'application/xml; charset=utf-8',
      'Cache-Control': 'public, max-age=300, stale-while-revalidate=600',
    },
  });
};
