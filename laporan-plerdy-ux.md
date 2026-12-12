# Laporan Audit UX & CRO (Plerdy AI) Platform Cendekia

- **Tanggal Analisis**: 11 Desember 2026
- **Objek Audit**: Aplikasi Web Pelatihan Video **Cendekia** (`http://127.0.0.1:4321`)
- **Sumber Rekaman Plerdy CRO Tools**:
  1. `Perekaman Layar 2026-12-11 pukul 15.56.25.mov` (Durasi 05:14) - **Plerdy AI Click Heatmap** (*Where they click*, % distribusi klik & *reach*)
  2. `Perekaman Layar 2026-12-11 pukul 16.01.57.mov` (Durasi 02:43) - **Plerdy AI First Glance** (*Where the eye lands first*, skor fokus 0-100 & Grade A-F)

---

## 1. Ringkasan Eksekutif & Peta Skor Plerdy

Dari audit visual berbasis Plerdy AI terhadap seluruh alur utama Cendekia (Beranda, Legal, Masuk, Katalog, Detail Pelatihan, Ruang Belajar, Pelatihan Saya, Data Pribadi, dan Studio Creator), **belum ada satu pun halaman yang mencapai Focus Grade A atau B (skor >= 70)**.

Skor tertinggi diraih oleh **Halaman Detail Pelatihan (`/pelatihan/[slug]`)** sebesar **Focus C (68)**, sedangkan **4 area paling krusial untuk konversi dan operasional justru berada di zona merah kritis (`Focus F < 40`)**:
1. Section `03 / Mengapa Cendekia` di Beranda (**Focus F · 24**)
2. Halaman Katalog Pelatihan `/pelatihan` (**Focus F · 25-30**)
3. Studio Creator `/studio` (**Focus F · 28-39**)
4. Halaman Pelatihan Saya `/belajar` (**Focus F · 35-39**)

### Tabel Peta Skor Seluruh Halaman

| No | Halaman / Section | Plerdy First Glance (`V2`) | Sinyal Utama Click Heatmap (`V1`) | Prioritas |
| :-: | :--- | :--- | :--- | :-: |
| 1 | Beranda: `03 / Mengapa Cendekia` | **Focus F · 24** (`V2 00:10`) | Nyaris 0% interaksi di area kartu; klik kabur ke header (`V1 00:48-00:51`) | **P0 Kritis** |
| 2 | Katalog Pelatihan (`/pelatihan`) | **Focus F · 25-30** (`V2 01:42-01:46`) | Gambar kartu tarik **9-12%**, CTA `Lihat Kurikulum` hanya **8%** (`V1 04:09-04:18`) | **P0 Kritis** |
| 3 | Studio: Kelola Pelatihan & Video (`/studio`) | **Focus F · 28-38** (`V2 01:20-01:24`) | 23-25 target padat; tombol merah `Hapus` tarik **6%** di sebelah `Edit` (`V1 02:54-03:06`) | **P0 Kritis** |
| 4 | Studio: Verifikasi Pembayaran (`/studio`) | **Focus F · 35-39** (`V2 01:10-01:18`) | Tombol merah `Cancel` tarik **14%** klik tepat di bawah `Sudah Bayar` (`V1 02:21`) | **P0 Kritis** |
| 5 | Pelatihan Saya (`/belajar`) | **Focus F · 35-39** (`V2 01:34`, `02:18-02:26`) | 3 CTA katalog ganda (`Jelajahi` hanya **7%**); dropdown header serap **24%** (`V1 02:33-02:39`) | **P0 Kritis** |
| 6 | Studio: Rekening Transfer (`/studio`) | **Focus F · 39-40** (`V2 01:26-01:30`) | Tab header serap **25%** klik; `Hapus` bersaing ketat dengan `Edit` (`V1 03:09-03:18`) | **P1 Tinggi** |
| 7 | Beranda: Hero & Strip Metrik (`/`) | **Focus D · 44-45** (`V2 00:00-00:02`) | `Daftar Creator` **5%**; strip metrik **1%**; sempat tampil angka salah `3 / 0 / 0` (`V1 01:54`) | **P1 Tinggi** |
| 8 | Halaman Masuk (`/masuk`) | **Focus D · 52** / **C · 56** (`V2 00:50-00:56`) | Tombol demo `Isi Peserta` curi **13%** klik; tidak ada tombol daftar di dalam form (`V1 01:51`) | **P1 Tinggi** |
| 9 | Ruang Belajar Video (`/belajar/[slug]`) | **Focus D · 51** (`V2 02:00-02:04`) | User pill header serap **26%**; `Materi Berikutnya` outline **19%**; progres tetap `0%` (`V1 04:54-05:09`) | **P1 Tinggi** |
| 10 | Data Pribadi (`/profil`) | **Focus D · 40-43** (`V2 02:30-02:38`) | `Simpan Data Pribadi` kuat (**33%**), namun input `Email` disabled menarik klik (`V1 03:54`) | **P2 Menengah** |
| 11 | Halaman Legal (`/syarat-ketentuan`, `/kebijakan-privasi`) | **Focus D · 40-45** (`V2 00:20-00:30`) | **56%** klik langsung kabur ke tombol `Masuk` di header; tidak ada navigasi balik (`V1 01:09`, `01:24`) | **P2 Menengah** |
| 12 | Beranda: Spotlight (`01`), Alur (`02`), FAQ (`04`), Footer | **Focus D · 49-54** / **C · 58** (`V2 00:04-00:14`) | `Buka kurikulum` **13%** (`V1 00:39`); FAQ transfer #03 tertinggi (**9%**, `V1 00:54`) | **P2 Menengah** |
| 13 | Detail Pelatihan (`/pelatihan/[slug]`) | **Focus C · 59-68** (`V2 01:50-01:52`) *(Terbaik)* | Fokus tajam pada harga & CTA primer; silabus bawah turun ke **Focus D · 40** (`V2 01:54`) | **Benchmark Positif** |

