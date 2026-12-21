import type { APIRoute } from 'astro';
import { z } from 'zod';
import { getMediator } from '@/mediator/bootstrap';
import {
  COURSE_COMMAND_TYPES,
  type CreateCourseCommand,
} from '@/modules/course/application/CourseCommands';
import {
  COURSE_QUERY_TYPES,
  type ListManageableCoursesQuery,
} from '@/modules/course/application/CourseQueries';
import type { BankAccountConfig, CourseDetail } from '@/modules/course/domain/Course';
import { PRICING_TYPES } from '@/shared/constants/platform';
import {
  handleApiError,
  jsonResponse,
  requireAuthUser,
} from '@/presentation/httpHelpers';

const optionalBankSchema = z
  .object({
    bankName: z.string().trim().max(100),
    accountNumber: z.string().trim().max(60),
    accountHolderName: z.string().trim().max(140),
  })
  .nullable()
  .optional();

const createCourseSchema = z.object({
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
  thumbnailUrl: z.string().trim().max(500).optional(),
  pricingType: z.enum([PRICING_TYPES.FREE, PRICING_TYPES.PAID]),
  priceIdr: z.coerce.number().int().min(0).default(0),
  bankAccount: optionalBankSchema,
  isPublished: z.boolean().default(true),
});

function normalizeBankInput(
  raw: { bankName: string; accountNumber: string; accountHolderName: string } | null | undefined
): BankAccountConfig | null {
  if (!raw || (!raw.bankName && !raw.accountNumber && !raw.accountHolderName)) {
    return null;
  }
  return raw;
}

export const GET: APIRoute = async ({ locals }) => {
  try {
    const user = requireAuthUser(locals.user);
    const courses = await getMediator().query<CourseDetail[]>({
      type: COURSE_QUERY_TYPES.LIST_MANAGEABLE,
      actorId: user.userId,
      actorRole: user.role,
    } satisfies ListManageableCoursesQuery);
    return jsonResponse({ courses });
  } catch (error) {
    return handleApiError(error);
  }
};

export const POST: APIRoute = async ({ locals, request }) => {
  try {
    const user = requireAuthUser(locals.user);
    const body = createCourseSchema.parse(await request.json());
    const course = await getMediator().send<CourseDetail>({
      type: COURSE_COMMAND_TYPES.CREATE_COURSE,
      actorId: user.userId,
      actorRole: user.role,
      title: body.title,
      subtitle: body.subtitle,
      description: body.description,
      levelLabel: body.levelLabel,
      thumbnailUrl: body.thumbnailUrl,
      pricingType: body.pricingType,
      priceIdr: body.priceIdr,
      bankAccount: normalizeBankInput(body.bankAccount),
      isPublished: body.isPublished,
    } satisfies CreateCourseCommand);
    return jsonResponse({ course }, 201);
  } catch (error) {
    return handleApiError(error);
  }
};
