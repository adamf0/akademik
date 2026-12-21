import type { APIRoute } from 'astro';
import { canManageCourses } from '@/modules/auth/domain/User';
import { AppError } from '@/shared/domain/AppError';
import {
  parseGoogleDriveFileId,
  parseGoogleDrivePreviewMetadata,
  parseMp4DurationSeconds,
  parseVimeoVideoId,
  parseYouTubeVideoId,
  parseYouTubeWatchMetadata,
  type GoogleDrivePreviewMetadata,
  type YouTubeWatchMetadata,
} from '@/shared/utils/formatters';
import {
  handleApiError,
  jsonResponse,
  requireAuthUser,
} from '@/presentation/httpHelpers';

async function fetchYouTubeMetadata(videoId: string): Promise<YouTubeWatchMetadata> {
  // Always construct canonical public URL from validated 11-char ID (prevents SSRF)
  const watchUrl = `https://www.youtube.com/watch?v=${videoId}`;
  const response = await fetch(watchUrl, {
    headers: {
      'User-Agent':
        'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36',
      'Accept-Language': 'en-US,en;q=0.9',
    },
    signal: AbortSignal.timeout(6500),
  });
  if (!response.ok) {
    return {
      durationSeconds: null,
      availability: 'unknown',
      isUnlisted: false,
      warningMessage: null,
    };
  }

  const html = await response.text();
  return parseYouTubeWatchMetadata(html);
}

async function fetchVimeoDurationSeconds(videoId: string): Promise<number | null> {
  // Canonical Vimeo oEmbed URL built strictly from numeric video ID
  const oembedUrl = `https://vimeo.com/api/oembed.json?url=https://vimeo.com/${videoId}`;
  const response = await fetch(oembedUrl, {
    signal: AbortSignal.timeout(6500),
  });
  if (!response.ok) return null;
  const data = (await response.json()) as { duration?: unknown };
  const seconds = Number(data.duration);
  return Number.isFinite(seconds) && seconds > 0 ? Math.round(seconds) : null;
}

const DRIVE_BROWSER_UA =
  'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36';

async function readBoundedBytes(response: Response, maxBytes: number): Promise<Uint8Array> {
  const reader = response.body?.getReader();
  if (!reader) return new Uint8Array(0);
  const chunks: Uint8Array[] = [];
  let total = 0;
  try {
    while (total < maxBytes) {
      const { done, value } = await reader.read();
      if (done || !value) break;
      const remaining = maxBytes - total;
      const slice = value.byteLength > remaining ? value.subarray(0, remaining) : value;
      chunks.push(slice);
      total += slice.byteLength;
    }
  } finally {
    await reader.cancel().catch(() => {});
  }
  const merged = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    merged.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return merged;
}

async function probeGoogleDriveVideoDuration(fileId: string): Promise<number | null> {
  // Canonical Google Drive download URL built strictly from validated ID (prevents SSRF)
  const downloadUrl = `https://drive.usercontent.google.com/download?id=${fileId}&export=download&confirm=t`;
  const headRes = await fetch(downloadUrl, {
    headers: {
      'User-Agent': DRIVE_BROWSER_UA,
      Range: 'bytes=0-65535',
    },
    redirect: 'follow',
    signal: AbortSignal.timeout(6500),
  });
  const contentType = (headRes.headers.get('content-type') || '').toLowerCase();
  if (!headRes.ok || contentType.includes('text/html')) {
    await headRes.body?.cancel().catch(() => {});
    return null;
  }

  const headBytes = await readBoundedBytes(headRes, 65536);
  const headDuration = parseMp4DurationSeconds(headBytes);
  if (headDuration !== null) return headDuration;

  // Non-faststart MP4/MOV places the moov/mvhd box at the end of the file
  const contentRange = headRes.headers.get('content-range') || '';
  const totalMatch = /\/(\d+)$/.exec(contentRange);
  const totalBytes = totalMatch ? Number.parseInt(totalMatch[1], 10) : 0;
  if (!Number.isFinite(totalBytes) || totalBytes <= 65536) return null;

  const tailStart = Math.max(65536, totalBytes - 131072);
  const tailRes = await fetch(downloadUrl, {
    headers: {
      'User-Agent': DRIVE_BROWSER_UA,
      Range: `bytes=${tailStart}-${totalBytes - 1}`,
    },
    redirect: 'follow',
    signal: AbortSignal.timeout(6500),
  });
  if (!tailRes.ok) {
    await tailRes.body?.cancel().catch(() => {});
    return null;
  }
  const tailBytes = await readBoundedBytes(tailRes, 131072);
  return parseMp4DurationSeconds(tailBytes);
}

