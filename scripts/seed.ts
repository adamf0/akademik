import 'dotenv/config';
import { closeDatabasePool, getDatabasePool } from '../src/shared/infrastructure/db';
import { hashPassword } from '../src/shared/infrastructure/security';
import { getMediator } from '../src/mediator/bootstrap';
import {
  PRICING_TYPES,
  USER_ROLES,
} from '../src/shared/constants/platform';
import type {
  CourseDetail,
  CourseModuleEntity,
} from '../src/modules/course/domain/Course';
import {
  COURSE_COMMAND_TYPES,
  type AddCourseLessonCommand,
  type AddCourseModuleCommand,
  type CreateCourseCommand,
  type UpsertCreatorBankAccountCommand,
} from '../src/modules/course/application/CourseCommands';
import {
  ENROLLMENT_COMMAND_TYPES,
  type CompleteLessonCommand,
  type EnrollOrCreateOrderCommand,
} from '../src/modules/enrollment/application/EnrollmentCommands';
import { MysqlUserRepository } from '../src/modules/auth/repository/MysqlUserRepository';
import { MysqlCourseRepository } from '../src/modules/course/repository/MysqlCourseRepository';

async function ensureUser(
  userRepo: MysqlUserRepository,
  input: {
    fullName: string;
    email: string;
    plainPassword: string;
    role: (typeof USER_ROLES)[keyof typeof USER_ROLES];
    phoneNumber: string;
    professionLabel: string;
    institutionName: string;
    city: string;
    bio: string;
  }
) {
  const existing = await userRepo.findByEmail(input.email);
  if (existing) {
    return existing;
  }
  const passwordHash = await hashPassword(input.plainPassword);
  return userRepo.create({
    fullName: input.fullName,
    email: input.email,
    passwordHash,
    role: input.role,
    phoneNumber: input.phoneNumber,
    professionLabel: input.professionLabel,
    institutionName: input.institutionName,
    city: input.city,
    bio: input.bio,
    profileCompleted: true,
  });
}

