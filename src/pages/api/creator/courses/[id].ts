import type { APIRoute } from 'astro';
import { z } from 'zod';
import { getMediator } from '@/mediator/bootstrap';
import {
  COURSE_COMMAND_TYPES,
  type DeleteCourseCommand,
  type UpdateCourseCommand,
} from '@/modules/course/application/CourseCommands';
import type { BankAccountConfig, CourseDetail } from '@/modules/course/domain/Course';
import { PRICING_TYPES } from '@/shared/constants/platform';
import { AppError } from '@/shared/domain/AppError';
import {
  handleApiError,
  jsonResponse,
  requireAuthUser,
} from '@/presentation/httpHelpers';

const updateCourseSchema = z.object({
  title: z
    .string()
    .trim()
    .min(5, 'Judul pelatihan minimal 5 karakter.')
    .max(200, 'Judul pelatihan maksimal 200 karakter.'),
  subtitle: z
    .string()
    .trim()
    .min(10, 'Ringkasan singkat minimal 10 karakter.')
    .max(320, 'Ringkasan singkat maksimal 320 karakter.'),
  description: z
    .string()
    .trim()
    .min(20, 'Deskripsi lengkap pelatihan minimal 20 karakter.')
    .max(5000, 'Deskripsi lengkap pelatihan maksimal 5.000 karakter.'),
  levelLabel: z.string().trim().min(2, 'Tingkat pelatihan wajib dipilih.').max(60),
  thumbnailUrl: z.string().trim().max(500).default(''),
  pricingType: z.enum([PRICING_TYPES.FREE, PRICING_TYPES.PAID]),
  priceIdr: z.coerce.number().int().min(0).default(0),
  bankAccount: z
    .object({
      bankName: z.string().trim().max(100),
      accountNumber: z.string().trim().max(60),
      accountHolderName: z.string().trim().max(140),
    })
    .nullable()
    .optional(),
  isPublished: z.boolean().default(true),
});

function parseId(raw: string | undefined): number {
  const num = Number(raw);
  if (!Number.isInteger(num) || num <= 0) {
    throw new AppError('ID pelatihan tidak valid.', 400, 'INVALID_ID');
  }
  return num;
}

export const PUT: APIRoute = async ({ locals, params, request }) => {
  try {
    const user = requireAuthUser(locals.user);
    const courseId = parseId(params.id);
    const body = updateCourseSchema.parse(await request.json());

    const bank: BankAccountConfig | null =
      body.bankAccount &&
      (body.bankAccount.bankName ||
        body.bankAccount.accountNumber ||
        body.bankAccount.accountHolderName)
        ? body.bankAccount
        : null;

    const course = await getMediator().send<CourseDetail>({
      type: COURSE_COMMAND_TYPES.UPDATE_COURSE,
      actorId: user.userId,
      actorRole: user.role,
      courseId,
      title: body.title,
      subtitle: body.subtitle,
      description: body.description,
      levelLabel: body.levelLabel,
      thumbnailUrl: body.thumbnailUrl,
      pricingType: body.pricingType,
      priceIdr: body.priceIdr,
      bankAccount: bank,
      isPublished: body.isPublished,
    } satisfies UpdateCourseCommand);

    return jsonResponse({ course });
  } catch (error) {
    return handleApiError(error);
  }
};

export const DELETE: APIRoute = async ({ locals, params }) => {
  try {
    const user = requireAuthUser(locals.user);
    const courseId = parseId(params.id);
    await getMediator().send({
      type: COURSE_COMMAND_TYPES.DELETE_COURSE,
      actorId: user.userId,
      actorRole: user.role,
      courseId,
    } satisfies DeleteCourseCommand);
    return jsonResponse({ deleted: true });
  } catch (error) {
    return handleApiError(error);
  }
};
