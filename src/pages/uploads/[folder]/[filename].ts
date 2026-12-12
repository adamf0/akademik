import { createReadStream } from 'node:fs';
import fs from 'node:fs/promises';
import path from 'node:path';
import { Readable } from 'node:stream';
import type { APIRoute } from 'astro';

const ALLOWED_FOLDERS = new Set(['thumbnails', 'videos']);
const CONTENT_TYPES: Record<string, string> = {
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.png': 'image/png',
  '.webp': 'image/webp',
  '.mp4': 'video/mp4',
  '.webm': 'video/webm',
  '.mov': 'video/quicktime',
};

export const GET: APIRoute = async ({ params, request }) => {
  const folder = params.folder || '';
  const rawName = params.filename || '';
  const safeName = path.basename(rawName);

  if (!ALLOWED_FOLDERS.has(folder) || !safeName || safeName !== rawName) {
    return new Response('Not found', { status: 404 });
  }

  const filePath = path.resolve(process.cwd(), 'public/uploads', folder, safeName);
  try {
    const stat = await fs.stat(filePath);
    const totalSize = stat.size;
    const ext = path.extname(safeName).toLowerCase();
    const contentType = CONTENT_TYPES[ext] || 'application/octet-stream';
    const rangeHeader = request.headers.get('range');

    if (rangeHeader && rangeHeader.startsWith('bytes=')) {
      const [rawStart, rawEnd] = rangeHeader.replace('bytes=', '').split('-');
      const start = rawStart ? Number.parseInt(rawStart, 10) : 0;
      const end = rawEnd ? Math.min(Number.parseInt(rawEnd, 10), totalSize - 1) : totalSize - 1;

      if (
        !Number.isInteger(start) ||
        !Number.isInteger(end) ||
        start < 0 ||
        start > end ||
        end >= totalSize
      ) {
        return new Response('Range Not Satisfiable', {
          status: 416,
          headers: { 'Content-Range': `bytes */${totalSize}` },
        });
      }

      const chunkSize = end - start + 1;
      const stream = Readable.toWeb(
        createReadStream(filePath, { start, end })
      ) as ReadableStream;

      return new Response(stream, {
        status: 206,
        headers: {
          'Content-Type': contentType,
          'Content-Length': String(chunkSize),
          'Content-Range': `bytes ${start}-${end}/${totalSize}`,
          'Accept-Ranges': 'bytes',
          'Cache-Control': 'public, max-age=31536000, immutable',
        },
      });
    }

    const stream = Readable.toWeb(createReadStream(filePath)) as ReadableStream;
    return new Response(stream, {
      status: 200,
      headers: {
        'Content-Type': contentType,
        'Content-Length': String(totalSize),
        'Accept-Ranges': 'bytes',
        'Cache-Control': 'public, max-age=31536000, immutable',
      },
    });
  } catch {
    return new Response('Not found', { status: 404 });
  }
};