async function seed() {
  const db = getDatabasePool();
  const mediator = getMediator();
  const userRepo = new MysqlUserRepository(db);
  const courseRepo = new MysqlCourseRepository(db);

  const admin = await ensureUser(userRepo, {
    fullName: 'Raka Pratama',
    email: 'admin@cendekia.id',
    plainPassword: 'password123',
    role: USER_ROLES.ADMIN,
    phoneNumber: '081234567801',
    professionLabel: 'Kurator Akademik & Principal Engineer',
    institutionName: 'Cendekia Akademi Video',
    city: 'Bandung',
    bio: 'Pengelola kurikulum inti dan standar kualitas pelatihan video di Cendekia.',
  });

  const creator = await ensureUser(userRepo, {
    fullName: 'Dr. Larasati Wibowo',
    email: 'creator@cendekia.id',
    plainPassword: 'password123',
    role: USER_ROLES.CREATOR,
    phoneNumber: '081234567802',
    professionLabel: 'Dosen Metodologi Riset & Analis Data',
    institutionName: 'Universitas Nusantara',
    city: 'Yogyakarta',
    bio: 'Mengajar pengolahan data kuantitatif, analisis kebijakan, dan literasi akademik lintas disiplin.',
  });

  const learner = await ensureUser(userRepo, {
    fullName: 'Bagas Mahendra',
    email: 'peserta@cendekia.id',
    plainPassword: 'password123',
    role: USER_ROLES.LEARNER,
    phoneNumber: '081234567803',
    professionLabel: 'Mahasiswa & Staf Operasional',
    institutionName: 'Institut Teknologi & Manajemen',
    city: 'Surabaya',
    bio: 'Peserta pelatihan aktif lintas bidang.',
  });

  await mediator.send<unknown>({
    type: COURSE_COMMAND_TYPES.UPSERT_BANK_ACCOUNT,
    actorId: admin.id,
    actorRole: admin.role,
    bankName: 'Bank Central Asia (BCA)',
    accountNumber: '7420981145',
    accountHolderName: 'Raka Pratama',
  } satisfies UpsertCreatorBankAccountCommand);

  await mediator.send<unknown>({
    type: COURSE_COMMAND_TYPES.UPSERT_BANK_ACCOUNT,
    actorId: creator.id,
    actorRole: creator.role,
    bankName: 'Bank Mandiri',
    accountNumber: '1330028491024',
    accountHolderName: 'Larasati Wibowo',
  } satisfies UpsertCreatorBankAccountCommand);

  const sampleVideo = '/videos/sample-lesson.mp4';

  // 1. Course PAID (Berbayar dengan 2 materi Free Preview) — oleh Admin
  let archCourse = await courseRepo.findDetailBySlug(
    'arsitektur-modular-cqrs-ddd-untuk-aplikasi-web'
  );
  if (!archCourse) {
    archCourse = await mediator.send<CourseDetail>({
      type: COURSE_COMMAND_TYPES.CREATE_COURSE,
      actorId: admin.id,
      actorRole: admin.role,
      title: 'Arsitektur Modular, CQRS & DDD untuk Aplikasi Web',
      subtitle:
        'Rancang sistem web yang rapi, terpisah per layer, mudah diuji, dan siap berkembang tanpa kode yang kusut.',
      description:
        'Pelatihan video terstruktur ini membimbing Anda membangun arsitektur backend dan frontend modern dengan pemisahan layer Presentation, Mediator, Application, Domain, dan Repository Pattern. Cocok untuk mahasiswa informatika, dosen pengampu rekayasa perangkat lunak, hingga praktisi teknologi yang ingin menata ulang codebase produksi.',
      levelLabel: 'Menengah',
      thumbnailUrl: '/images/illustrations/course-engineering.jpg',
      pricingType: PRICING_TYPES.PAID,
      priceIdr: 149000,
      bankAccount: {
        bankName: 'Bank Central Asia (BCA)',
        accountNumber: '7420981145',
        accountHolderName: 'Raka Pratama',
      },
      isPublished: true,
    } satisfies CreateCourseCommand);

    const mod1 = await mediator.send<CourseModuleEntity>({
      type: COURSE_COMMAND_TYPES.ADD_MODULE,
      actorId: admin.id,
      actorRole: admin.role,
      courseId: archCourse.id,
      title: 'Modul 1: Fondasi Modularitas & Batas Layer',
    } satisfies AddCourseModuleCommand);

    const mod2 = await mediator.send<CourseModuleEntity>({
      type: COURSE_COMMAND_TYPES.ADD_MODULE,
      actorId: admin.id,
      actorRole: admin.role,
      courseId: archCourse.id,
      title: 'Modul 2: CQRS, Mediator DI & Repository Terpusat',
    } satisfies AddCourseModuleCommand);

    await mediator.send({
      type: COURSE_COMMAND_TYPES.ADD_LESSON,
      actorId: admin.id,
      actorRole: admin.role,
      courseId: archCourse.id,
      moduleId: mod1.id,
      title: 'Mengapa Kode Cepat Kusut Tanpa Batas Layer',
      summary:
        'Membedah anatomi proyek nyata dan mengenali pelanggaran batas antara routing, use case, dan query database.',
      videoUrl: sampleVideo,
      durationSeconds: 852,
      isFreePreview: true,
    } satisfies AddCourseLessonCommand);

    await mediator.send({
      type: COURSE_COMMAND_TYPES.ADD_LESSON,
      actorId: admin.id,
      actorRole: admin.role,
      courseId: archCourse.id,
      moduleId: mod1.id,
      title: 'Memetakan Bounded Context & Ubiquitous Language',
      summary:
        'Cara memecah fitur bisnis menjadi modul independen yang berbicara dengan istilah domain yang jelas.',
      videoUrl: sampleVideo,
      durationSeconds: 1115,
      isFreePreview: true,
    } satisfies AddCourseLessonCommand);

    await mediator.send({
      type: COURSE_COMMAND_TYPES.ADD_LESSON,
      actorId: admin.id,
      actorRole: admin.role,
      courseId: archCourse.id,
      moduleId: mod2.id,
      title: 'Implementasi Mediator untuk Pendaftaran DI & Dispatch',
      summary:
        'Menghubungkan Presentation endpoint ke Command dan Query Handler secara terisolasi.',
      videoUrl: sampleVideo,
      durationSeconds: 1448,
      isFreePreview: false,
    } satisfies AddCourseLessonCommand);

    await mediator.send({
      type: COURSE_COMMAND_TYPES.ADD_LESSON,
      actorId: admin.id,
      actorRole: admin.role,
      courseId: archCourse.id,
      moduleId: mod2.id,
      title: 'Sentralisasi Query SQL dengan Repository Pattern & Uji Unit',
      summary:
        'Menulis Repository terparameterisasi yang bersih dan menguji Domain/Application tanpa ketergantungan framework.',
      videoUrl: sampleVideo,
      durationSeconds: 1662,
      isFreePreview: false,
    } satisfies AddCourseLessonCommand);
  }

  // 2. Course PAID (Berbayar Penuh) — oleh Creator eksternal (menggunakan rekening Mandiri Creator)
  let dataCourse = await courseRepo.findDetailBySlug(
    'analisis-data-riset-publikasi-ilmiah-terapan'
  );
  if (!dataCourse) {
    dataCourse = await mediator.send<CourseDetail>({
      type: COURSE_COMMAND_TYPES.CREATE_COURSE,
      actorId: creator.id,
      actorRole: creator.role,
      title: 'Analisis Data & Riset Publikasi Ilmiah Terapan',
      subtitle:
        'Panduan sistematis merancang instrumen, membersihkan dataset, dan menyusun temuan riset yang dapat dipertanggungjawabkan.',
      description:
        'Disusun khusus untuk mahasiswa tingkat akhir, dosen peneliti, serta analis di lembaga publik maupun swasta. Setiap materi video disertai studi kasus pengolahan data nyata dari perumusan pertanyaan hingga penyajian tabel dan narasi metodologis yang tajam.',
      levelLabel: 'Semua Tingkat',
      thumbnailUrl: '/images/illustrations/course-data.jpg',
      pricingType: PRICING_TYPES.PAID,
      priceIdr: 95000,
      bankAccount: null, // Memakai rekening default Creator (Bank Mandiri)
      isPublished: true,
    } satisfies CreateCourseCommand);

    const mod1 = await mediator.send<CourseModuleEntity>({
      type: COURSE_COMMAND_TYPES.ADD_MODULE,
      actorId: creator.id,
      actorRole: creator.role,
      courseId: dataCourse.id,
      title: 'Modul 1: Desain Riset & Validitas Data',
    } satisfies AddCourseModuleCommand);

    const mod2 = await mediator.send<CourseModuleEntity>({
      type: COURSE_COMMAND_TYPES.ADD_MODULE,
      actorId: creator.id,
      actorRole: creator.role,
      courseId: dataCourse.id,
      title: 'Modul 2: Interpretasi Statistik & Pelaporan Hasil',
    } satisfies AddCourseModuleCommand);

    await mediator.send({
      type: COURSE_COMMAND_TYPES.ADD_LESSON,
      actorId: creator.id,
      actorRole: creator.role,
      courseId: dataCourse.id,
      moduleId: mod1.id,
      title: 'Menyusun Pertanyaan Riset yang Terukur',
      summary:
        'Menghindari bias konfirmasi dan menetapkan indikator variabel yang jelas sejak tahap perencanaan.',
      videoUrl: sampleVideo,
      durationSeconds: 978,
      isFreePreview: false,
    } satisfies AddCourseLessonCommand);

    await mediator.send({
      type: COURSE_COMMAND_TYPES.ADD_LESSON,
      actorId: creator.id,
      actorRole: creator.role,
      courseId: dataCourse.id,
      moduleId: mod1.id,
      title: 'Audit Kebersihan Dataset & Penanganan Nilai Hilang',
      summary:
        'Langkah praktis memeriksa anomali, duplikasi, dan pencatatan perubahan data secara transparan.',
      videoUrl: sampleVideo,
      durationSeconds: 1284,
      isFreePreview: false,
    } satisfies AddCourseLessonCommand);

    await mediator.send({
      type: COURSE_COMMAND_TYPES.ADD_LESSON,
      actorId: creator.id,
      actorRole: creator.role,
      courseId: dataCourse.id,
      moduleId: mod2.id,
      title: 'Menyajikan Temuan Kuantitatif Tanpa Menyesatkan Pembaca',
      summary:
        'Memilih ukuran ringkasan, skala grafik, dan bahasa interpretasi yang tepat untuk jurnal maupun laporan eksekutif.',
      videoUrl: sampleVideo,
      durationSeconds: 1345,
      isFreePreview: false,
    } satisfies AddCourseLessonCommand);
  }

  // 3. Course FREE (Gratis Penuh dengan Sertifikat) — oleh Admin
  let financeCourse = await courseRepo.findDetailBySlug(
    'literasi-keuangan-pribadi-perencanaan-karier-lintas-profesi'
  );
  if (!financeCourse) {
    financeCourse = await mediator.send<CourseDetail>({
      type: COURSE_COMMAND_TYPES.CREATE_COURSE,
      actorId: admin.id,
      actorRole: admin.role,
      title: 'Literasi Keuangan Pribadi & Perencanaan Karier Lintas Profesi',
      subtitle:
        'Pelatihan gratis terstruktur untuk mengelola arus kas, dana darurat, dan keputusan finansial di setiap fase hidup.',
      description:
        'Pelatihan terbuka untuk segala kalangan dan usia, mulai dari mahasiswa yang baru mengelola anggaran bulanan hingga profesional yang merencanakan tujuan jangka panjang. Seluruh modul video dapat diakses gratis dan peserta yang menuntaskan seluruh materi berhak mengunduh sertifikat resmi.',
      levelLabel: 'Pemula',
      thumbnailUrl: '/images/illustrations/course-finance.jpg',
      pricingType: PRICING_TYPES.FREE,
      priceIdr: 0,
      bankAccount: null,
      isPublished: true,
    } satisfies CreateCourseCommand);

    const mod1 = await mediator.send<CourseModuleEntity>({
      type: COURSE_COMMAND_TYPES.ADD_MODULE,
      actorId: admin.id,
      actorRole: admin.role,
      courseId: financeCourse.id,
      title: 'Modul 1: Peta Arus Kas & Dana Darurat',
    } satisfies AddCourseModuleCommand);

    await mediator.send({
      type: COURSE_COMMAND_TYPES.ADD_LESSON,
      actorId: admin.id,
      actorRole: admin.role,
      courseId: financeCourse.id,
      moduleId: mod1.id,
      title: 'Memetakan Pendapatan dan Pengeluaran Prioritas',
      summary:
        'Kerangka sederhana memisahkan kebutuhan inti, kewajiban, dan ruang tabungan tanpa rumus rumit.',
      videoUrl: sampleVideo,
      durationSeconds: 736,
      isFreePreview: true,
    } satisfies AddCourseLessonCommand);

    await mediator.send({
      type: COURSE_COMMAND_TYPES.ADD_LESSON,
      actorId: admin.id,
      actorRole: admin.role,
      courseId: financeCourse.id,
      moduleId: mod1.id,
      title: 'Menyusun Dana Darurat dan Target Jangka Menengah',
      summary:
        'Menghitung besaran cadangan aman sesuai kondisi lajang, mahasiswa, maupun keluarga.',
      videoUrl: sampleVideo,
      durationSeconds: 924,
      isFreePreview: true,
    } satisfies AddCourseLessonCommand);
  }

  // Reload details to ensure lesson IDs are populated
  const refreshedFinance = financeCourse
    ? await courseRepo.findDetailById(financeCourse.id)
    : null;
  const refreshedArch = archCourse
    ? await courseRepo.findDetailById(archCourse.id)
    : null;

  // Seed 1 completed FREE course with issued Certificate for learner
  if (refreshedFinance) {
    await mediator.send({
      type: ENROLLMENT_COMMAND_TYPES.ENROLL_OR_CREATE_ORDER,
      userId: learner.id,
      courseId: refreshedFinance.id,
    } satisfies EnrollOrCreateOrderCommand);

    const lessons = refreshedFinance.modules.flatMap((m) => m.lessons);
    for (const lesson of lessons) {
      await mediator.send({
        type: ENROLLMENT_COMMAND_TYPES.COMPLETE_LESSON,
        userId: learner.id,
        courseId: refreshedFinance.id,
        lessonId: lesson.id,
      } satisfies CompleteLessonCommand);
    }
  }

  // Seed 1 PENDING manual payment order + HTML invoice email log for Admin/Creator verification demo
  if (refreshedArch) {
    await mediator.send({
      type: ENROLLMENT_COMMAND_TYPES.ENROLL_OR_CREATE_ORDER,
      userId: learner.id,
      courseId: refreshedArch.id,
    } satisfies EnrollOrCreateOrderCommand);
  }

  console.log('Seed Cendekia berhasil dijalankan:');
  console.log('- Admin   : admin@cendekia.id / password123');
  console.log('- Creator : creator@cendekia.id / password123');
  console.log('- Peserta : peserta@cendekia.id / password123');
  await closeDatabasePool();
}

seed().catch((error) => {
  console.error('Seed gagal:', error);
  process.exit(1);
});
