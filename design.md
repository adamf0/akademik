# DESIGN.md — Cendekia

> **Identitas**: Platform pelatihan video lintas disiplin dan lintas usia (mahasiswa, dosen, hingga profesional).
> **Visi & Misi**: Mencerdaskan masyarakat dengan kualitas materi tinggi, bermanfaat langsung, dan biaya yang ramah di kantong.
> **Batasan Produk**: Fokus penuh pada pembelajaran video terstruktur dan sertifikasi resmi. Tidak ada layanan mentoring 1-on-1, tidak ada forum komunitas, tidak ada chat antar pengguna, dan tidak ada blog.

---

## 1. Design Dials & Karakter Visual

- **Aesthetic Direction**: Editorial Akademik Modern (terinspirasi presisi publikasi riset/kurikulum institusi modern dengan kehangatan kertas ivory dan ketegasan struktur grid arsitektural).
- **ENERGY**: `2` (Tegas, berisi, hangat, profesional — bukan halaman kosong putih-hitam steril dan bukan efek neon/gradasi berlebihan).
- **RHYTHM**: `3` (Komposisi antar-seksi bervariasi: hero asimetris dengan bingkai pratinjau kurikulum, pita prinsip berstruktur garis arsitektural, katalog kurasi dengan filter interaktif, alur pembayaran & sertifikasi bernomor horizontal, blok kontras gelap deep teal untuk ajakan Creator).
- **MOTION**: `2` (Transisi fungsional yang tenang: hover elevasi terkontrol 180ms `cubic-bezier(0.22, 1, 0.36, 1)`, bukaan `<dialog>` halus, tanpa loop/pulse permanen dan mematuhi `prefers-reduced-motion`).

---

## 2. Palet Warna (WCAG AA Verified)

Semua pasangan teks dan latar telah diverifikasi secara matematis (`contrast-check.py`, minimal 4.5:1 teks normal dan 3:1 teks besar/kontrol).

| Token | Hex | Peran | Rasio Kontras Terverifikasi |
| :--- | :--- | :--- | :--- |
| `--surface-canvas` | `#F7F4EE` | Latar utama halaman (Warm Ivory) | Basis terang |
| `--surface-parchment` | `#EDE7DC` | Pita sekunder, panel metadata, kartu info | 13.34:1 vs `#142220` |
| `--surface-paper` | `#FDFBF7` | Permukaan kartu utama, input form, modal | 14.95:1+ vs `#142220` |
| `--surface-teal` | `#0F3D3E` | Latar blok penekanan gelap (Deep Forest Teal), primary CTA | 10.89:1 vs `#F7F4EE` |
| `--surface-teal-deep` | `#092A2B` | Hover tombol primary, header email gelap, footer | >13:1 vs `#F7F4EE` |
| `--ink-primary` | `#142220` | Teks judul & paragraf utama (Deep Ink) | 14.95:1 vs `#F7F4EE` |
| `--ink-secondary` | `#455450` | Teks sekunder, label, subjudul (Slate Ink) | 7.25:1 vs `#F7F4EE` |
| `--ink-on-teal` | `#F7F4EE` | Teks utama di atas permukaan `#0F3D3E` | 10.89:1 |
| `--ink-muted-on-teal` | `#C5DDD9` | Teks sekunder di atas permukaan `#0F3D3E` | 8.38:1 |
| `--accent-terracotta` | `#A54E17` | Aksen utama (CTA kunci, tautan aktif, harga sorotan) | 5.67:1 vs `#FFFFFF`, 5.17:1 vs `#F7F4EE` |
| `--accent-terracotta-hover` | `#873D10` | Hover aksen terracotta | >7:1 vs `#FFFFFF` |
| `--accent-gold-dark` | `#F0C36D` | Aksen emas hangat khusus di atas permukaan gelap `#0F3D3E` | 7.24:1 vs `#0F3D3E` |
| `--accent-ornament` | `#C86D2D` | Garis dekoratif, ikon besar, bingkai segel sertifikat (bukan teks kecil) | >=3.1:1 non-text |
| `--border-hairline` | `#D7CFC0` | Garis arsitektural pembatas grid dan kartu | Jelas, hangat |
| `--border-strong` | `#9F9584` | Border input form & fokus non-text contrast | >=3:1 terhadap `#FDFBF7` |
| `--status-verified` | `#1E6F50` | Status lunas / selesai / akses gratis | 6.10:1 vs `#FFFFFF` |
| `--status-pending` | `#8F4B08` | Status menunggu verifikasi pembayaran manual | >6:1 vs `#FFFFFF` |
| `--status-rejected` | `#B42318` | Status pembayaran ditolak / error validasi | 6.57:1 vs `#FFFFFF` |

**Aturan Ketat Warna**:
- Dilarang menggunakan gradasi biru-ungu, neon, radial glow blobs, atau glassmorphism berlebihan.
- Aksen Terracotta (`#A54E17`) hanya dipakai pada momen aksi kunci (tombol utama daftar/bayar, indikator modul aktif, penanda status penting), bukan di setiap elemen.

---

## 3. Tipografi (Non-Generik)

Dilarang menggunakan Inter, Roboto, Space Grotesk, atau Geist.