---

## 2. Analisis Mendalam per Temuan (6 Pilar UX)

### Temuan 1 [P0 - Kritis]: Section `03 / Mengapa Cendekia` Menjadi Zona Mati (`Focus F · 24`)

- **Masalahnya apa**:
  Section `03 / Mengapa Cendekia` mencatat skor Plerdy First Glance terendah di seluruh situs, yakni **Focus F · 24** (`V2 00:10`). Pada rekaman `V2 00:10` dan `V1 01:57`, ketika pengguna berhenti scroll di section ini, kartu grid 2x2 baris pertama masih tampak samar/belum penuh dan baris kedua belum muncul. Di rekaman Heatmap (`V1 00:48-00:51`), hampir tidak ada satupun hotspot klik di seluruh area section ini; seluruh perhatian pengguna justru lari kembali ke navbar atas.
- **Kenapa bisa begini**:
  1. Di [index.astro](file:///Users/adamf/Documents/design_web/pelatihan/src/pages/index.astro) dan [landing.css](file:///Users/adamf/Documents/design_web/pelatihan/src/styles/landing.css), pemicu animasi zoom-in (`[data-zoom-group]` dengan `rootMargin: '0px 0px -26% 0px'`) menahan kartu pada `opacity: 0` terlalu lama ketika pengguna berhenti di judul section, sehingga area bawah terlihat kosong/pudar saat pandangan pertama.
  2. Empat kartu manfaat memiliki bentuk, ukuran, dan bobot warna identik tanpa elemen pembeda utama (focal anchor) dan tanpa CTA penutup di bawah grid untuk menyalurkan minat pembaca ke langkah berikutnya.
- **Apa yang dirasakan user**:
  Pengguna merasa halaman sempat "kosong" atau lambat memuat ketika berhenti membaca judul, lalu setelah 4 kartu muncul, mereka tidak tahu langkah apa yang harus dilakukan selanjutnya karena semua kartu terasa seperti brosur statis tanpa ajakan aksi.
- **Dampaknya apa**:
  Menurunkan *engagement* dan *scroll momentum* di pertengahan funnel Beranda (terbukti *reach* langsung turun drastis ke **44%** saat masuk section FAQ di bawahnya, `V1 00:54`), sehingga potensi konversi pendaftaran peserta dan Creator bocor sebelum mencapai akhir halaman.
- **Perbaikannya gimana**:
  1. Pada `.why-cards-grid`, jangan mulai dari `opacity: 0` penuh; gunakan nilai awal `opacity: 0.35` dan `scale: 0.96` atau pecah observasi per baris kartu (`threshold: 0.08`, `rootMargin: '0px 0px -12% 0px'`) agar kartu tidak pernah terlihat hilang saat judul sedang dibaca.
  2. Beri satu *visual anchor* yang jelas di bawah 4 kartu (misalnya 1 CTA primer ringkas *"Mulai Belajar Gratis Sekarang"* atau strip bukti nilai ringkas + tombol ke `/pelatihan` dan `/daftar?role=creator`).
  3. Kurangi kepadatan teks paragraf tiap kartu dari 3-4 baris menjadi maksimal 2 baris tajam agar bisa dipindai (*scannable*) dalam < 2 detik.
- **Harapannya apa**:
  Skor Plerdy First Glance section `03 / Mengapa Cendekia` naik dari **24 (Focus F)** menjadi minimal **60-70 (Focus C/B)**, *scroll reach* ke section FAQ naik dari **44%** ke **>= 60%**, dan tercipta klik konversi nyata dari pengunjung yang sudah teredukasi oleh proposisi nilai.

---

### Temuan 2 [P0 - Kritis]: Halaman Katalog Pelatihan (`/pelatihan`) Tidak Punya Focal Point (`Focus F · 25-30`)

- **Masalahnya apa**:
  Seluruh bagian halaman `/pelatihan` mendapat nilai merah **Focus F**: area judul dan pencarian **30** (`V2 01:42`), grid 3 kartu pelatihan **25** (`V2 01:44`), dan baris harga + tombol **28** (`V2 01:46`). Pada Heatmap (`V1 04:09-04:18`), klik justru menumpuk besar di tengah gambar sampul kartu (**9-12%** per kartu), sementara tombol aksi utama `Lihat Kurikulum` di kanan bawah hanya menarik **8%** klik.
- **Kenapa bisa begini**:
  1. Di [CourseCatalog.svelte](file:///Users/adamf/Documents/design_web/pelatihan/src/components/svelte/CourseCatalog.svelte), tiga kartu pelatihan berdiri berdampingan dengan struktur visual yang 100% seragam tanpa penanda kelas unggulan/populer atau pembeda kontras antara kelas Gratis dan Berbayar.
  2. Kolom pencarian sangat lebar dengan latar hampir menyatu dengan kanvas krem sehingga kalah kontras dibanding ilustrasi kartu yang kaya warna dan badge user pill `Raka Pratama ADMIN` di header kanan atas (menyala merah di `V2 01:44`).
  3. Tombol `Lihat Kurikulum` berukuran kecil di pojok kanan bawah kartu dan warnanya sama gelap dengan header/badge lain, sehingga mata lebih dulu tersedot ke gambar besar di atas daripada CTA aksi.
- **Apa yang dirasakan user**:
  Saat mencari kelas yang cocok, pengguna mengalami *choice paralysis* ringan: mata melompat-lompat antar tiga gambar kartu tanpa panduan mana kelas yang paling ramah pemula/gratis atau paling direkomendasikan, dan tombol aksi di bawah terasa kurang menonjol.
- **Dampaknya apa**:
  Menurunkan CTR (*Click-Through Rate*) dari daftar katalog ke halaman detail pelatihan (`/pelatihan/[slug]`) dan memperlambat waktu pengambilan keputusan (*time-to-first-click*), terutama ketika jumlah kelas nanti bertambah menjadi puluhan.
- **Perbaikannya gimana**:
  1. Perkuat hierarki kartu di [CourseCatalog.svelte](file:///Users/adamf/Documents/design_web/pelatihan/src/components/svelte/CourseCatalog.svelte): jadikan seluruh kartu memiliki hover elevation jelas, bedakan warna pill `Gratis` (hijau emerald solid/tegas) vs `Berbayar` (emas hangat/terracotta), serta tampilkan badge kontekstual (misalnya `Preview Gratis` jika `freePreviewCount > 0`).
  2. Perlebar dan perjelas CTA kartu (misalnya full-width atau lebih menonjol dengan ikon panah `Lihat Kurikulum ->`, dan label spesifik `Mulai Gratis` khusus untuk kelas gratis).
  3. Padatkan tinggi header katalog dan perkuat kontras kotak pencarian (`background: #fff`, border tegas + shadow halus) agar pencarian dan tab filter langsung terbaca di *above the fold*.
- **Harapannya apa**:
  Skor Plerdy First Glance `/pelatihan` naik dari **25-30 (Focus F)** menjadi **>= 65 (Focus C/B)**, klik menuju detail pelatihan meningkat, dan pengguna dapat memilih kelas relevan dalam waktu < 5 detik.

---

### Temuan 3 [P0 - Kritis]: Studio Creator (`/studio`) Padat Berlebih (`Focus F · 28-39`) & Risiko Salah Klik Tombol Merah Destruktif (`Cancel` 14%, `Hapus` 6%)

- **Masalahnya apa**:
  Seluruh tab di `/studio` terjebak di **Focus F**:
  - Tab **Verifikasi Pembayaran**: **Focus F · 35-39** (`V2 01:10-01:18`). Di Heatmap (`V1 02:21`), tombol merah **`Cancel`** menarik **14% prediksi klik** dan bertumpuk rapat tepat di bawah tombol `Sudah Bayar` dan `Email Tagihan`.
  - Tab **Kelola Pelatihan & Materi Video**: **Focus F · 28-38** (`V2 01:20-01:24`) dengan **23-25 target klik** saling berebut perhatian dalam satu layar! Tombol merah **`Hapus`** diletakkan tepat di samping `Edit Pelatihan` dan menyerap **6% klik** (`V1 02:54`). Selain itu, form *"Tambah Materi Video ke Modul"* terbuka permanen dan sangat panjang di atas daftar modul video yang sudah ada (`V1 03:00-03:06`).
  - Tab **Rekening Tujuan Transfer**: **Focus F · 39** (`V2 01:28-01:30`), dengan tombol merah solid `Hapus` tepat di sebelah `Edit` (`V1 03:09`).
- **Kenapa bisa begini**:
  1. Di [CreatorStudio.svelte](file:///Users/adamf/Documents/design_web/pelatihan/src/components/svelte/CreatorStudio.svelte), seluruh tombol destruktif (`Cancel`, `Hapus`) menggunakan gaya solid merah pekat (`background` merah terang) sehingga secara psikologi visual memiliki *saliency* paling tinggi dan langsung menyedot mata di First Glance (`V2 01:10`, `V2 01:24`, `V2 01:28`).
  2. Terlalu banyak lapisan kontrol dalam satu viewport sekaligus: navbar global + header studio + tombol `Mode Peserta` + 3 tab utama + 5 tab filter status + `Muat Ulang Data` + tabel/form multi-kolom.
  3. Di tab `Kelola Pelatihan & Materi Video`, form input materi baru diletakkan di atas daftar kurikulum eksisting dan selalu terbuka, bukan menggunakan pola *progressive disclosure* (modal/drawer atau accordion "+ Tambah Video").
- **Apa yang dirasakan user**:
  Admin dan Creator merasa tampilan Studio melelahkan secara kognitif (*overwhelmed*), sulit fokus mencari daftar video yang sudah dibuat karena tertutup form panjang, dan rentan mengalami kecemasan atau salah klik saat ingin memverifikasi pembayaran (`Sudah Bayar`) atau mengedit kelas (`Edit Pelatihan`) karena tombol merah `Cancel` / `Hapus` menempel persis di sebelahnya.
- **Dampaknya apa**:
  - **Risiko kesalahan operasional fatal**: Pembatalan pesanan peserta yang sebenarnya sudah transfer atau penghapusan kursus/rekening secara tidak sengaja.
  - **Produktivitas Creator rendah**: Waktu pengelolaan kurikulum dan verifikasi pembayaran harian menjadi lebih lambat, meningkatkan beban dukungan admin.
- **Perbaikannya gimana**:
  1. **Ubah gaya tombol destruktif (`Cancel`, `Hapus`) menjadi *ghost/text button* netral atau sembunyikan di menu overflow (`...`)** dengan jarak aman dari aksi utama (`Sudah Bayar` dan `Edit Pelatihan`), ditambah dialog konfirmasi eksplisit. Hanya aksi positif utama (`Sudah Bayar`, `+ Buat Pelatihan Baru`, `Simpan`) yang boleh tampil dengan tombol solid berkontras tinggi.
  2. **Balik urutan & gunakan *progressive disclosure* di Tab Kelola Pelatihan**: Tampilkan **Daftar Modul & Materi Video** yang sudah ada terlebih dahulu di bagian atas panel kanan, lalu jadikan form *"Tambah Materi Video"* tersembunyi di balik tombol `+ Tambah Video` (modal/panel lipat) agar jumlah target di satu layar turun dari 25 menjadi < 10.
  3. **Sederhanakan header Studio**: Pindahkan `Mode Peserta` ke dalam dropdown akun kanan atas agar area header Studio fokus penuh pada 3 tab kerja utama.
- **Harapannya apa**:
  Skor Plerdy First Glance `/studio` naik dari **28-39 (Focus F)** menjadi **>= 65-72 (Focus C/B)**, tingkat salah klik pada tombol destruktif ditekan mendekati **0%**, dan waktu kelola kurikulum/verifikasi transaksi Creator terpangkas hingga 40%.

---

### Temuan 4 [P0 - Kritis]: Halaman Pelatihan Saya (`/belajar`) Terpecah oleh CTA & Profil Ganda (`Focus F · 35-39`)

- **Masalahnya apa**:
  Halaman `/belajar` (empty state) hanya meraih **Focus F · 39** (`V2 01:34`, `02:18`) dan turun lagi ke **Focus F · 35** ketika form profil inline dibuka (`V2 02:26`). Pada Heatmap (`V1 02:33-02:39`), tombol `Jelajahi Pelatihan Lain` di kanan atas hanya mendapat **7%**, sedangkan dropdown profil di header atas menyedot **24%** dan tab `Pelatihan Saya` di navbar **15%**.
- **Kenapa bisa begini**:
  Di [belajar/index.astro](file:///Users/adamf/Documents/design_web/pelatihan/src/pages/belajar/index.astro), terdapat **redundansi navigasi parah** dalam satu layar kosong:
  1. Ada **3 jalur berbeda menuju `/pelatihan`** di satu layar: menu navbar `Katalog Pelatihan`, tombol `Jelajahi Pelatihan Lain` di header halaman, dan tombol `Lihat Katalog Pelatihan` di kotak empty state.
  2. Ada **2 jalur berbeda untuk mengedit profil**: strip `<LearnerProfileSection />` (dengan tombol `Edit Data Pribadi` yang membuka form panjang inline) DAN menu `Data Pribadi` di dropdown akun pojok kanan atas (`/profil`).
  3. Strip profil yang statusnya sudah `Profil Lengkap` tetap tampil di atas kotak empty state, sehingga di First Glance (`V2 01:34`) mata tertahan di ikon avatar kiri strip profil, bukan ke pesan dan CTA utama.
- **Apa yang dirasakan user**:
  Peserta baru yang belum mengambil kelas merasa bingung melihat banyak tombol yang fungsinya sama ("Bedanya *Jelajahi Pelatihan Lain* sama *Lihat Katalog Pelatihan* apa?"), dan merasa halaman berantakan ketika form `Edit Data Pribadi` terbuka dan mendorong konten pelatihan ke bawah layar.
- **Dampaknya apa**:
  Aktivasi peserta baru (*first-course enrollment rate*) terhambat karena perhatian terpecah antara tombol profil, tombol studio, dan tiga tombol katalog yang saling meniadakan urgensi satu sama lain.
- **Perbaikannya gimana**:
  1. **Terapkan aturan 1 layar = 1 CTA utama saat empty state**: Sembunyikan tombol `Jelajahi Pelatihan Lain` di header halaman jika `items.length === 0` (karena CTA utama `Lihat Katalog Pelatihan` sudah berada di tengah layar).
  2. **Hilangkan duplikasi profil inline**: Jika profil peserta sudah lengkap, sembunyikan `<LearnerProfileSection />` dari `/belajar` (cukup diakses dari dropdown header -> `/profil`). Jika profil belum lengkap, tampilkan banner tipis opsional 1 baris yang mengarah ke `/profil` alih-alih membuka form 6 kolom di tengah dashboard belajar.
  3. Tambahkan rekomendasi cepat **2-3 kelas populer/gratis** tepat di bawah empty state agar peserta baru bisa langsung klik belajar dalam 1 klik.
- **Harapannya apa**:
  Skor Plerdy First Glance `/belajar` melonjak dari **35-39 (Focus F)** ke **>= 70 (Focus B)** dan rasio konversi peserta baru dari `/belajar` ke kelas pertama meningkat signifikan.

---

### Temuan 5 [P1 - Tinggi]: Hero Beranda Terpecah ke 5 Titik (`Focus D · 45`) & Flash Angka Odometer Keliru (`3 / 0 / 0`)

- **Masalahnya apa**:
  1. Hero Beranda hanya mencapai **Focus D · 45** (`V2 00:00`). Overlay First Glance menunjukkan perhatian terpecah ke **5 titik berbeda sekaligus**: kata `"hari ini."`, kartu melayang `Tingkatkan Skill & Karier`, heksagon `Coba Gratis`, heksagon `Fleksibel`, serta tepi bawah strip `1 Kelas` yang mengintip.
  2. Pada Heatmap (`V1 00:27-00:30`), CTA sekunder `Daftar sebagai Creator` hanya mendapat **5%** klik dan strip metrik 3 kolom di bawahnya hanya **1%** klik.
  3. Pada rekaman `V1 01:54` (saat kembali ke Beranda), animasi odometer *counter-speed* tertangkap menampilkan angka **`3 Kelas | 0 Kelas | 0 Kelas`** di tengah putaran, padahal data sebenarnya adalah `1 Kelas | 1 Kelas | 1 Kelas`.
- **Kenapa bisa begini**:
  1. Di [index.astro](file:///Users/adamf/Documents/design_web/pelatihan/src/pages/index.astro) dan [landing.css](file:///Users/adamf/Documents/design_web/pelatihan/src/styles/landing.css), potret kanan dikelilingi 3 badge kontras tinggi (`Coba Gratis`, `Tingkatkan Skill & Karier`, `Fleksibel`) yang semuanya memperebutkan atensi mata dengan tombol utama `Jelajahi katalog pelatihan`.
  2. Animasi odometer memutar 2 siklus penuh `0..9` (`cycles = 2`) dengan *delay* antar kolom (`0ms`, `110ms`, `220ms`), sehingga dalam ~1,2 detik pertama angka yang terbaca sekilas terlihat acak/nol (`0 Kelas`).
- **Apa yang dirasakan user**:
  Pengunjung pertama kali merasa hero terlihat cukup rapi secara estetika, namun matanya cepat terdistraksi ke badge-badge di sekitar foto alih-alih langsung menekan CTA utama. Jika melirik ke strip metrik saat angka sedang berputar, pengunjung bisa salah mengira belum ada kelas berbayar (`0 Kelas`).
- **Dampaknya apa**:
  *Bounce rate* awal lebih tinggi dari optimal dan rasio klik CTA utama di *above-the-fold* belum maksimal karena kebocoran atensi ke elemen dekoratif (non-clickable badge `Tingkatkan Skill & Karier` dan `Fleksibel`).
- **Perbaikannya gimana**:
  1. **Kurangi elemen bersaing di sekitar potret Hero**: Pertahankan maksimal 1 badge fungsional saja (misalnya `Coba Gratis` yang memang bisa diklik) atau turunkan kontras 2 badge lainnya agar CTA primer `Jelajahi katalog pelatihan` menjadi magnet visual nomor satu (pertimbangkan mengisi tombol CTA primer dengan warna aksen hangat berdaya tarik tinggi atau kontras lebih dominan).
  2. **Percepat & rapikan animasi odometer**: Gunakan 1 putaran cepat (`~500-650ms`) atau *ease-out* singkat dari `0` ke nilai asli tanpa berhenti di angka salah, dan hindari menampilkan `0` terlalu lama di kolom ke-2 dan ke-3.
  3. Tambahkan label metrik yang lebih bernilai jual jika jumlah kelas masih kecil (misalnya fokus pada total materi video / durasi belajar / akses gratis, bukan mengulang teks `1 Kelas | 1 Kelas | 1 Kelas` yang terkesan katalog masih sangat sedikit).
- **Harapannya apa**:
  Skor Plerdy First Glance Hero naik dari **45 (Focus D)** ke **>= 72 (Focus B)**, klik CTA `Jelajahi katalog pelatihan` dan `Daftar sebagai Creator` meningkat, serta kesan pertama katalog terlihat jauh lebih meyakinkan.

---

### Temuan 6 [P1 - Tinggi]: Halaman Masuk (`/masuk`) Terganggu Tombol Demo (13%+ Klik) & Minim Jalur Daftar (`Focus D · 52`)

- **Masalahnya apa**:
  Halaman `/masuk` meraih **Focus D · 52** (`V2 00:52`) hingga **Focus C · 56** (`V2 00:50`). Di Heatmap (`V1 01:48-01:51`), kotak **"AKUN UJI COBA LOKAL"** (`Isi Admin`, `Isi Creator`, `Isi Peserta`) menyedot porsi klik sangat besar: tombol `Isi Peserta` saja menarik **13% klik** (setara dengan tombol primer `Masuk ke Cendekia`!). Selain itu, di dalam form masuk tidak ada tautan *"Belum punya akun? Daftar sekarang"*.
- **Kenapa bisa begini**:
  Di [AuthForm.svelte](file:///Users/adamf/Documents/design_web/pelatihan/src/components/svelte/AuthForm.svelte#L357-L390), panel demo dirender permanen tanpa pengecekan environment (`import.meta.env.DEV`), dan tautan perpindahan ke halaman pendaftaran (`/daftar`) hanya mengandalkan tombol navbar kanan atas.
- **Apa yang dirasakan user**:
  Pengguna publik yang belum punya akun (terutama yang otomatis diarahkan dari klik `/pelatihan`) sempat kebingungan mencari tombol daftar di area form gelap, dan melihat kredensial "Admin/Demo" di halaman login justru menurunkan rasa aman dan profesionalitas platform.
- **Dampaknya apa**:
  Menurunkan *trust* (kepercayaan terhadap keamanan data & transaksi) dan menciptakan *drop-off* pada proses registrasi pengguna baru yang gagal menemukan tombol daftar di dekat form login.
- **Perbaikannya gimana**:
  1. Bungkus blok `AKUN UJI COBA LOKAL` di [AuthForm.svelte](file:///Users/adamf/Documents/design_web/pelatihan/src/components/svelte/AuthForm.svelte) dengan guard environment development (`import.meta.env.DEV` atau flag khusus demo) agar **tidak pernah tampil di lingkungan produksi**.
  2. Tambahkan tautan jelas tepat di bawah tombol `Masuk ke Cendekia`: *"Belum punya akun? Daftar sebagai Peserta atau Creator"* agar alur login <-> registrasi mulus dalam satu area pandang.
  3. Kurangi distraksi visual karakter kanan saat pengguna sedang mengetik (pastikan fokus utama tetap pada input Email, Kata Sandi, dan tombol emas `Masuk ke Cendekia`).
- **Harapannya apa**:
  Skor Plerdy First Glance `/masuk` naik dari **52 (Focus D)** ke **>= 72 (Focus B)**, tingkat kepercayaan pengguna terjaga, dan konversi pendaftaran dari *redirect* katalog naik secara terukur.

---

### Temuan 7 [P1 - Tinggi]: Ruang Belajar Video (`/belajar/[slug]`) Terganggu Header (26% Klik), CTA Lanjut Lemah, & Ambiguitas Progres (`Focus D · 51`)

- **Masalahnya apa**:
  Halaman ruang belajar mendapat **Focus D · 51** (`V2 02:00-02:04`). Pada Heatmap (`V1 04:54-05:09`), tombol profil kanan atas di navbar (`Raka Pratama ADMIN`) menyedot **26% prediksi klik** (tertinggi di halaman belajar!), tombol **`Materi Berikutnya ->`** menyerap **19% klik** meski hanya bergaya tombol outline pucat, dan selama rekaman (`V1 04:45-05:09`) pengguna berpindah-pindah antar materi (Materi 1 -> 2 -> 3 -> 1) sementara indikator **`Progres Belajar 0% (0 / 3 atau 0 / 4 materi tuntas)`** tidak pernah berubah dan tombol `Tandai Materi Selesai` tidak tampil.
- **Kenapa bisa begini**:
  1. Di [VideoClassroom.svelte](file:///Users/adamf/Documents/design_web/pelatihan/src/components/svelte/VideoClassroom.svelte#L179-L190), elemen `<video>` tidak memasang event `onended` untuk otomatis menandai materi selesai atau memunculkan dorongan lanjut otomatis.
  2. Pada baris 218 (`{#if isEnrolled || course.pricingType === PRICING_TYPES.FREE}`), saat pemilik kelas/Admin membuka kelas berbayar sebagai pratinjau, tombol `Tandai Materi Selesai` disembunyikan, namun kotak `Progres Belajar 0%` di kanan tetap ditampilkan seolah peserta aktif.
  3. Navbar global tetap tampil penuh saat mode belajar video, dan sidebar kanan dengan ikon pemutar berjejer menyala merah vertikal di Plerdy First Glance (`V2 02:00`), memecah fokus dari layar video utama.
- **Apa yang dirasakan user**:
  Peserta merasa kurang imersif saat menonton video karena header akun dan daftar sidebar kanan sama-sama mencolok. Peserta juga bisa bingung kenapa progresnya masih `0%` setelah menonton atau berpindah materi, dan harus mencari tombol `Materi Berikutnya` yang tampil terlalu datar.
- **Dampaknya apa**:
  Menurunkan *course completion rate* (rasio penyelesaian hingga sertifikat terbit), yang merupakan nilai jual utama Cendekia ("tuntas hingga sertifikat resmi").
- **Perbaikannya gimana**:
  1. Pasang handler `onended` pada `<video>` di [VideoClassroom.svelte](file:///Users/adamf/Documents/design_web/pelatihan/src/components/svelte/VideoClassroom.svelte) agar progres otomatis ditandai selesai (untuk peserta terdaftar) dengan notifikasi halus + tombol primer besar `Lanjut ke Materi Berikutnya ->`.
  2. Jika `isOwnerOrAdmin && !isEnrolled`, ganti kartu `Progres Belajar 0%` dengan badge singkat `"Mode Pratinjau Pengajar / Admin"` agar tidak membingungkan.
  3. Tingkatkan hierarki visual tombol `Tandai Selesai & Lanjut` menjadi tombol solid primer dan redam kontras elemen navbar saat berada di ruang belajar (*distraction-free classroom header*).
- **Harapannya apa**:
  Skor Plerdy First Glance ruang belajar naik dari **51 (Focus D)** ke **>= 70 (Focus B)**, distraksi klik keluar ke header turun di bawah **10%**, dan *video-to-certificate completion rate* meningkat nyata.

---

### Temuan 8 [P2 - Menengah]: Halaman Legal (`/syarat-ketentuan`, `/kebijakan-privasi`), Data Pribadi (`/profil`), & Optimasi Section Beranda Lainnya

- **Masalahnya apa**:
  1. **Halaman Legal** (**Focus D · 40-45**, `V2 00:20-00:30`): Sebanyak **56% klik** langsung lari ke tombol `Masuk` di header (`V1 01:09`, `01:24`) dan **6%** ke logo (`V1 01:18`, `01:33`). Tidak ada tombol kembali atau navigasi antar poin ketentuan.
  2. **Halaman Data Pribadi (`/profil`)** (**Focus D · 40-43**, `V2 02:30-02:38`): Meski tombol `Simpan Data Pribadi` sudah kuat menyerap **33% klik** (`V1 03:54`), kolom **`Alamat Email` (read-only/disabled)** justru menarik hotspot klik merah besar karena tampil menyerupai field aktif.
  3. **Beranda Section 01, 02, 04 (Spotlight, Alur, FAQ)** (**Focus D · 49-54** / **C · 58**, `V2 00:04-00:14`):
     - Di Section `01 / Katalog Terkurasi`, tombol filter hanya **4%** klik (`V1 00:33`) dan `Buka kurikulum ->` **13%** (`V1 00:39`), sementara blok kanan bawah `KATALOG LENGKAP` menyedot hotspot terbesar.
     - Di Section `04 / Tanya Jawab`, pertanyaan **`#03` (cara transfer)** mencatat klik tertinggi di seluruh FAQ (**9%**, `V1 00:54`) — membuktikan calon pembeli memang sangat membutuhkan kejelasan soal keamanan & alur transfer!
- **Kenapa bisa begini**:
  - Halaman legal dibuat polos tanpa breadcrumb/navigasi balik sehingga tombol header menjadi satu-satunya jalan keluar.
  - Field `Alamat Email` di `/profil` hanya dibedakan sedikit warna latar abu-abu tanpa ikon gembok atau keterangan `"Terkunci (identitas login)"`.
  - Di Section `01` Beranda, tautan `Buka kurikulum ->` berupa text-link tipis di sudut kanan bawah stage, kalah kuat dari kartu besar `KATALOG LENGKAP`.
- **Apa yang dirasakan user**:
  Di halaman legal, user merasa "tersesat" di jalan buntu teks panjang; di `/profil`, user mencoba mengklik kolom email untuk mengubahnya lalu bingung kenapa tidak merespons (*dead click*); di Beranda, calon pembeli ingin cepat memahami cara bayar/transfer dan membuka detail kelas.
- **Dampaknya apa**:
  Meningkatkan *frustration clicks* (*dead clicks*) pada input terkunci, memutus alur balik dari halaman legal ke pendaftaran, dan memperlambat konversi klik dari Spotlight Beranda ke detail kelas.
- **Perbaikannya gimana**:
  1. Tambahkan breadcrumb + tombol `"Kembali ke Beranda"` / `"Lihat Katalog Pelatihan"` dan daftar isi ringkas (*sticky sidebar* / anchor link 4 pasal) pada [syarat-ketentuan.astro](file:///Users/adamf/Documents/design_web/pelatihan/src/pages/syarat-ketentuan.astro) dan [kebijakan-privasi.astro](file:///Users/adamf/Documents/design_web/pelatihan/src/pages/kebijakan-privasi.astro).
  2. Pada [ProfileEditor.svelte](file:///Users/adamf/Documents/design_web/pelatihan/src/components/svelte/ProfileEditor.svelte), tambahkan ikon gembok kecil + label bantu *"Email akun tidak dapat diubah"* pada field `Alamat Email`, serta pisahkan secara visual antara *Identitas Wajib Sertifikat* (Nama Lengkap) dan *Informasi Opsional*.
  3. Di [LandingCourseSpotlight.svelte](file:///Users/adamf/Documents/design_web/pelatihan/src/components/svelte/LandingCourseSpotlight.svelte), ubah `Buka kurikulum ->` menjadi tombol pill kontras emas agar menjadi CTA terkuat di stage, dan pertimbangkan menjadikan FAQ `#03` (Cara Transfer) terbuka default (*defaultOpen*) atau diposisikan sebagai pertanyaan `#01`/`#02` karena minat kliknya paling tinggi (**9%**).
- **Harapannya apa**:
  *Dead click* pada field email hilang, pembaca halaman legal kembali ke funnel utama dengan mulus, dan CTR dari Spotlight Beranda menuju halaman detail kursus naik dari **13%** ke **>= 22%**.

---

### Temuan 9 [P1 - Lintas Halaman]: Navbar User Pill (`Raka Pratama ADMIN`) & Header Mencuri Atensi First Glance di Hampir Semua Halaman

- **Masalahnya apa**:
  Pola paling konsisten di seluruh video Plerdy (`V1` & `V2`): kotak tombol profil kanan atas (`Raka Pratama ADMIN`) menyala **merah menyala di Plerdy First Glance** hampir di setiap halaman terautentikasi (`V2 01:10`, `01:24`, `01:34`, `01:44`, `02:00`, `02:18`) dan menyedot **19%-26% total prediksi klik** (`V1 02:36`, `03:42`, `04:57`)! Pada halaman tamu, tombol `Masuk` / `Daftar Akun` juga menarik hingga **56%** klik di halaman legal (`V1 01:09`, `01:24`).
- **Kenapa bisa begini**:
  Di [Header.astro](file:///Users/adamf/Documents/design_web/pelatihan/src/components/Header.astro), `.user-pill` memakai bingkai border tegas, latar putih terang di atas header krem, plus chip huruf kapital `ADMIN` / `CREATOR` dengan kontras tinggi di sudut kanan atas yang luas ruang kosongnya. Secara alami, mata dan model AI *saliency* langsung tersedot ke objek berbingkai di area kosong pojok kanan atas.
- **Apa yang dirasakan user**:
  Secara tidak sadar mata pengguna selalu tertarik melihat pojok kanan atas terlebih dahulu setiap berpindah halaman, alih-alih langsung fokus ke judul utama, kartu kelas, atau layar video di tengah halaman.
- **Dampaknya apa**:
  Menurunkan skor **First Glance** secara sistemik (mengurangi ~10-15 poin fokus di hampir setiap halaman internal) dan meningkatkan klik navigasi keluar yang tidak produktif (keluar dari ruang belajar atau halaman pembayaran).
- **Perbaikannya gimana**:
  1. Redam *visual weight* `.user-pill` di [Header.astro](file:///Users/adamf/Documents/design_web/pelatihan/src/components/Header.astro): hapus border tebal atau ubah menjadi gaya *borderless ghost* yang baru memunculkan latar saat di-hover, gunakan inisial avatar kecil yang lembut, dan pindahkan badge peran (`ADMIN` / `CREATOR`) ke **dalam panel dropdown** saat diklik (tidak perlu selalu menempel permanen di navbar).
  2. Pada halaman transaksi/belajar (`/belajar/[slug]`, `/masuk`, `/daftar`), terapkan tampilan header yang lebih tenang agar atensi mata 100% terpusat pada konten inti.
- **Harapannya apa**:
  Skor Plerdy First Glance naik serentak **+10 hingga +18 poin** di seluruh halaman internal (`/pelatihan`, `/studio`, `/belajar`, `/belajar/[slug]`, `/profil`) karena atensi mata langsung mendarat di konten utama halaman.

---

## 3. Benchmark Positif (Hal yang Sudah Bagus & Wajib Dipertahankan)

1. **Halaman Detail Pelatihan (`/pelatihan/[slug]`) - Focus C · 68 (`V2 01:52`)**:
   Struktur dua kolom asimetris (kiri: visual sampul tajam + deskripsi; kanan: kartu biaya sticky dengan 1 harga besar + 1 tombol aksi primer solid + 3 poin jaminan ringkas) terbukti paling efektif mengarahkan mata. Pola hierarki 1 CTA dominan ini layak dijadikan standar acuan bagi `/pelatihan`, `/belajar`, dan `/studio`.
2. **CTA Simpan di Halaman Profil (`/profil`) - 33% Click Share (`V1 03:54`)**:
   Tombol `Simpan Data Pribadi` di bagian bawah form tunggal menarik sepertiga total klik halaman karena tidak bersaing dengan tombol destruktif atau CTA sekunder lain.
3. **Alur FAQ Cara Transfer & Verifikasi (`V1 00:54`)**:
   Penambahan pertanyaan khusus cara transfer (`#03`) terbukti langsung menjadi titik klik paling diminati di section FAQ (**9%**), memvalidasi bahwa transparansi pembayaran adalah kekhawatiran nomor satu calon pembeli.

---

## 4. Roadmap Prioritas Perbaikan & Target Harapan KPI

| Fase | Fokus Perbaikan | File Target Utama | Target Plerdy First Glance | Harapan Dampak Bisnis / UX |
| :--- | :--- | :--- | :--- | :--- |
| **Sprint 1 (P0 - Cepat & Dampak Terbesar)** | 1. Redam visual `.user-pill` (pindah chip role ke dropdown)<br>2. Ubah tombol merah `Cancel`/`Hapus` di Studio jadi ghost/overflow + lipat form "Tambah Video" di bawah daftar modul<br>3. Hapus CTA/profil ganda di empty state `/belajar`<br>4. Perbaiki opacity awal & tambah CTA penutup di Section `03 / Mengapa Cendekia`<br>5. Pertegas hierarki CTA & badge kartu di `/pelatihan` | `Header.astro`, `CreatorStudio.svelte`, `belajar/index.astro`, `index.astro`, `landing.css`, `CourseCatalog.svelte` | Rata-rata halaman kritis naik dari **24-39 (Focus F)** menjadi **>= 65 (Focus C/B)** | Risiko salah klik `Cancel`/`Hapus` ~0%, aktivasi peserta baru naik, CTR katalog -> detail naik |
| **Sprint 2 (P1 - Konversi & Retensi)** | 1. Sembunyikan panel demo di produksi + tambah link Daftar di dalam form `/masuk`<br>2. Kurangi distraksi badge Hero + perbaiki flash angka odometer `3/0/0`<br>3. Tambah auto-complete `onended` + perjelas mode pratinjau admin & perkuat CTA `Materi Berikutnya` di `/belajar/[slug]` | `AuthForm.svelte`, `index.astro`, `landing.css`, `VideoClassroom.svelte` | Hero **>= 70 (Focus B)**, `/masuk` **>= 72 (Focus B)**, Classroom **>= 70 (Focus B)** | Trust login meningkat, pendaftaran dari redirect katalog naik, completion rate sertifikat naik |
| **Sprint 3 (P2 - Poles & Pengalaman Akhir)** | 1. Tambah navigasi balik & TOC di halaman Legal<br>2. Tandai field `Email` terkunci (ikon gembok) di `/profil`<br>3. Ubah `Buka kurikulum ->` di Spotlight Beranda menjadi tombol pill kontras + buka default FAQ `#03` | `syarat-ketentuan.astro`, `kebijakan-privasi.astro`, `ProfileEditor.svelte`, `LandingCourseSpotlight.svelte`, `index.astro` | Seluruh situs konsisten di **Focus C atas / B (65-78+)** | Dead clicks turun drastis, alur jelajah bebas jalan buntu, keraguan transfer terjawab cepat |

---

*Catatan Metodologi: Seluruh skor dan persentase pada laporan ini dibaca langsung dari overlay Plerdy CRO Tools AI Predictions (AI Click Heatmap & AI First Glance) pada kedua video rekaman layar desktop (`3022x1514`). Untuk validasi pasca-perbaikan, disarankan menjalankan ulang Plerdy AI First Glance dan Heatmap pada viewport Desktop maupun Mobile setelah Sprint 1 selesai.*
