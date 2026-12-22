import fs from 'node:fs/promises';
import path from 'node:path';
import type { PublicImageAsset } from '@/shared/utils/sitemapXml';

const ALLOWED_IMAGE_EXTENSIONS = new Set(['.jpg', '.jpeg', '.png', '.webp', '.avif']);

const KNOWN_ILLUSTRATION_META: Record<string, { title: string; caption: string }> = {
  'hero-learner-hexagon.jpg': {
    title: 'Peserta Belajar Mandiri Akademi Cendekia',
    caption:
      'Ilustrasi peserta pelatihan Akademi Cendekia belajar mandiri melalui tablet dengan kurikulum video terstruktur.',
  },
  'hero-stage.jpg': {
    title: 'Ruang Belajar Editorial Akademi Cendekia',
    caption:
      'Suasana belajar video mandiri terstruktur untuk mahasiswa, dosen, dan profesional di Akademi Cendekia.',
  },
  'workflow-01-preview.jpg': {
    title: 'Pratinjau Silabus dan Video Gratis Akademi Cendekia',
    caption:
      'Calon peserta meninjau silabus pelatihan dan menonton materi video preview gratis sebelum mendaftar akses penuh.',
  },
  'workflow-03-unlock.jpg': {
    title: 'Akses Penuh Modul Video Terverifikasi',
    caption:
      'Seluruh modul video pelatihan terbuka otomatis setelah pembayaran transfer bank diverifikasi oleh Admin.',
  },
  'landing-certificate-craft.jpg': {
    title: 'Sertifikat Kelulusan Resmi Akademi Cendekia',
    caption:
      'Sertifikat kelulusan resmi berkode verifikasi unik yang diterbitkan setelah peserta menuntaskan seluruh video.',
  },
  'landing-faq-consultation.jpg': {
    title: 'Panduan dan Tanya Jawab Akademi Cendekia',
    caption:
      'Informasi ringkas mengenai akses pelatihan video, metode pembayaran transfer bank, sertifikat, dan pendaftaran Creator.',
  },
  'landing-studio-showcase.jpg': {
    title: 'Studio Creator Akademi Cendekia',
    caption:
      'Tampilan Studio Creator untuk menyusun modul pelatihan video, mengatur preview gratis, dan memantau pencairan dana.',
  },
  'course-data.jpg': {
    title: 'Sampul Kategori Riset dan Analisis Data',
    caption:
      'Ilustrasi sampul pelatihan video bidang analisis data, statistik, dan riset ilmiah di Akademi Cendekia.',
  },
  'course-engineering.jpg': {
    title: 'Sampul Kategori Rekayasa dan Teknologi',
    caption:
      'Ilustrasi sampul pelatihan video bidang pemrograman, arsitektur perangkat lunak, dan teknologi di Akademi Cendekia.',
  },
  'course-finance.jpg': {
    title: 'Sampul Kategori Bisnis dan Keuangan',
    caption:
      'Ilustrasi sampul pelatihan video bidang keuangan, inkubasi bisnis, dan manajemen di Akademi Cendekia.',
  },
};

function humanizeFilename(filename: string): string {
  const base = filename.replace(/\.[^.]+$/, '');
  const words = base
    .split(/[-_\s]+/)
    .filter(Boolean)
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1).toLowerCase());
  return words.length > 0 ? `${words.join(' ')} Akademi Cendekia` : 'Ilustrasi Akademi Cendekia';
}

export async function discoverPublicLandingImages(): Promise<PublicImageAsset[]> {
  const dir = path.resolve(process.cwd(), 'public/images/illustrations');
  try {
    const entries = await fs.readdir(dir, { withFileTypes: true });
    const imageFiles = entries
      .filter((entry) => entry.isFile())
      .map((entry) => entry.name)
      .filter((name) => ALLOWED_IMAGE_EXTENSIONS.has(path.extname(name).toLowerCase()))
      .sort((a, b) => a.localeCompare(b));

    const assets = await Promise.all(
      imageFiles.map(async (filename): Promise<PublicImageAsset> => {
        let lastModified: Date | undefined;
        try {
          const stat = await fs.stat(path.join(dir, filename));
          lastModified = stat.mtime;
        } catch {
          // Ignore stat error and omit lastModified
        }
        const meta = KNOWN_ILLUSTRATION_META[filename];
        return {
          path: `/images/illustrations/${encodeURIComponent(filename)}`,
          title: meta?.title ?? humanizeFilename(filename),
          caption: meta?.caption ?? `${humanizeFilename(filename)} pada platform pelatihan video Akademi Cendekia.`,
          lastModified,
        };
      })
    );

    return assets;
  } catch {
    return [];
  }
}
