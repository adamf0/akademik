import type { APIRoute } from 'astro';
import { z } from 'zod';
import { getMediator } from '@/mediator/bootstrap';
import {
  COURSE_COMMAND_TYPES,
  type AddCreatorBankAccountCommand,
  type DeleteCreatorBankAccountCommand,
  type UpdateCreatorBankAccountCommand,
} from '@/modules/course/application/CourseCommands';
import {
  COURSE_QUERY_TYPES,
  type ListCreatorBankAccountsQuery,
} from '@/modules/course/application/CourseQueries';
import type { CreatorBankAccountEntity } from '@/modules/course/domain/Course';
import {
  handleApiError,
  jsonResponse,
  requireAuthUser,
} from '@/presentation/httpHelpers';

const bankAccountSchema = z.object({
  bankName: z.string().trim().min(2, 'Nama bank wajib diisi.').max(100),
  accountNumber: z
    .string()
    .trim()
    .min(5, 'Nomor rekening minimal 5 digit.')
    .max(60)
    .regex(/^[0-9\s-]+$/, 'Nomor rekening hanya boleh berisi angka, spasi, atau tanda hubung.'),
  accountHolderName: z
    .string()
    .trim()
    .min(2, 'Nama pemilik rekening wajib diisi.')
    .max(140),
  isPrimary: z.boolean().optional(),
});

const updateBankAccountSchema = bankAccountSchema.extend({
  id: z.coerce.number().int().positive('ID rekening tidak valid.'),
});

const deleteBankAccountSchema = z.object({
  id: z.coerce.number().int().positive('ID rekening tidak valid.'),
});

async function fetchUserBankAccounts(userId: number): Promise<CreatorBankAccountEntity[]> {
  return getMediator().query<CreatorBankAccountEntity[]>({
    type: COURSE_QUERY_TYPES.LIST_BANK_ACCOUNTS,
    userId,
  } satisfies ListCreatorBankAccountsQuery);
}

export const GET: APIRoute = async ({ locals }) => {
  try {
    const user = requireAuthUser(locals.user);
    const bankAccounts = await fetchUserBankAccounts(user.userId);
    return jsonResponse({
      bankAccounts,
      bankAccount: bankAccounts[0] ?? null,
    });
  } catch (error) {
    return handleApiError(error);
  }
};

export const POST: APIRoute = async ({ locals, request }) => {
  try {
    const user = requireAuthUser(locals.user);
    const body = bankAccountSchema.parse(await request.json());
    const bankAccount = await getMediator().send<CreatorBankAccountEntity>({
      type: COURSE_COMMAND_TYPES.ADD_BANK_ACCOUNT,
      actorId: user.userId,
      actorRole: user.role,
      bankName: body.bankName,
      accountNumber: body.accountNumber,
      accountHolderName: body.accountHolderName,
      isPrimary: body.isPrimary,
    } satisfies AddCreatorBankAccountCommand);

    const bankAccounts = await fetchUserBankAccounts(user.userId);
    return jsonResponse({ bankAccount, bankAccounts }, 201);
  } catch (error) {
    return handleApiError(error);
  }
};

export const PUT: APIRoute = async ({ locals, request }) => {
  try {
    const user = requireAuthUser(locals.user);
    const body = updateBankAccountSchema.parse(await request.json());
    const bankAccount = await getMediator().send<CreatorBankAccountEntity>({
      type: COURSE_COMMAND_TYPES.UPDATE_BANK_ACCOUNT,
      actorId: user.userId,
      actorRole: user.role,
      bankAccountId: body.id,
      bankName: body.bankName,
      accountNumber: body.accountNumber,
      accountHolderName: body.accountHolderName,
      isPrimary: body.isPrimary,
    } satisfies UpdateCreatorBankAccountCommand);

    const bankAccounts = await fetchUserBankAccounts(user.userId);
    return jsonResponse({ bankAccount, bankAccounts });
  } catch (error) {
    return handleApiError(error);
  }
};

export const DELETE: APIRoute = async ({ locals, request }) => {
  try {
    const user = requireAuthUser(locals.user);
    const body = deleteBankAccountSchema.parse(await request.json());
    await getMediator().send<{ deleted: true }>({
      type: COURSE_COMMAND_TYPES.DELETE_BANK_ACCOUNT,
      actorId: user.userId,
      actorRole: user.role,
      bankAccountId: body.id,
    } satisfies DeleteCreatorBankAccountCommand);

    const bankAccounts = await fetchUserBankAccounts(user.userId);
    return jsonResponse({ deleted: true, bankAccounts });
  } catch (error) {
    return handleApiError(error);
  }
};
