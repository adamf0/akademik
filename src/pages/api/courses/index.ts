import type { APIRoute } from 'astro';
import { getMediator } from '@/mediator/bootstrap';
import {
  COURSE_QUERY_TYPES,
  type ListPublishedCoursesQuery,
} from '@/modules/course/application/CourseQueries';
import type { CourseSummary } from '@/modules/course/domain/Course';
import { PRICING_TYPES, type PricingType } from '@/shared/constants/platform';
import { handleApiError, jsonResponse } from '@/presentation/httpHelpers';

export const GET: APIRoute = async ({ url }) => {
  try {
    const search = url.searchParams.get('q') || undefined;
    const rawPricing = url.searchParams.get('pricing') || undefined;
    const pricingType: PricingType | undefined =
      rawPricing && Object.values(PRICING_TYPES).includes(rawPricing as PricingType)
        ? (rawPricing as PricingType)
        : undefined;
    const hasFreePreview = url.searchParams.get('preview') === '1' || undefined;

    const courses = await getMediator().query<CourseSummary[]>({
      type: COURSE_QUERY_TYPES.LIST_PUBLISHED,
      filter: { search, pricingType, hasFreePreview },
    } satisfies ListPublishedCoursesQuery);

    return jsonResponse({ courses });
  } catch (error) {
    return handleApiError(error);
  }
};