| Peran | Font Family | Sumber | Alasan Pemilihan |
| :--- | :--- | :--- | :--- |
| **Display & Heading (`--font-display`)** | `Fraunces` (optical size, weight 500–700) | Google Fonts | Serif modern berkarakter editorial akademik dengan kurva lembut yang memberi wibawa dan pembeda tajam dari platform kursus generik. |
| **Body & UI (`--font-body`)** | `Plus Jakarta Sans` (weight 400–700) | Google Fonts | Dirancang dengan proporsi nyaman untuk bahasa Indonesia, sangat mudah dibaca lintas usia (mahasiswa hingga dosen/profesional senior). |
| **Data, Harga, Rekening & Kode (`--font-mono`)** | `IBM Plex Mono` (weight 400–600) | Google Fonts | Presisi tabular untuk nominal Rupiah, nomor rekening transfer, kode pesanan, durasi video, dan nomor sertifikat resmi. |

**Skala Tipografi Responsif (Fluid `clamp`)**:
- `H1 Hero`: `clamp(2.25rem, 4.2vw, 3.65rem)`, line-height `1.08`, letter-spacing `-0.025em`.
- `H2 Section`: `clamp(1.65rem, 2.8vw, 2.4rem)`, line-height `1.16`, letter-spacing `-0.02em`.
- `H3 Card/Module`: `clamp(1.15rem, 1.5vw, 1.35rem)`, line-height `1.3`.
- `Body`: `1rem` (`16px`), line-height `1.65`, lebar baca maksimal `65ch`.
- `Mono Metadata`: `0.875rem`, `font-variant-numeric: tabular-nums`.

---

## 4. Sistem Ikon & Ilustrasi (Anti-Slop)

- **Ikon Kustom (`src/components/icons/`)**:
  - Dilarang memakai Lucide default atau emoji sebagai dekorasi UI.
  - Seluruh ikon dibuat sebagai SVG geometris kustom (`viewBox="0 0 24 24"`, stroke arsitektural `1.75` dengan aksen bidang `duotone` tipis beropasitas `0.16` untuk kedalaman visual).
  - Ikon hanya muncul jika memiliki arti fungsional nyata (play video, gembok materi berbayar, akses gratis terbuka, bank/rekening transfer, amplop tagihan email, verifikasi centang, segel sertifikat, unduh, menu).
- **Ilustrasi Editorial Kustom (`public/images/illustrations/`)**:
  - Ilustrasi digenerate khusus mengikuti palet Warm Ivory + Deep Forest Teal + Terracotta Gold dengan gaya *editorial architectural print / modern gouache geometry*.
  - Setiap ilustrasi langsung terhubung dengan fungsi halaman:
    - `hero-editorial.png`: visualisasi sistem belajar terstruktur (modul, pemutar video, sertifikat).
    - `course-engineering.png`, `course-data.png`, `course-finance.png`: sampul pelatihan kurasi bernuansa penerbitan modern.

---

## 5. Layout, Grid & Komponen Inti

- **Struktur Garis Arsitektural**: Kontainer utama (`max-width: 1240px`) memakai garis tepi hairline hangat (`--border-hairline`) dengan penanda persimpangan geometris tipis (terinspirasi presisi editorial) sehingga halaman terasa kokoh dan penuh arah tanpa terlihat ramai.
- **Reflow 3-Tahap**:
  - Desktop (`>= 1024px`): grid multi-kolom asimetris, navigasi inline lengkap.
  - Tablet (`640px – 1023px`): grid 2 kolom proporsional, tabel berubah nyaman dibaca.
  - Mobile (`< 640px`): stack vertikal rapi, padding menyusut proporsional, tombol & input minimal `44px–48px`, tombol menu berlabel teks `"Menu"`, tabel verifikasi pembayaran otomatis bertransformasi ke tampilan kartu via `@container`.
- **Native Web Platform Primitives**:
  - Modal checkout & pratinjau email menggunakan native `<dialog>` (`showModal()`, `Esc`, `overscroll-behavior: contain`).
  - Form menggunakan label eksplisit, `autocomplete`, `:user-invalid`, `aria-live` untuk feedback error/sukses, dan tombol submit tetap dapat diklik untuk memandu fokus ke input bermasalah.
  - Setiap tampilan data (katalog, pembayaran, pelatihan saya) menyediakan state kosong (*empty*), memuat (*loading*), dan galat (*error*) yang menjelaskan sebab serta langkah selanjutnya.
- **Radius & Elevasi Terkendali**:
  - Kartu/panel: `8px`, tombol/input: `6px`, badge status fungsional: `4px` (bukan pill kapsul generik di mana-mana).
  - Elevasi bayangan tipis (`0 12px 32px -16px rgba(20, 34, 32, 0.14)`) hanya untuk modal, kartu sorotan utama, dan sertifikat.

---

## 6. Desain Email Tagihan Profesional & Sertifikat

- **Email Tagihan Transfer (HTML Email)**:
  - Tabel responsif (kompatibel Gmail/Outlook/Apple Mail) berlatar `#F7F4EE`, kartu surat `#FDFBF7`, header pita `#0F3D3E` dengan wordmark `Cendekia` + aksen `#F0C36D`.
  - Memuat: Nomor Pesanan, Nama Pembeli, Judul Pelatihan & Creator, Total Tagihan (`IBM Plex Mono`/monospace bold), Kotak Tujuan Transfer Bank (Nama Bank, Nomor Rekening besar jelas, Nama Pemilik Rekening), serta penjelasan singkat proses verifikasi manual oleh pemilik kelas sebelum materi terbuka.
- **Sertifikat Kelulusan**:
  - Rasio lanskap `1.414:1` (A4 Landscape siap cetak/unduh PNG & PDF), bingkai garis ganda editorial `#0F3D3E` dan `#C86D2D`, segel geometris Cendekia, nama peserta dengan `Fraunces`, judul pelatihan, nama creator, tanggal kelulusan, dan kode sertifikat unik.
