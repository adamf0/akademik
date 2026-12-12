import type { APIRoute } from 'astro';
import { z } from 'zod';
import { getMediator } from '@/mediator/bootstrap';
import {
  ENROLLMENT_COMMAND_TYPES,
  type CompleteLessonCommand,
  type CompleteLessonResult,
} from '@/modules/enrollment/application/EnrollmentCommands';
import {
  handleApiError,
  jsonResponse,
  requireAuthUser,
} from '@/presentation/httpHelpers';

const progressSchema = z.object({
  courseId: z.coerce.number().int().positive(),
  lessonId: z.coerce.number().int().positive(),
});

export const POST: APIRoute = async ({ locals, request }) => {
  try {
    const user = requireAuthUser(locals.user);
    const body = progressSchema.parse(await request.json());

    const result = await getMediator().send<CompleteLessonResult>({
      type: ENROLLMENT_COMMAND_TYPES.COMPLETE_LESSON,
      userId: user.userId,
      courseId: body.courseId,
      lessonId: body.lessonId,
    } satisfies CompleteLessonCommand);

    return jsonResponse(result);
  } catch (error) {
    return handleApiError(error);
  }
};