async function fetchGoogleDriveMetadata(fileId: string): Promise<
  GoogleDrivePreviewMetadata & { durationSeconds: number | null }
> {
  const previewUrl = `https://drive.google.com/file/d/${fileId}/preview`;
  const previewRes = await fetch(previewUrl, {
    headers: { 'User-Agent': DRIVE_BROWSER_UA },
    redirect: 'follow',
    signal: AbortSignal.timeout(6500),
  });
  const previewHtml = await previewRes.text();
  const meta = parseGoogleDrivePreviewMetadata(
    previewHtml,
    previewRes.url,
    previewRes.status
  );

  if (meta.availability !== 'ok' && meta.availability !== 'unknown') {
    return { ...meta, durationSeconds: null };
  }

  let durationSeconds: number | null = null;
  try {
    durationSeconds = await probeGoogleDriveVideoDuration(fileId);
  } catch {
    durationSeconds = null;
  }

  return { ...meta, durationSeconds };
}

export const GET: APIRoute = async ({ locals, url }) => {
  try {
    const user = requireAuthUser(locals.user);
    if (!canManageCourses(user.role)) {
      throw new AppError(
        'Hanya Admin atau Creator yang dapat memeriksa metadata video.',
        403,
        'FORBIDDEN'
      );
    }

    const rawUrl = (url.searchParams.get('url') || '').trim();
    if (!rawUrl) {
      throw new AppError('Parameter URL video wajib diisi.', 400, 'URL_REQUIRED');
    }

    const ytId = parseYouTubeVideoId(rawUrl);
    if (ytId) {
      let meta: YouTubeWatchMetadata = {
        durationSeconds: null,
        availability: 'unknown',
        isUnlisted: false,
        warningMessage: null,
      };
      try {
        meta = await fetchYouTubeMetadata(ytId);
      } catch {
        // Keep fallback unknown metadata so client-side YouTube IFrame API can still probe
      }
      return jsonResponse({
        provider: 'youtube',
        videoId: ytId,
        embedUrl: `https://www.youtube.com/embed/${ytId}`,
        durationSeconds: meta.durationSeconds,
        availability: meta.availability,
        isUnlisted: meta.isUnlisted,
        warningMessage: meta.warningMessage,
      });
    }

    const vimeoId = parseVimeoVideoId(rawUrl);
    if (vimeoId) {
      let durationSeconds: number | null = null;
      try {
        durationSeconds = await fetchVimeoDurationSeconds(vimeoId);
      } catch {
        durationSeconds = null;
      }
      return jsonResponse({
        provider: 'vimeo',
        videoId: vimeoId,
        embedUrl: `https://player.vimeo.com/video/${vimeoId}`,
        durationSeconds,
      });
    }

    const driveId = parseGoogleDriveFileId(rawUrl);
    if (driveId) {
      let meta: GoogleDrivePreviewMetadata & { durationSeconds: number | null } = {
        availability: 'unknown',
        warningMessage: null,
        durationSeconds: null,
      };
      try {
        meta = await fetchGoogleDriveMetadata(driveId);
      } catch {
        // Return embed URL even if metadata fetch times out
      }
      return jsonResponse({
        provider: 'google-drive',
        videoId: driveId,
        embedUrl: `https://drive.google.com/file/d/${driveId}/preview`,
        durationSeconds: meta.durationSeconds,
        availability: meta.availability,
        warningMessage: meta.warningMessage,
      });
    }

    return jsonResponse({
      provider: 'other',
      videoId: null,
      embedUrl: null,
      durationSeconds: null,
    });
  } catch (error) {
    return handleApiError(error);
  }
};
