import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import type { APIRoute } from 'astro';
import { MAX_IMAGE_UPLOAD_BYTES } from '@/shared/constants/platform';
import { AppError } from '@/shared/domain/AppError';
import { canManageCourses } from '@/modules/auth/domain/User';
import {
  handleApiError,
  jsonResponse,
  requireAuthUser,
} from '@/presentation/httpHelpers';

const ALLOWED_IMAGE_EXTENSIONS = new Set(['.jpg', '.jpeg', '.png', '.webp']);
const ALLOWED_IMAGE_MIME_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp']);

export const POST: APIRoute = async ({ locals, request }) => {
  try {
    const user = requireAuthUser(locals.user);
    if (!canManageCourses(user.role)) {
      throw new AppError(
        'Hanya Admin atau Creator yang dapat mengunggah sampul pelatihan.',
        403,
        'FORBIDDEN'
      );
    }

    const formData = await request.formData();
    const file = formData.get('image');
    if (!(file instanceof File)) {
      throw new AppError('File gambar sampul belum dipilih.', 400, 'FILE_REQUIRED');
    }

    if (file.size === 0 || file.size > MAX_IMAGE_UPLOAD_BYTES) {
      throw new AppError(
        'Ukuran gambar sampul tidak valid (maksimal 5 MB).',
        400,
        'FILE_TOO_LARGE'
      );
    }

    const ext = path.extname(file.name || '').toLowerCase() || '.jpg';
    if (!ALLOWED_IMAGE_EXTENSIONS.has(ext) || !ALLOWED_IMAGE_MIME_TYPES.has(file.type)) {
      throw new AppError(
        'Format gambar sampul harus JPG, PNG, atau WebP.',
        400,
        'UNSUPPORTED_IMAGE_FORMAT'
      );
    }

    const fileName = `cover-${Date.now()}-${crypto.randomBytes(4).toString('hex')}${ext}`;
    const targetDir = path.resolve(process.cwd(), 'public/uploads/thumbnails');
    await fs.mkdir(targetDir, { recursive: true });
    const arrayBuffer = await file.arrayBuffer();
    await fs.writeFile(path.join(targetDir, fileName), Buffer.from(arrayBuffer));

    return jsonResponse({ thumbnailUrl: `/uploads/thumbnails/${fileName}` }, 201);
  } catch (error) {
    return handleApiError(error);
  }
};
