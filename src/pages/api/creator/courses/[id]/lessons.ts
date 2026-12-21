import type { APIRoute } from 'astro';
import { z } from 'zod';
import { getMediator } from '@/mediator/bootstrap';
import {
  COURSE_COMMAND_TYPES,
  type AddCourseLessonCommand,
  type DeleteCourseLessonCommand,
  type ToggleLessonPreviewCommand,
  type UpdateCourseLessonCommand,
} from '@/modules/course/application/CourseCommands';
import type { CourseLessonEntity } from '@/modules/course/domain/Course';
import { AppError } from '@/shared/domain/AppError';
import { LESSON_HTML_MAX_LENGTH } from '@/shared/utils/lessonHtmlPolicy';
import {
  handleApiError,
  jsonResponse,
  requireAuthUser,
} from '@/presentation/httpHelpers';

const addLessonSchema = z.object({
  moduleId: z.coerce.number().int().positive(),
  title: z.string().trim().min(3, 'Judul materi minimal 3 karakter.').max(220),
  summary: z
    .string()
    .trim()
    .max(LESSON_HTML_MAX_LENGTH, 'Ringkasan materi terlalu panjang (maksimal 15.000 karakter HTML).')
    .optional(),
  videoUrl: z.string().trim().min(1, 'URL atau file video materi wajib diisi.').max(500),
  durationSeconds: z.coerce
    .number()
    .int()
    .min(1, 'Durasi video minimal 1 detik.')
    .max(86400, 'Durasi video maksimal 24 jam.'),
  isFreePreview: z.boolean().default(false),
});

const updateLessonSchema = addLessonSchema.extend({
  lessonId: z.coerce.number().int().positive(),
});

const togglePreviewSchema = z.object({
  lessonId: z.coerce.number().int().positive(),
  isFreePreview: z.boolean(),
});

const deleteLessonSchema = z.object({
  lessonId: z.coerce.number().int().positive(),
});

export const POST: APIRoute = async ({ locals, params, request }) => {
  try {
    const user = requireAuthUser(locals.user);
    const courseId = Number(params.id);
    if (!Number.isInteger(courseId) || courseId <= 0) {
      throw new AppError('ID pelatihan tidak valid.', 400, 'INVALID_ID');
    }
    const body = addLessonSchema.parse(await request.json());
    const lesson = await getMediator().send<CourseLessonEntity>({
      type: COURSE_COMMAND_TYPES.ADD_LESSON,
      actorId: user.userId,
      actorRole: user.role,
      courseId,
      moduleId: body.moduleId,
      title: body.title,
      summary: body.summary,
      videoUrl: body.videoUrl,
      durationSeconds: body.durationSeconds,
      isFreePreview: body.isFreePreview,
    } satisfies AddCourseLessonCommand);
    return jsonResponse({ lesson }, 201);
  } catch (error) {
    return handleApiError(error);
  }
};

export const PUT: APIRoute = async ({ locals, params, request }) => {
  try {
    const user = requireAuthUser(locals.user);
    const courseId = Number(params.id);
    if (!Number.isInteger(courseId) || courseId <= 0) {
      throw new AppError('ID pelatihan tidak valid.', 400, 'INVALID_ID');
    }
    const body = updateLessonSchema.parse(await request.json());
    const lesson = await getMediator().send<CourseLessonEntity>({
      type: COURSE_COMMAND_TYPES.UPDATE_LESSON,
      actorId: user.userId,
      actorRole: user.role,
      courseId,
      lessonId: body.lessonId,
      moduleId: body.moduleId,
      title: body.title,
      summary: body.summary,
      videoUrl: body.videoUrl,
      durationSeconds: body.durationSeconds,
      isFreePreview: body.isFreePreview,
    } satisfies UpdateCourseLessonCommand);
    return jsonResponse({ lesson });
  } catch (error) {
    return handleApiError(error);
  }
};

export const PATCH: APIRoute = async ({ locals, params, request }) => {
  try {
    const user = requireAuthUser(locals.user);
    const courseId = Number(params.id);
    if (!Number.isInteger(courseId) || courseId <= 0) {
      throw new AppError('ID pelatihan tidak valid.', 400, 'INVALID_ID');
    }
    const body = togglePreviewSchema.parse(await request.json());
    const lesson = await getMediator().send<CourseLessonEntity>({
      type: COURSE_COMMAND_TYPES.TOGGLE_LESSON_PREVIEW,
      actorId: user.userId,
      actorRole: user.role,
      courseId,
      lessonId: body.lessonId,
      isFreePreview: body.isFreePreview,
    } satisfies ToggleLessonPreviewCommand);
    return jsonResponse({ lesson });
  } catch (error) {
    return handleApiError(error);
  }
};

export const DELETE: APIRoute = async ({ locals, params, request }) => {
  try {
    const user = requireAuthUser(locals.user);
    const courseId = Number(params.id);
    const body = deleteLessonSchema.parse(await request.json());
    await getMediator().send({
      type: COURSE_COMMAND_TYPES.DELETE_LESSON,
      actorId: user.userId,
      actorRole: user.role,
      courseId,
      lessonId: body.lessonId,
    } satisfies DeleteCourseLessonCommand);
    return jsonResponse({ deleted: true });
  } catch (error) {
    return handleApiError(error);
  }
};
