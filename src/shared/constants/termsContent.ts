import {
  PAYMENT_EXPIRY_HOURS,
  PLATFORM_FEE_PERCENT,
  PLATFORM_SUPPORT_EMAIL,
} from '@/shared/constants/platform';

export interface TermsSection {
  id: string;
  tocLabel: string;
  heading: string;
  paragraphs: string[];
  highlightForCreator?: boolean;
}

export const TERMS_LAST_UPDATED = '21 Desember 2026';

export const TERMS_SECTIONS: TermsSection[] = [
  {
    id: 'ruang-lingkup',
    tocLabel: '1. Ruang Lingkup Layanan',
    heading: '1. Ruang Lingkup Layanan',
    paragraphs: [
      'Cendekia menyediakan platform pembelajaran mandiri berbasis video terstruktur beserta sertifikat kelulusan resmi. Cendekia tidak menyediakan layanan mentoring privat 1-on-1, forum diskusi komunitas, fitur obrolan antar pengguna, maupun blog.',
    ],
  },
  {
    id: 'akun',
    tocLabel: '2. Akun Peserta & Creator',
    heading: '2. Akun Peserta & Creator',
    paragraphs: [
      'Pengguna wajib memberikan informasi yang benar saat mendaftar, termasuk nama lengkap yang akan dicetak pada sertifikat kelulusan. Creator bertanggung jawab penuh atas keaslian, kualitas, dan hak cipta seluruh materi video yang dipublikasikan.',
      'Creator wajib melengkapi data pribadi dan mendaftarkan rekening bank pencairan dana yang valid pada Studio Creator sebelum memublikasikan pelatihan berbayar.',
    ],
  },
  {
    id: 'pembayaran',
    tocLabel: '3. Pembelian, Biaya Aplikasi 10% & Verifikasi Admin',
    heading: '3. Pembelian Pelatihan, Biaya Aplikasi 10% & Verifikasi Admin',
    highlightForCreator: true,
    paragraphs: [
      `Platform memungut biaya aplikasi sebesar ${PLATFORM_FEE_PERCENT}% yang dibebankan kepada peserta di atas harga kelas yang dipasang oleh Creator. Sebagai contoh, apabila Creator menetapkan harga pelatihan Rp 100.000, maka total yang dibayar peserta adalah Rp 110.000 (harga pelatihan Rp 100.000 ditambah biaya aplikasi 10% sebesar Rp 10.000).`,
      `Seluruh pembayaran pelatihan berbayar ditransfer secara terpusat ke rekening bank resmi Admin Cendekia sesuai rincian pada halaman produk dan email tagihan resmi. Setelah melakukan transfer, peserta mengunggah bukti transfer pada halaman produk atau menghubungi kontak email resmi ${PLATFORM_SUPPORT_EMAIL} untuk konfirmasi.`,
      `Akses seluruh modul video diaktifkan setelah Admin memverifikasi mutasi pembayaran peserta secara manual. Pesanan yang belum dibayar dan diverifikasi akan kedaluwarsa otomatis setelah ${PAYMENT_EXPIRY_HOURS} jam.`,
    ],
  },
  {
    id: 'pencairan-creator',
    tocLabel: '4. Pencairan Dana Creator',
    heading: '4. Pencairan Dana ke Rekening Creator',
    highlightForCreator: true,
    paragraphs: [
      `Hak pendapatan Creator adalah 100% dari harga pelatihan yang ditetapkan oleh Creator (misalnya Rp 100.000 dari total Rp 110.000 yang dibayar peserta), sedangkan biaya aplikasi ${PLATFORM_FEE_PERCENT}% menjadi pendapatan operasional platform.`,
      'Setelah pembayaran peserta diverifikasi (ACC) oleh Admin, transaksi pada produk Creator otomatis tercatat dalam daftar pencairan dana dan dapat dipantau secara transparan melalui tab Pencairan Dana di Studio Creator.',
      'Admin mencairkan dana hak Creator ke rekening utama yang didaftarkan Creator beserta catatan dan/atau bukti transfer pencairan yang juga dikirimkan melalui notifikasi email.',
    ],
  },
  {
    id: 'sertifikat',
    tocLabel: '5. Sertifikat Kelulusan',
    heading: '5. Sertifikat Kelulusan',
    paragraphs: [
      'Sertifikat kelulusan resmi berkode unik diterbitkan otomatis setelah peserta menyelesaikan seluruh modul video pada pelatihan terkait hingga akhir.',
    ],
  },
];
