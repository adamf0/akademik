import type { APIRoute } from 'astro';
import { z } from 'zod';
import { getMediator } from '@/mediator/bootstrap';
import {
  COURSE_COMMAND_TYPES,
  type AddCourseModuleCommand,
  type DeleteCourseModuleCommand,
  type UpdateCourseModuleCommand,
} from '@/modules/course/application/CourseCommands';
import type { CourseModuleEntity } from '@/modules/course/domain/Course';
import { AppError } from '@/shared/domain/AppError';
import {
  handleApiError,
  jsonResponse,
  requireAuthUser,
} from '@/presentation/httpHelpers';

const addModuleSchema = z.object({
  title: z.string().trim().min(3, 'Judul modul minimal 3 karakter.').max(200),
});

const updateModuleSchema = z.object({
  moduleId: z.coerce.number().int().positive(),
  title: z.string().trim().min(3, 'Judul modul minimal 3 karakter.').max(200),
});

const deleteModuleSchema = z.object({
  moduleId: z.coerce.number().int().positive(),
});

export const POST: APIRoute = async ({ locals, params, request }) => {
  try {
    const user = requireAuthUser(locals.user);
    const courseId = Number(params.id);
    if (!Number.isInteger(courseId) || courseId <= 0) {
      throw new AppError('ID pelatihan tidak valid.', 400, 'INVALID_ID');
    }
    const body = addModuleSchema.parse(await request.json());
    const moduleEntity = await getMediator().send<CourseModuleEntity>({
      type: COURSE_COMMAND_TYPES.ADD_MODULE,
      actorId: user.userId,
      actorRole: user.role,
      courseId,
      title: body.title,
    } satisfies AddCourseModuleCommand);
    return jsonResponse({ module: moduleEntity }, 201);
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
    const body = updateModuleSchema.parse(await request.json());
    const moduleEntity = await getMediator().send<CourseModuleEntity>({
      type: COURSE_COMMAND_TYPES.UPDATE_MODULE,
      actorId: user.userId,
      actorRole: user.role,
      courseId,
      moduleId: body.moduleId,
      title: body.title,
    } satisfies UpdateCourseModuleCommand);
    return jsonResponse({ module: moduleEntity });
  } catch (error) {
    return handleApiError(error);
  }
};

export const DELETE: APIRoute = async ({ locals, params, request }) => {
  try {
    const user = requireAuthUser(locals.user);
    const courseId = Number(params.id);
    const body = deleteModuleSchema.parse(await request.json());
    await getMediator().send({
      type: COURSE_COMMAND_TYPES.DELETE_MODULE,
      actorId: user.userId,
      actorRole: user.role,
      courseId,
      moduleId: body.moduleId,
    } satisfies DeleteCourseModuleCommand);
    return jsonResponse({ deleted: true });
  } catch (error) {
    return handleApiError(error);
  }
};
