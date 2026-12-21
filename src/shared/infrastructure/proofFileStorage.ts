import crypto from 'node:crypto';
import { createReadStream } from 'node:fs';
import fs from 'node:fs/promises';
import path from 'node:path';
import { Readable } from 'node:stream';
import { MAX_PAYMENT_PROOF_BYTES } from '@/shared/constants/platform';
import { AppError } from '@/shared/domain/AppError';

export type ProofFolder = 'payment-proofs' | 'payout-proofs';

const ALLOWED_PROOF_EXTENSIONS = new Set(['.jpg', '.jpeg', '.png', '.webp', '.pdf']);
const ALLOWED_PROOF_MIME_TYPES = new Set([
  'image/jpeg',
  'image/png',
  'image/webp',
  'application/pdf',
]);

const CONTENT_TYPES: Record<string, string> = {
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.png': 'image/png',
  '.webp': 'image/webp',
  '.pdf': 'application/pdf',
};

export async function savePrivateProofFile(
  folder: ProofFolder,
  file: File,
  prefix: string
): Promise<string> {
  if (file.size === 0 || file.size > MAX_PAYMENT_PROOF_BYTES) {
    throw new AppError(
      'Ukuran file bukti transfer tidak valid (maksimal 5 MB).',
      400,
      'PROOF_FILE_TOO_LARGE'
    );
  }

  const rawExt = path.extname(file.name || '').toLowerCase();
  const inferredExt =
    rawExt ||
    (file.type === 'application/pdf'
      ? '.pdf'
      : file.type === 'image/png'
        ? '.png'
        : file.type === 'image/webp'
          ? '.webp'
          : '.jpg');

  if (!ALLOWED_PROOF_EXTENSIONS.has(inferredExt) || !ALLOWED_PROOF_MIME_TYPES.has(file.type)) {
    throw new AppError(
      'Format bukti transfer harus berupa JPG, PNG, WebP, atau PDF.',
      400,
      'UNSUPPORTED_PROOF_FORMAT'
    );
  }

  const fileName = `${prefix}-${Date.now()}-${crypto.randomBytes(4).toString('hex')}${inferredExt}`;
  const targetDir = path.resolve(process.cwd(), 'storage', folder);
  await fs.mkdir(targetDir, { recursive: true });
  const buffer = Buffer.from(await file.arrayBuffer());
  await fs.writeFile(path.join(targetDir, fileName), buffer);

  return `${folder}/${fileName}`;
}

export interface ResolvedPrivateProofFile {
  filePath: string;
  fileName: string;
  contentType: string;
  size: number;
}

export async function resolvePrivateProofFile(
  storedRelativePath: string
): Promise<ResolvedPrivateProofFile | null> {
  const normalized = storedRelativePath.replace(/^\/+/, '');
  const parts = normalized.split('/');
  if (parts.length !== 2) {
    return null;
  }
  const [folder, rawName] = parts;
  const safeName = path.basename(rawName);
  if (
    (folder !== 'payment-proofs' && folder !== 'payout-proofs') ||
    !safeName ||
    safeName !== rawName
  ) {
    return null;
  }

  const filePath = path.resolve(process.cwd(), 'storage', folder, safeName);
  try {
    const stat = await fs.stat(filePath);
    const ext = path.extname(safeName).toLowerCase();
    const contentType = CONTENT_TYPES[ext] || 'application/octet-stream';
    return {
      filePath,
      fileName: safeName,
      contentType,
      size: stat.size,
    };
  } catch {
    return null;
  }
}

export async function streamPrivateProofFile(storedRelativePath: string): Promise<Response> {
  const resolved = await resolvePrivateProofFile(storedRelativePath);
  if (!resolved) {
    return new Response('File bukti transfer tidak ditemukan.', { status: 404 });
  }

  const stream = Readable.toWeb(createReadStream(resolved.filePath)) as ReadableStream;
  return new Response(stream, {
    status: 200,
    headers: {
      'Content-Type': resolved.contentType,
      'Content-Length': String(resolved.size),
      'Content-Disposition': `inline; filename="${resolved.fileName}"`,
      'X-Content-Type-Options': 'nosniff',
      'Cache-Control': 'private, no-store',
    },
  });
}
