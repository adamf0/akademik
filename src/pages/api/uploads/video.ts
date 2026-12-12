import type { APIRoute } from 'astro';
import { z } from 'zod';
import { AppError } from '@/shared/domain/AppError';
import { canManageCourses } from '@/modules/auth/domain/User';
import {
  abortVideoChunkUpload,
  saveVideoChunk,
} from '@/shared/infrastructure/chunkedVideoStorage';
import {
  handleApiError,
  jsonResponse,
  requireAuthUser,
} from '@/presentation/httpHelpers';

const abortUploadSchema = z.object({
  uploadId: z.string().trim().min(8).max(64),
});

export const POST: APIRoute = async ({ locals, request }) => {
  try {
    const user = requireAuthUser(locals.user);
    if (!canManageCourses(user.role)) {
      throw new AppError(
        'Hanya Admin atau Creator yang dapat mengunggah video.',
        403,
        'FORBIDDEN'
      );
    }

    const formData = await request.formData();
    const chunkBlob = formData.get('chunk');
    const uploadId = String(formData.get('uploadId') || '').trim();
    const fileName = String(formData.get('fileName') || '').trim();
    const chunkIndex = Number(formData.get('chunkIndex'));
    const totalChunks = Number(formData.get('totalChunks'));
    const totalSize = Number(formData.get('totalSize'));

    if (!(chunkBlob instanceof Blob)) {
      throw new AppError('Potongan file video tidak ditemukan.', 400, 'CHUNK_REQUIRED');
    }

    const chunkBuffer = Buffer.from(await chunkBlob.arrayBuffer());
    const result = await saveVideoChunk({
      userId: user.userId,
      uploadId,
      fileName,
      chunkIndex,
      totalChunks,
      totalSize,
      chunkBuffer,
    });

    return jsonResponse(result, result.completed ? 201 : 200);
  } catch (error) {
    return handleApiError(error);
  }
};

export const DELETE: APIRoute = async ({ locals, request }) => {
  try {
    const user = requireAuthUser(locals.user);
    if (!canManageCourses(user.role)) {
      throw new AppError(
        'Hanya Admin atau Creator yang dapat membatalkan unggahan.',
        403,
        'FORBIDDEN'
      );
    }

    const body = abortUploadSchema.parse(await request.json());
    await abortVideoChunkUpload(user.userId, body.uploadId);
    return jsonResponse({ aborted: true });
  } catch (error) {
    return handleApiError(error);
  }
};
