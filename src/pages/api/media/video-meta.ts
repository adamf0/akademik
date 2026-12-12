import type { APIRoute } from 'astro';
import { canManageCourses } from '@/modules/auth/domain/User';
import { AppError } from '@/shared/domain/AppError';
import {
  parseIso8601DurationSeconds,
  parseVimeoVideoId,
  parseYouTubeVideoId,
} from '@/shared/utils/formatters';
import {
  handleApiError,
  jsonResponse,
  requireAuthUser,
} from '@/presentation/httpHelpers';

async function fetchYouTubeDurationSeconds(videoId: string): Promise<number | null> {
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
  if (!response.ok) return null;

  const html = await response.text();

  const lengthMatch = /"lengthSeconds"\s*:\s*"(\d+)"/.exec(html);
  if (lengthMatch) {
    const parsed = Number.parseInt(lengthMatch[1], 10);
    if (Number.isFinite(parsed) && parsed > 0) return parsed;
  }

  const approxMsMatch = /"approxDurationMs"\s*:\s*"(\d+)"/.exec(html);
  if (approxMsMatch) {
    const ms = Number.parseInt(approxMsMatch[1], 10);
    if (Number.isFinite(ms) && ms > 0) return Math.round(ms / 1000);
  }

  const metaDurationMatch =
    /<meta\s+itemprop=["']duration["']\s+content=["'](PT[^"']+)["']/i.exec(html);
  if (metaDurationMatch) {
    return parseIso8601DurationSeconds(metaDurationMatch[1]);
  }

  return null;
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
      let durationSeconds: number | null = null;
      try {
        durationSeconds = await fetchYouTubeDurationSeconds(ytId);
      } catch {
        durationSeconds = null;
      }
      return jsonResponse({
        provider: 'youtube',
        videoId: ytId,
        embedUrl: `https://www.youtube.com/embed/${ytId}`,
        durationSeconds,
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
