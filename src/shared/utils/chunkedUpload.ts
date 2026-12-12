import { VIDEO_UPLOAD_CHUNK_BYTES } from '@/shared/constants/platform';

export interface ChunkUploadProgress {
  uploadedBytes: number;
  totalBytes: number;
  percent: number;
  chunkIndex: number;
  totalChunks: number;
  speedBytesPerSec: number;
}

export interface ChunkUploadOptions {
  file: File;
  endpoint?: string;
  chunkSizeBytes?: number;
  signal?: AbortSignal;
  onProgress?: (progress: ChunkUploadProgress) => void;
}

interface ChunkResponsePayload {
  completed?: boolean;
  videoUrl?: string;
  error?: string;
}

function createUploadId(): string {
  const bytes = new Uint8Array(8);
  globalThis.crypto.getRandomValues(bytes);
  const hex = Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
  return `vid_${Date.now().toString(36)}_${hex}`;
}

function sendChunkXhr(
  endpoint: string,
  formData: FormData,
  signal: AbortSignal | undefined,
  onChunkProgress: (loadedBytes: number) => void
): Promise<ChunkResponsePayload> {
  return new Promise((resolve, reject) => {
    if (signal?.aborted) {
      reject(new DOMException('Unggahan dibatalkan.', 'AbortError'));
      return;
    }

    const xhr = new XMLHttpRequest();
    const handleAbort = () => {
      xhr.abort();
    };
    signal?.addEventListener('abort', handleAbort, { once: true });

    const cleanup = () => {
      signal?.removeEventListener('abort', handleAbort);
    };

    xhr.open('POST', endpoint, true);

    xhr.upload.onprogress = (event) => {
      if (event.lengthComputable) {
        onChunkProgress(event.loaded);
      }
    };

    xhr.onload = () => {
      cleanup();
      let payload: ChunkResponsePayload = {};
      try {
        payload = JSON.parse(xhr.responseText || '{}') as ChunkResponsePayload;
      } catch {
        payload = {};
      }

      if (xhr.status >= 200 && xhr.status < 300) {
        resolve(payload);
      } else {
        reject(new Error(payload.error || `Gagal mengunggah chunk video (HTTP ${xhr.status}).`));
      }
    };

    xhr.onerror = () => {
      cleanup();
      reject(new Error('Koneksi terputus saat mengunggah potongan video.'));
    };

    xhr.onabort = () => {
      cleanup();
      reject(new DOMException('Unggahan video dibatalkan.', 'AbortError'));
    };

    xhr.send(formData);
  });
}

export async function uploadVideoInChunks(options: ChunkUploadOptions): Promise<string> {
  const {
    file,
    endpoint = '/api/uploads/video',
    chunkSizeBytes = VIDEO_UPLOAD_CHUNK_BYTES,
    signal,
    onProgress,
  } = options;

  const uploadId = createUploadId();
  const totalBytes = file.size;
  const totalChunks = Math.max(1, Math.ceil(totalBytes / chunkSizeBytes));
  const startedAt = performance.now();
  let lastSampleTime = startedAt;
  let lastSampleBytes = 0;
  let smoothedBps = 0;

  const emitProgress = (uploadedBytes: number, activeChunkNumber: number, isDone = false) => {
    const now = performance.now();
    const elapsedTotalSec = Math.max((now - startedAt) / 1000, 0.05);
    const deltaMs = now - lastSampleTime;

    if (deltaMs >= 140 && uploadedBytes >= lastSampleBytes) {
      const instantBps = ((uploadedBytes - lastSampleBytes) / deltaMs) * 1000;
      smoothedBps = smoothedBps === 0 ? instantBps : smoothedBps * 0.65 + instantBps * 0.35;
      lastSampleTime = now;
      lastSampleBytes = uploadedBytes;
    }

    const avgBps = uploadedBytes / elapsedTotalSec;
    const speedBytesPerSec = smoothedBps > 0 ? smoothedBps : avgBps;
    const rawPercent = totalBytes > 0 ? Math.round((uploadedBytes / totalBytes) * 100) : 100;
    const percent = isDone ? 100 : Math.min(99, Math.max(0, rawPercent));

    onProgress?.({
      uploadedBytes,
      totalBytes,
      percent,
      chunkIndex: activeChunkNumber,
      totalChunks,
      speedBytesPerSec,
    });
  };

  try {
    for (let chunkIndex = 0; chunkIndex < totalChunks; chunkIndex += 1) {
      if (signal?.aborted) {
        throw new DOMException('Unggahan video dibatalkan.', 'AbortError');
      }

      const start = chunkIndex * chunkSizeBytes;
      const end = Math.min(totalBytes, start + chunkSizeBytes);
      const blob = file.slice(start, end);

      const formData = new FormData();
      formData.append('uploadId', uploadId);
      formData.append('fileName', file.name);
      formData.append('chunkIndex', String(chunkIndex));
      formData.append('totalChunks', String(totalChunks));
      formData.append('totalSize', String(totalBytes));
      formData.append('chunk', blob, file.name);

      const result = await sendChunkXhr(endpoint, formData, signal, (loadedInChunk) => {
        const clampedChunkLoaded = Math.min(blob.size, loadedInChunk);
        emitProgress(Math.min(totalBytes, start + clampedChunkLoaded), chunkIndex + 1, false);
      });

      emitProgress(end, chunkIndex + 1, Boolean(result.completed));

      if (result.completed && result.videoUrl) {
        return result.videoUrl;
      }
    }

    throw new Error('Unggahan selesai tetapi URL video tidak diterima dari server.');
  } catch (error) {
    // Clean up temporary chunks on server when canceled or failed mid-way
    fetch(endpoint, {
      method: 'DELETE',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ uploadId }),
    }).catch(() => undefined);
    throw error;
  }
}
