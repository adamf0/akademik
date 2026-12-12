import crypto from 'node:crypto';
import { createReadStream, createWriteStream } from 'node:fs';
import fs from 'node:fs/promises';
import path from 'node:path';
import {
  ALLOWED_VIDEO_EXTENSIONS,
  MAX_VIDEO_UPLOAD_BYTES,
  VIDEO_UPLOAD_CHUNK_BYTES,
} from '@/shared/constants/platform';
import { AppError } from '@/shared/domain/AppError';

const UPLOAD_ID_PATTERN = /^[a-zA-Z0-9_-]{8,64}$/;
const MAX_CHUNKS_PER_FILE = Math.ceil(MAX_VIDEO_UPLOAD_BYTES / VIDEO_UPLOAD_CHUNK_BYTES) + 2;
const ALLOWED_EXT_SET = new Set<string>(ALLOWED_VIDEO_EXTENSIONS);

export interface SaveVideoChunkInput {
  userId: number;
  uploadId: string;
  fileName: string;
  chunkIndex: number;
  totalChunks: number;
  totalSize: number;
  chunkBuffer: Buffer;
  uploadsRootDir?: string;
}

export type SaveVideoChunkResult =
  | {
      completed: false;
      chunkIndex: number;
      totalChunks: number;
    }
  | {
      completed: true;
      videoUrl: string;
      sizeBytes: number;
    };

function resolveUploadsRoot(customRoot?: string): string {
  return customRoot ? path.resolve(customRoot) : path.resolve(process.cwd(), 'public/uploads');
}

function resolveChunkTempDir(uploadsRoot: string, userId: number, uploadId: string): string {
  if (!UPLOAD_ID_PATTERN.test(uploadId)) {
    throw new AppError('ID unggahan tidak valid.', 400, 'INVALID_UPLOAD_ID');
  }
  return path.join(uploadsRoot, 'tmp', `u${userId}-${uploadId}`);
}

function chunkFileName(index: number): string {
  return `chunk-${String(index).padStart(5, '0')}.part`;
}

async function appendStreamToTarget(sourcePath: string, target: NodeJS.WritableStream): Promise<void> {
  await new Promise<void>((resolve, reject) => {
    const reader = createReadStream(sourcePath);
    reader.on('error', reject);
    reader.on('end', resolve);
    reader.pipe(target, { end: false });
  });
}

async function assembleChunks(
  chunkPaths: string[],
  finalFilePath: string
): Promise<void> {
  const writer = createWriteStream(finalFilePath);
  const finished = new Promise<void>((resolve, reject) => {
    writer.on('finish', resolve);
    writer.on('error', reject);
  });

  try {
    for (const chunkPath of chunkPaths) {
      await appendStreamToTarget(chunkPath, writer);
    }
    writer.end();
    await finished;
  } catch (error) {
    writer.destroy();
    await fs.rm(finalFilePath, { force: true }).catch(() => undefined);
    throw error;
  }
}

export async function saveVideoChunk(
  input: SaveVideoChunkInput
): Promise<SaveVideoChunkResult> {
  const ext = path.extname(input.fileName || '').toLowerCase() || '.mp4';
  if (!ALLOWED_EXT_SET.has(ext)) {
    throw new AppError(
      'Format video harus MP4, WebM, atau MOV.',
      400,
      'UNSUPPORTED_VIDEO_FORMAT'
    );
  }

  if (
    !Number.isInteger(input.totalSize) ||
    input.totalSize <= 0 ||
    input.totalSize > MAX_VIDEO_UPLOAD_BYTES
  ) {
    throw new AppError(
      `Ukuran video tidak valid (maksimal ${Math.round(MAX_VIDEO_UPLOAD_BYTES / (1024 * 1024))} MB).`,
      400,
      'FILE_TOO_LARGE'
    );
  }

  if (
    !Number.isInteger(input.totalChunks) ||
    input.totalChunks < 1 ||
    input.totalChunks > MAX_CHUNKS_PER_FILE ||
    !Number.isInteger(input.chunkIndex) ||
    input.chunkIndex < 0 ||
    input.chunkIndex >= input.totalChunks
  ) {
    throw new AppError('Indeks potongan unggahan tidak valid.', 400, 'INVALID_CHUNK_INDEX');
  }

  if (
    input.chunkBuffer.byteLength === 0 ||
    input.chunkBuffer.byteLength > VIDEO_UPLOAD_CHUNK_BYTES + 65536
  ) {
    throw new AppError('Ukuran potongan video melebihi batas chunk.', 400, 'INVALID_CHUNK_SIZE');
  }

  const uploadsRoot = resolveUploadsRoot(input.uploadsRootDir);
  const tempDir = resolveChunkTempDir(uploadsRoot, input.userId, input.uploadId);
  await fs.mkdir(tempDir, { recursive: true });
  await fs.writeFile(path.join(tempDir, chunkFileName(input.chunkIndex)), input.chunkBuffer);

  if (input.chunkIndex < input.totalChunks - 1) {
    return {
      completed: false,
      chunkIndex: input.chunkIndex,
      totalChunks: input.totalChunks,
    };
  }

  // Final chunk arrived: verify all chunks exist and enforce aggregate size limit
  const chunkPaths: string[] = [];
  let assembledBytes = 0;
  for (let i = 0; i < input.totalChunks; i += 1) {
    const chunkPath = path.join(tempDir, chunkFileName(i));
    try {
      const stat = await fs.stat(chunkPath);
      assembledBytes += stat.size;
      chunkPaths.push(chunkPath);
    } catch {
      throw new AppError(
        `Potongan unggahan ke-${i + 1} belum lengkap. Silakan ulangi unggahan.`,
        400,
        'INCOMPLETE_CHUNKS'
      );
    }
  }

  if (assembledBytes <= 0 || assembledBytes > MAX_VIDEO_UPLOAD_BYTES) {
    await fs.rm(tempDir, { recursive: true, force: true }).catch(() => undefined);
    throw new AppError('Total ukuran video melebihi batas maksimal.', 400, 'FILE_TOO_LARGE');
  }

  const targetDir = path.join(uploadsRoot, 'videos');
  await fs.mkdir(targetDir, { recursive: true });
  const finalName = `lesson-${Date.now()}-${crypto.randomBytes(4).toString('hex')}${ext}`;
  const finalPath = path.join(targetDir, finalName);

  await assembleChunks(chunkPaths, finalPath);
  await fs.rm(tempDir, { recursive: true, force: true }).catch(() => undefined);

  return {
    completed: true,
    videoUrl: `/uploads/videos/${finalName}`,
    sizeBytes: assembledBytes,
  };
}

export async function abortVideoChunkUpload(
  userId: number,
  uploadId: string,
  uploadsRootDir?: string
): Promise<void> {
  const uploadsRoot = resolveUploadsRoot(uploadsRootDir);
  const tempDir = resolveChunkTempDir(uploadsRoot, userId, uploadId);
  await fs.rm(tempDir, { recursive: true, force: true });
}
