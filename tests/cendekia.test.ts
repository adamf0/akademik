import 'dotenv/config';
import { describe, it, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import {
  abortVideoChunkUpload,
  saveVideoChunk,
} from '../src/shared/infrastructure/chunkedVideoStorage';
import {
  assertCanManageCourse,
  normalizeCoursePricing,
  resolveTransferBankAccount,
  type CourseDetail,
  type CourseLessonEntity,
  type CourseModuleEntity,
  type CourseSummary,
} from '../src/modules/course/domain/Course';
import {
  assertCanVerifyPaymentOrder,
  calculateProgressPercent,
  canWatchLesson,
  type CertificateEntity,
  type EmailLogEntity,
  type IEmailLogRepository,
  type IEnrollmentRepository,
  type LearnerCourseSummary,
  type PaginatedPaymentOrdersResult,
  type PaymentOrderEntity,
} from '../src/modules/enrollment/domain/Enrollment';
import {
  renderCreatorNewOrderEmailHtml,
  renderPaymentInvoiceEmailHtml,
  renderPaymentRejectedEmailHtml,
  renderPaymentVerifiedEmailHtml,
  type IMailerService,
  type PaymentStatusEmailData,
} from '../src/shared/infrastructure/mailer';
import {
  createSessionToken,
  verifySessionToken,
} from '../src/shared/infrastructure/security';
import {
  buildPaginationPages,
  combineDurationSeconds,
  formatDurationSeconds,
  formatFileSize,
  formatRupiah,
  formatRupiahInput,
  formatUploadSpeed,
  parseGoogleDriveFileId,
  parseGoogleDrivePreviewMetadata,
  parseIso8601DurationSeconds,
  parseMp4DurationSeconds,
  parseRupiahInput,
  parseVimeoVideoId,
  parseYouTubeVideoId,
  parseYouTubeWatchMetadata,
  resolvePlayableVideo,
  slugifyText,
  splitDurationSeconds,
} from '../src/shared/utils/formatters';
import {
  DEFAULT_COURSE_THUMBNAIL,
  EMAIL_DELIVERY_STATUSES,
  INDONESIAN_BANKS,
  PAYMENT_STATUSES,
  PRICING_TYPES,
  USER_ROLES,
} from '../src/shared/constants/platform';
import { getMediator } from '../src/mediator/bootstrap';
import { closeDatabasePool, getDatabasePool } from '../src/shared/infrastructure/db';
import {
  isCreatorPersonalInfoComplete,
  needsCreatorOnboarding,
} from '../src/modules/auth/domain/User';
import {
  AUTH_COMMAND_TYPES,
  type AuthSessionResult,
  type RegisterUserCommand,
  type UpdateUserProfileCommand,
} from '../src/modules/auth/application/AuthCommands';
import {
  COURSE_COMMAND_TYPES,
  type AddCourseLessonCommand,
  type AddCourseModuleCommand,
  type AddCreatorBankAccountCommand,
  type CreateCourseCommand,
  type DeleteCourseCommand,
  type DeleteCreatorBankAccountCommand,
  type ToggleLessonPreviewCommand,
  type UpdateCourseCommand,
  type UpsertCreatorBankAccountCommand,
} from '../src/modules/course/application/CourseCommands';
import {
  COURSE_QUERY_TYPES,
  type ListCreatorBankAccountsQuery,
  type ListManageableCoursesQuery,
  type ListPublishedCoursesQuery,
} from '../src/modules/course/application/CourseQueries';
import type { CreatorBankAccountEntity } from '../src/modules/course/domain/Course';
import {
  ENROLLMENT_COMMAND_TYPES,
  RejectPaymentOrderHandler,
  VerifyPaymentOrderHandler,
  type CompleteLessonCommand,
  type CompleteLessonResult,
  type EnrollOrCreateOrderCommand,
  type EnrollOrCreateOrderResult,
  type RejectPaymentOrderCommand,
  type RejectPaymentOrderResult,
  type VerifyPaymentOrderCommand,
  type VerifyPaymentOrderResult,
} from '../src/modules/enrollment/application/EnrollmentCommands';
import {
  ENROLLMENT_QUERY_TYPES,
  type ClassroomStateResult,
  type GetCertificateByCodeQuery,
  type GetClassroomStateQuery,
  type GetEmailLogByOrderQuery,
  type ListLearnerDashboardQuery,
  type ListPaymentOrdersQuery,
} from '../src/modules/enrollment/application/EnrollmentQueries';

describe('Domain Rules — Course & Pricing', () => {
  it('resolves course bank override before falling back to creator default bank', () => {
    const defaultBank = {
      bankName: 'Bank Mandiri',
      accountNumber: '111222333',
      accountHolderName: 'Creator Default',
    };
    const courseBank = {
      bankName: 'Bank BCA',
      accountNumber: '999888777',
      accountHolderName: 'Kursus Khusus',
    };

    assert.deepEqual(resolveTransferBankAccount(courseBank, defaultBank), courseBank);
    assert.deepEqual(resolveTransferBankAccount(null, defaultBank), defaultBank);
    assert.equal(resolveTransferBankAccount(null, null), null);
  });

  it('rejects paid courses without transfer bank configuration', () => {
    assert.throws(
      () => normalizeCoursePricing(PRICING_TYPES.PAID, 99000, null),
      /rekening bank tujuan transfer wajib diisi/i
    );
    assert.equal(normalizeCoursePricing(PRICING_TYPES.FREE, 50000, null), 0);
  });

  it('enforces strict course management ownership for creator and admin', () => {
    assert.doesNotThrow(() => assertCanManageCourse(10, USER_ROLES.CREATOR, 10));
    assert.doesNotThrow(() => assertCanManageCourse(1, USER_ROLES.ADMIN, 1));
    assert.throws(() => assertCanManageCourse(1, USER_ROLES.ADMIN, 10));
    assert.throws(() => assertCanManageCourse(11, USER_ROLES.CREATOR, 10));
    assert.throws(() => assertCanManageCourse(10, USER_ROLES.LEARNER, 10));
  });

  it('detects Creator 2-step onboarding completion state accurately', () => {
    const newCreator = {
      id: 99,
      fullName: 'Creator Baru',
      email: 'baru@cendekia.id',
      role: USER_ROLES.CREATOR,
      phoneNumber: null,
      professionLabel: null,
      institutionName: null,
      city: null,
      bio: null,
      profileCompleted: false,
      createdAt: new Date(),
    };
    assert.equal(isCreatorPersonalInfoComplete(newCreator), false);
    assert.equal(needsCreatorOnboarding(newCreator, 0), true);

    const step1DoneCreator = {
      ...newCreator,
      phoneNumber: '081234567890',
      professionLabel: 'Dosen Informatika',
      city: 'Bandung',
      bio: 'Mengajar rekayasa perangkat lunak modern selama 8 tahun.',
      profileCompleted: true,
    };
    assert.equal(isCreatorPersonalInfoComplete(step1DoneCreator), true);
    assert.equal(needsCreatorOnboarding(step1DoneCreator, 0), true);
    assert.equal(needsCreatorOnboarding(step1DoneCreator, 1), false);
    assert.equal(
      needsCreatorOnboarding({ ...newCreator, role: USER_ROLES.LEARNER }, 0),
      false
    );
  });
});

describe('Domain Rules — Video Access & Payment Verification', () => {
  it('grants free preview lessons on PAID courses but locks non-preview paid lessons', () => {
    assert.equal(
      canWatchLesson({
        pricingType: PRICING_TYPES.PAID,
        isFreePreview: true,
        isEnrolled: false,
        isOwnerOrAdmin: false,
      }),
      true
    );
    assert.equal(
      canWatchLesson({
        pricingType: PRICING_TYPES.PAID,
        isFreePreview: false,
        isEnrolled: false,
        isOwnerOrAdmin: false,
      }),
      false
    );
    assert.equal(
      canWatchLesson({
        pricingType: PRICING_TYPES.PAID,
        isFreePreview: false,
        isEnrolled: true,
        isOwnerOrAdmin: false,
      }),
      true
    );
  });

  it('allows only the course owner (creator or admin) to verify manual payments', () => {
    assert.doesNotThrow(() => assertCanVerifyPaymentOrder(5, USER_ROLES.CREATOR, 5));
    assert.doesNotThrow(() => assertCanVerifyPaymentOrder(1, USER_ROLES.ADMIN, 1));
    assert.throws(() => assertCanVerifyPaymentOrder(1, USER_ROLES.ADMIN, 5));
    assert.throws(() => assertCanVerifyPaymentOrder(6, USER_ROLES.CREATOR, 5));
  });

  it('calculates bounded progress percentages accurately', () => {
    assert.equal(calculateProgressPercent(0, 0), 0);
    assert.equal(calculateProgressPercent(1, 4), 25);
    assert.equal(calculateProgressPercent(4, 4), 100);
  });
});

describe('Reusable Utilities, Security & HTML Invoice Email', () => {
  it('formats rupiah, durations, and slugs cleanly', () => {
    assert.equal(formatRupiah(0), 'Gratis');
    assert.match(formatRupiah(149000), /149\.000/);
    assert.equal(formatRupiahInput(95000), '95.000');
    assert.equal(formatRupiahInput(1250000), '1.250.000');
    assert.equal(formatRupiahInput(0), '');
    assert.equal(parseRupiahInput('Rp 149.000'), 149000);
    assert.equal(parseRupiahInput('95.000abc'), 95000);
    assert.equal(parseRupiahInput(''), 0);
    assert.equal(formatDurationSeconds(4210), '1 jam 10 menit 10 detik');
    assert.equal(formatDurationSeconds(610), '10 menit 10 detik');
    assert.equal(formatDurationSeconds(45), '45 detik');
    assert.equal(formatDurationSeconds(3600), '1 jam');
    assert.equal(formatDurationSeconds(0), '0 detik');
    assert.deepEqual(splitDurationSeconds(4210), { hours: 1, minutes: 10, seconds: 10 });
    assert.equal(combineDurationSeconds(1, 10, 10), 4210);
    assert.equal(parseIso8601DurationSeconds('PT1H10M10S'), 4210);
    assert.equal(parseYouTubeVideoId('https://www.youtube.com/watch?v=dQw4w9WgXcQ'), 'dQw4w9WgXcQ');
    assert.equal(parseYouTubeVideoId('https://youtu.be/dQw4w9WgXcQ?t=12'), 'dQw4w9WgXcQ');
    assert.equal(parseYouTubeVideoId('https://youtube.com/shorts/dQw4w9WgXcQ'), 'dQw4w9WgXcQ');
    assert.equal(parseYouTubeVideoId('https://example.com/video.mp4'), null);
    assert.equal(parseVimeoVideoId('https://vimeo.com/76979871'), '76979871');
    assert.deepEqual(resolvePlayableVideo('https://youtu.be/dQw4w9WgXcQ'), {
      kind: 'embed',
      url: 'https://www.youtube.com/embed/dQw4w9WgXcQ',
      provider: 'youtube',
    });
    assert.match(formatFileSize(1572864), /1,5 MB/);
    assert.match(formatUploadSpeed(2621440), /2,5 MB\/dtk/);
    assert.deepEqual(buildPaginationPages(1, 1), [1]);
    assert.deepEqual(buildPaginationPages(2, 4), [1, 2, 3, 4]);
    assert.deepEqual(buildPaginationPages(4, 8), [1, 'ellipsis', 3, 4, 5, 'ellipsis', 8]);
    assert.ok(INDONESIAN_BANKS.length >= 90);
    assert.equal(new Set(INDONESIAN_BANKS).size, INDONESIAN_BANKS.length);
    assert.ok(INDONESIAN_BANKS.every((name) => name.length <= 100));
    assert.ok(INDONESIAN_BANKS.includes('SeaBank Indonesia'));
    assert.ok(INDONESIAN_BANKS.includes('Bank Jateng (BPD Jawa Tengah)'));
    assert.equal(slugifyText('Arsitektur Modular & CQRS!'), 'arsitektur-modular-cqrs');
  });

  it('classifies YouTube watch metadata for public, unlisted, private, embed-disabled, and unavailable videos', () => {
    const unlistedHtml =
      '{"playabilityStatus":{"status":"OK","playableInEmbed":true},"videoDetails":{"lengthSeconds":"852"},"microformat":{"playerMicroformatRenderer":{"isUnlisted":true}}}';
    const unlisted = parseYouTubeWatchMetadata(unlistedHtml);
    assert.equal(unlisted.availability, 'ok');
    assert.equal(unlisted.isUnlisted, true);
    assert.equal(unlisted.durationSeconds, 852);
    assert.equal(unlisted.warningMessage, null);

    const privateHtml =
      '{"playabilityStatus":{"status":"LOGIN_REQUIRED","reason":"Private video","messages":["This is a private video. Please sign in to verify that you may see it."]}}';
    const priv = parseYouTubeWatchMetadata(privateHtml);
    assert.equal(priv.availability, 'private');
    assert.equal(priv.durationSeconds, null);
    assert.match(priv.warningMessage ?? '', /Pribadi \(Private\)/i);

    const noEmbedHtml =
      '{"playabilityStatus":{"status":"OK","playableInEmbed":false},"videoDetails":{"lengthSeconds":"300"}}';
    const noEmbed = parseYouTubeWatchMetadata(noEmbedHtml);
    assert.equal(noEmbed.availability, 'embed_disabled');
    assert.equal(noEmbed.durationSeconds, 300);
    assert.match(noEmbed.warningMessage ?? '', /Penyematan \(embed\)/i);

    const unavailableHtml =
      '{"playabilityStatus":{"status":"ERROR","reason":"Video unavailable"}}';
    const unavail = parseYouTubeWatchMetadata(unavailableHtml);
    assert.equal(unavail.availability, 'unavailable');
    assert.equal(unavail.durationSeconds, null);
    assert.ok(unavail.warningMessage);
  });

  it('parses Google Drive video links, classifies preview availability, and reads MP4 mvhd duration', () => {
    const driveId = '1-Niy3dlYnPWLYc9hDjJYKiWOW8WpG86Q';
    assert.equal(
      parseGoogleDriveFileId(`https://drive.google.com/file/d/${driveId}/view?usp=sharing`),
      driveId
    );
    assert.equal(
      parseGoogleDriveFileId(`https://drive.google.com/file/u/0/d/${driveId}/preview`),
      driveId
    );
    assert.equal(
      parseGoogleDriveFileId(`https://drive.google.com/open?id=${driveId}`),
      driveId
    );
    assert.equal(
      parseGoogleDriveFileId(`https://drive.usercontent.google.com/download?id=${driveId}&export=download`),
      driveId
    );
    assert.equal(parseGoogleDriveFileId('https://example.com/file/d/short/view'), null);

    assert.deepEqual(
      resolvePlayableVideo(`https://drive.google.com/file/d/${driveId}/view?usp=drive_link`),
      {
        kind: 'embed',
        url: `https://drive.google.com/file/d/${driveId}/preview`,
        provider: 'google-drive',
      }
    );

    const okDrive = parseGoogleDrivePreviewMetadata(
      '{"docs-dm":"video/mp4"} itemJson: [null,"demo.mp4"]',
      `https://drive.google.com/file/d/${driveId}/preview`,
      200
    );
    assert.equal(okDrive.availability, 'ok');
    assert.equal(okDrive.warningMessage, null);

    const restrictedDrive = parseGoogleDrivePreviewMetadata(
      '<html>Sign in</html>',
      'https://accounts.google.com/v3/signin/identifier',
      200
    );
    assert.equal(restrictedDrive.availability, 'restricted');
    assert.match(restrictedDrive.warningMessage ?? '', /dibatasi \(Restricted\)/i);

    const notVideoDrive = parseGoogleDrivePreviewMetadata(
      '{"docs-dm":"application/pdf"} itemJson: [null,"modul.pdf"]',
      `https://drive.google.com/file/d/${driveId}/preview`,
      200
    );
    assert.equal(notVideoDrive.availability, 'not_video');

    const missingDrive = parseGoogleDrivePreviewMetadata(
      '',
      `https://drive.google.com/file/d/${driveId}/preview`,
      404
    );
    assert.equal(missingDrive.availability, 'unavailable');

    // Synthetic ISO BMFF mvhd v0 box (size=108, timescale=1000, duration=43334 => 43s)
    const v0 = new Uint8Array(120);
    const v0View = new DataView(v0.buffer);
    v0View.setUint32(4, 108, false);
    v0.set([0x6d, 0x76, 0x68, 0x64], 8); // 'mvhd'
    v0[12] = 0; // version 0
    v0View.setUint32(24, 1000, false); // timescale
    v0View.setUint32(28, 43334, false); // duration
    assert.equal(parseMp4DurationSeconds(v0), 43);

    // Synthetic ISO BMFF mvhd v1 box (size=120, timescale=600, duration=72000 => 120s)
    const v1 = new Uint8Array(132);
    const v1View = new DataView(v1.buffer);
    v1View.setUint32(4, 120, false);
    v1.set([0x6d, 0x76, 0x68, 0x64], 8); // 'mvhd'
    v1[12] = 1; // version 1
    v1View.setUint32(32, 600, false); // timescale
    v1View.setUint32(36, 0, false); // duration high 32
    v1View.setUint32(40, 72000, false); // duration low 32
    assert.equal(parseMp4DurationSeconds(v1), 120);

    assert.equal(parseMp4DurationSeconds(new Uint8Array(64)), null);
  });

  it('assembles multi-chunk video uploads byte-identically and cleans temp chunks', async () => {
    const tmpRoot = await fs.mkdtemp(path.join(os.tmpdir(), 'cendekia-chunk-test-'));
    try {
      const part0 = Buffer.from('00000018ftypmp42chunk-zero-');
      const part1 = Buffer.from('chunk-one-middle-payload-');
      const part2 = Buffer.from('chunk-two-final-bytes');
      const fullPayload = Buffer.concat([part0, part1, part2]);
      const uploadId = `test_chunk_${Date.now()}`;

      const res0 = await saveVideoChunk({
        userId: 7,
        uploadId,
        fileName: 'materi-uji.mp4',
        chunkIndex: 0,
        totalChunks: 3,
        totalSize: fullPayload.byteLength,
        chunkBuffer: part0,
        uploadsRootDir: tmpRoot,
      });
      assert.equal(res0.completed, false);

      const res1 = await saveVideoChunk({
        userId: 7,
        uploadId,
        fileName: 'materi-uji.mp4',
        chunkIndex: 1,
        totalChunks: 3,
        totalSize: fullPayload.byteLength,
        chunkBuffer: part1,
        uploadsRootDir: tmpRoot,
      });
      assert.equal(res1.completed, false);

      const res2 = await saveVideoChunk({
        userId: 7,
        uploadId,
        fileName: 'materi-uji.mp4',
        chunkIndex: 2,
        totalChunks: 3,
        totalSize: fullPayload.byteLength,
        chunkBuffer: part2,
        uploadsRootDir: tmpRoot,
      });
      assert.equal(res2.completed, true);
      assert.ok(res2.videoUrl.startsWith('/uploads/videos/lesson-'));
      assert.equal(res2.sizeBytes, fullPayload.byteLength);

      const savedFileName = path.basename(res2.videoUrl);
      const assembled = await fs.readFile(path.join(tmpRoot, 'videos', savedFileName));
      assert.deepEqual(assembled, fullPayload);

      // Temp directory for uploadId must have been cleaned up
      const tempDir = path.join(tmpRoot, 'tmp', `u7-${uploadId}`);
      await assert.rejects(() => fs.stat(tempDir));

      // Reject path traversal uploadId and unsupported extension
      await assert.rejects(
        () =>
          saveVideoChunk({
            userId: 7,
            uploadId: '../escape',
            fileName: 'x.mp4',
            chunkIndex: 0,
            totalChunks: 1,
            totalSize: 10,
            chunkBuffer: Buffer.from('1234567890'),
            uploadsRootDir: tmpRoot,
          }),
        /tidak valid/i
      );

      // Verify abort cleanup removes temp dir
      const abortId = `abort_test_${Date.now()}`;
      await saveVideoChunk({
        userId: 7,
        uploadId: abortId,
        fileName: 'batal.webm',
        chunkIndex: 0,
        totalChunks: 2,
        totalSize: 20,
        chunkBuffer: Buffer.from('0123456789'),
        uploadsRootDir: tmpRoot,
      });
      await abortVideoChunkUpload(7, abortId, tmpRoot);
      await assert.rejects(() => fs.stat(path.join(tmpRoot, 'tmp', `u7-${abortId}`)));
    } finally {
      await fs.rm(tmpRoot, { recursive: true, force: true });
    }
  });

  it('creates and verifies HMAC-signed session tokens and rejects tampering', () => {
    const token = createSessionToken({
      userId: 42,
      email: 'uji@cendekia.id',
      fullName: 'Penguji',
      role: USER_ROLES.CREATOR,
    });
    const decoded = verifySessionToken(token);
    assert.equal(decoded?.userId, 42);
    assert.equal(decoded?.role, USER_ROLES.CREATOR);
    assert.equal(verifySessionToken(`${token}tampered`), null);
  });

  it('renders professional HTML invoice email with escaped values and exact bank transfer details', () => {
    const html = renderPaymentInvoiceEmailHtml({
      orderCode: 'CDK-20261211-TEST',
      buyerName: 'Siti <script>alert(1)</script>',
      buyerEmail: 'siti@example.com',
      courseTitle: 'Desain Sistem Modular',
      courseSlug: 'desain-sistem-modular',
      creatorName: 'Dr. Larasati',
      amountIdr: 125000,
      bankName: 'Bank Syariah Indonesia (BSI)',
      bankAccountNumber: '7190028831',
      bankAccountHolder: 'Larasati Wibowo',
      createdAt: new Date('2026-12-11T09:00:00Z'),
    });

    assert.ok(html.includes('CDK-20261211-TEST'));
    assert.ok(html.includes('Bank Syariah Indonesia (BSI)'));
    assert.ok(html.includes('7190028831'));
    assert.ok(html.includes('Larasati Wibowo'));
    assert.ok(html.includes('Desain Sistem Modular'));
    assert.ok(!html.includes('<script>alert(1)</script>'));
    assert.ok(html.includes('&lt;script&gt;alert(1)&lt;/script&gt;'));
  });

  it('renders escaped HTML emails for verified (ACC) and rejected (Cancel) payment orders', () => {
    const baseData: PaymentStatusEmailData = {
      orderCode: 'CDK-20261214-751D',
      buyerName: 'Adam <img src=x>',
      buyerEmail: 'adam@example.com',
      courseTitle: 'Analisis Data & Riset',
      courseSlug: 'analisis-data-riset',
      creatorName: 'Dr. Larasati Wibowo',
      amountIdr: 95000,
      bankName: 'Bank Mandiri',
      bankAccountNumber: '1330028491024',
      bankAccountHolder: 'Larasati Wibowo',
      verificationNote: 'Catatan <script>bad()</script> verifikasi.',
      processedAt: new Date('2026-12-14T13:55:00Z'),
    };

    const verifiedHtml = renderPaymentVerifiedEmailHtml(baseData);
    assert.ok(verifiedHtml.includes('SUDAH DIBAYAR (ACC)'));
    assert.ok(verifiedHtml.includes('CDK-20261214-751D'));
    assert.ok(verifiedHtml.includes('/belajar/analisis-data-riset'));
    assert.ok(verifiedHtml.includes('Mulai Belajar Sekarang'));
    assert.ok(!verifiedHtml.includes('<script>bad()</script>'));
    assert.ok(verifiedHtml.includes('&lt;img src=x&gt;'));

    const rejectedHtml = renderPaymentRejectedEmailHtml(baseData);
    assert.ok(rejectedHtml.includes('DIBATALKAN / DITOLAK'));
    assert.ok(rejectedHtml.includes('CDK-20261214-751D'));
    assert.ok(rejectedHtml.includes('/pelatihan/analisis-data-riset'));
    assert.ok(rejectedHtml.includes('Catatan &lt;script&gt;bad()&lt;/script&gt; verifikasi.'));

    const creatorHtml = renderCreatorNewOrderEmailHtml({
      orderCode: 'CDK-20261214-751D',
      creatorName: 'Dr. Larasati <svg>',
      creatorEmail: 'larasati@example.com',
      buyerName: 'Adam Furqon',
      buyerEmail: 'adam@example.com',
      courseTitle: 'Analisis Data & Riset',
      amountIdr: 95000,
      bankName: 'Bank Mandiri',
      bankAccountNumber: '1330028491024',
      bankAccountHolder: 'Larasati Wibowo',
      createdAt: new Date('2026-12-14T13:55:00Z'),
    });
    assert.ok(creatorHtml.includes('MENUNGGU VERIFIKASI TRANSFER'));
    assert.ok(creatorHtml.includes('CDK-20261214-751D'));
    assert.ok(creatorHtml.includes('adam@example.com'));
    assert.ok(creatorHtml.includes('1330028491024'));
    assert.ok(creatorHtml.includes('/studio'));
    assert.ok(!creatorHtml.includes('<svg>'));
    assert.ok(creatorHtml.includes('&lt;svg&gt;'));
  });

  it('dispatches mailer notifications and persists email logs when verifying or rejecting an order', async () => {
    const baseOrder: PaymentOrderEntity = {
      id: 77,
      orderCode: 'CDK-20261214-MOCK',
      userId: 12,
      courseId: 5,
      courseTitle: 'Pelatihan Uji Mailer',
      courseSlug: 'pelatihan-uji-mailer',
      creatorId: 3,
      creatorName: 'Creator Mock',
      amountIdr: 95000,
      bankName: 'Bank Mandiri',
      bankAccountNumber: '1330028491024',
      bankAccountHolder: 'Creator Mock',
      buyerName: 'Peserta Mock',
      buyerEmail: 'peserta@example.com',
      status: PAYMENT_STATUSES.PENDING,
      expiresAt: null,
      verificationNote: null,
      verifiedBy: null,
      verifiedAt: null,
      createdAt: new Date(),
      latestEmailLogId: null,
      latestEmailDeliveryStatus: null,
    };

    let currentOrder: PaymentOrderEntity = { ...baseOrder };
    const sentEvents: Array<{ kind: 'verified' | 'rejected'; to: string; note: string }> = [];
    const savedLogs: EmailLogEntity[] = [];

    const repoStub = {
      findPaymentOrderById: async () => currentOrder,
      updatePaymentOrderStatus: async (input: {
        orderId: number;
        status: PaymentOrderEntity['status'];
        verifiedBy: number;
        verificationNote: string | null;
      }) => {
        currentOrder = {
          ...currentOrder,
          status: input.status,
          verifiedBy: input.verifiedBy,
          verifiedAt: new Date(),
          verificationNote: input.verificationNote,
        };
        return currentOrder;
      },
      createEnrollment: async () => ({
        id: 1,
        userId: baseOrder.userId,
        courseId: baseOrder.courseId,
        paymentOrderId: baseOrder.id,
        accessType: 'PAID_VERIFIED' as const,
        enrolledAt: new Date(),
        completedAt: null,
      }),
    } as unknown as IEnrollmentRepository;

    const emailRepoStub = {
      create: async (input: Parameters<IEmailLogRepository['create']>[0]) => {
        const log: EmailLogEntity = {
          id: savedLogs.length + 1,
          ...input,
          createdAt: new Date(),
        };
        savedLogs.push(log);
        return log;
      },
    } as unknown as IEmailLogRepository;

    const mailerStub: IMailerService = {
      sendPaymentInvoiceEmail: async () => {
        throw new Error('unexpected invoice call');
      },
      sendCreatorNewOrderEmail: async () => {
        throw new Error('unexpected creator new-order call');
      },
      sendPaymentVerifiedEmail: async (data) => {
        sentEvents.push({ kind: 'verified', to: data.buyerEmail, note: data.verificationNote });
        return {
          subject: `Verified ${data.orderCode}`,
          htmlBody: renderPaymentVerifiedEmailHtml(data),
          deliveryStatus: EMAIL_DELIVERY_STATUSES.SENT,
          errorMessage: null,
        };
      },
      sendPaymentRejectedEmail: async (data) => {
        sentEvents.push({ kind: 'rejected', to: data.buyerEmail, note: data.verificationNote });
        return {
          subject: `Rejected ${data.orderCode}`,
          htmlBody: renderPaymentRejectedEmailHtml(data),
          deliveryStatus: EMAIL_DELIVERY_STATUSES.SENT,
          errorMessage: null,
        };
      },
    };

    const verifyHandler = new VerifyPaymentOrderHandler(repoStub, emailRepoStub, mailerStub);
    const verified = await verifyHandler.handle({
      type: ENROLLMENT_COMMAND_TYPES.VERIFY_PAYMENT_ORDER,
      actorId: 3,
      actorRole: USER_ROLES.CREATOR,
      orderId: baseOrder.id,
      verificationNote: 'Mutasi cocok',
    });
    assert.equal(verified.emailLog.deliveryStatus, EMAIL_DELIVERY_STATUSES.SENT);
    assert.equal(verified.order.latestEmailDeliveryStatus, EMAIL_DELIVERY_STATUSES.SENT);
    assert.deepEqual(sentEvents[0], {
      kind: 'verified',
      to: 'peserta@example.com',
      note: 'Mutasi cocok',
    });

    // Reset to PENDING and test rejection email dispatch
    currentOrder = { ...baseOrder };
    const rejectHandler = new RejectPaymentOrderHandler(repoStub, emailRepoStub, mailerStub);
    const rejected = await rejectHandler.handle({
      type: ENROLLMENT_COMMAND_TYPES.REJECT_PAYMENT_ORDER,
      actorId: 3,
      actorRole: USER_ROLES.CREATOR,
      orderId: baseOrder.id,
      verificationNote: 'Dana belum masuk',
    });
    assert.equal(rejected.emailLog.deliveryStatus, EMAIL_DELIVERY_STATUSES.SENT);
    assert.equal(rejected.order.latestEmailDeliveryStatus, EMAIL_DELIVERY_STATUSES.SENT);
    assert.deepEqual(sentEvents[1], {
      kind: 'rejected',
      to: 'peserta@example.com',
      note: 'Dana belum masuk',
    });
    assert.equal(savedLogs.length, 2);
  });
});

describe('Integration — Mediator CQRS End-to-End Flow with MariaDB', () => {
  const createdUserIds: number[] = [];

  after(async () => {
    if (createdUserIds.length > 0) {
      const db = getDatabasePool();
      await db.query(
        `DELETE FROM users WHERE id IN (${createdUserIds.map(() => '?').join(',')})`,
        createdUserIds
      );
    }
    await closeDatabasePool();
  });

  it('runs complete Creator -> Course -> Paid Checkout -> HTML Email -> Manual Verify -> Complete -> Certificate flow', async () => {
    const mediator = getMediator();
    const stamp = Date.now();

    // 1. Self-register new Creator (immediately active)
    const creatorReg = await mediator.send<AuthSessionResult>({
      type: AUTH_COMMAND_TYPES.REGISTER_USER,
      fullName: 'Creator Uji Integrasi',
      email: `creator-test-${stamp}@cendekia.test`,
      password: 'password123',
      registerAsCreator: true,
      professionLabel: 'Dosen Sistem Informasi',
    } satisfies RegisterUserCommand);
    createdUserIds.push(creatorReg.user.id);
    assert.equal(creatorReg.user.role, USER_ROLES.CREATOR);
    assert.equal(creatorReg.user.profileCompleted, false);

    // 1b. Creator onboarding Step 1 rejects incomplete personal profile and accepts complete info
    await assert.rejects(
      () =>
        mediator.send({
          type: AUTH_COMMAND_TYPES.UPDATE_PROFILE,
          userId: creatorReg.user.id,
          fullName: creatorReg.user.fullName,
          phoneNumber: '',
          professionLabel: 'Dosen',
          city: '',
          bio: 'Singkat',
        } satisfies UpdateUserProfileCommand),
      /Sebagai Creator, mohon lengkapi/i
    );

    const completedCreatorProfile = await mediator.send<AuthSessionResult>({
      type: AUTH_COMMAND_TYPES.UPDATE_PROFILE,
      userId: creatorReg.user.id,
      fullName: 'Creator Uji Integrasi',
      phoneNumber: '081298765432',
      professionLabel: 'Dosen Sistem Informasi',
      institutionName: 'Institut Riset Nusantara',
      city: 'Bandung',
      bio: 'Pengajar sistem informasi dan arsitektur aplikasi web terstruktur.',
    } satisfies UpdateUserProfileCommand);
    assert.equal(completedCreatorProfile.user.profileCompleted, true);
    assert.equal(completedCreatorProfile.user.phoneNumber, '081298765432');
    assert.equal(completedCreatorProfile.user.city, 'Bandung');

    // 2. Register new Learner + verify optional profile update succeeds even with empty optional fields
    const learnerReg = await mediator.send<AuthSessionResult>({
      type: AUTH_COMMAND_TYPES.REGISTER_USER,
      fullName: 'Peserta Uji Integrasi',
      email: `learner-test-${stamp}@cendekia.test`,
      password: 'password123',
      registerAsCreator: false,
      professionLabel: 'Mahasiswa',
    } satisfies RegisterUserCommand);
    createdUserIds.push(learnerReg.user.id);
    assert.equal(learnerReg.user.profileCompleted, false);

    const updatedLearnerProfile = await mediator.send<AuthSessionResult>({
      type: AUTH_COMMAND_TYPES.UPDATE_PROFILE,
      userId: learnerReg.user.id,
      fullName: 'Peserta Uji Integrasi',
      phoneNumber: null,
      professionLabel: 'Mahasiswa',
      institutionName: null,
      city: 'Semarang',
      bio: null,
    } satisfies UpdateUserProfileCommand);
    assert.equal(updatedLearnerProfile.user.profileCompleted, true);
    assert.equal(updatedLearnerProfile.user.city, 'Semarang');

    // 3. Configure multiple Creator bank transfer destinations (BNI primary + BSI secondary)
    await mediator.send({
      type: COURSE_COMMAND_TYPES.UPSERT_BANK_ACCOUNT,
      actorId: creatorReg.user.id,
      actorRole: creatorReg.user.role,
      bankName: 'Bank Negara Indonesia (BNI)',
      accountNumber: '0827364519',
      accountHolderName: 'Creator Uji Integrasi',
    } satisfies UpsertCreatorBankAccountCommand);

    const secondBank = await mediator.send<CreatorBankAccountEntity>({
      type: COURSE_COMMAND_TYPES.ADD_BANK_ACCOUNT,
      actorId: creatorReg.user.id,
      actorRole: creatorReg.user.role,
      bankName: 'Bank Syariah Indonesia (BSI)',
      accountNumber: '7190028831',
      accountHolderName: 'Creator Uji Integrasi',
      isPrimary: false,
    } satisfies AddCreatorBankAccountCommand);

    const listedBanks = await mediator.query<CreatorBankAccountEntity[]>({
      type: COURSE_QUERY_TYPES.LIST_BANK_ACCOUNTS,
      userId: creatorReg.user.id,
    } satisfies ListCreatorBankAccountsQuery);
    assert.equal(listedBanks.length, 2);
    assert.equal(listedBanks[0].accountNumber, '0827364519');
    assert.equal(listedBanks[1].accountNumber, '7190028831');

    // 4. Create PAID course + 1 module + 2 lessons (toggle Free Preview per lesson)
    const course = await mediator.send<CourseDetail>({
      type: COURSE_COMMAND_TYPES.CREATE_COURSE,
      actorId: creatorReg.user.id,
      actorRole: creatorReg.user.role,
      title: `Pelatihan Uji CQRS ${stamp}`,
      subtitle: 'Ringkasan pelatihan uji integrasi penuh dari checkout hingga sertifikat.',
      description: 'Deskripsi lengkap pengujian integrasi untuk arsitektur Modular CQRS DDD Repository.',
      levelLabel: 'Semua Tingkat',
      pricingType: PRICING_TYPES.PAID,
      priceIdr: 85000,
    } satisfies CreateCourseCommand);

    // 4b. Verify existing course can be edited via UpdateCourseCommand & empty thumbnail falls back to app default
    const editedCourse = await mediator.send<CourseDetail>({
      type: COURSE_COMMAND_TYPES.UPDATE_COURSE,
      actorId: creatorReg.user.id,
      actorRole: creatorReg.user.role,
      courseId: course.id,
      title: `Pelatihan Uji CQRS Revisi ${stamp}`,
      subtitle: course.subtitle,
      description: course.description,
      levelLabel: 'Menengah',
      thumbnailUrl: '',
      pricingType: PRICING_TYPES.PAID,
      priceIdr: 95000,
      bankAccount: null,
      isPublished: true,
    } satisfies UpdateCourseCommand);
    assert.equal(editedCourse.title, `Pelatihan Uji CQRS Revisi ${stamp}`);
    assert.equal(editedCourse.priceIdr, 95000);
    assert.equal(editedCourse.levelLabel, 'Menengah');
    assert.equal(editedCourse.thumbnailUrl, DEFAULT_COURSE_THUMBNAIL);

    const mod = await mediator.send<CourseModuleEntity>({
      type: COURSE_COMMAND_TYPES.ADD_MODULE,
      actorId: creatorReg.user.id,
      actorRole: creatorReg.user.role,
      courseId: course.id,
      title: 'Modul Inti',
    } satisfies AddCourseModuleCommand);

    const l1 = await mediator.send<CourseLessonEntity>({
      type: COURSE_COMMAND_TYPES.ADD_LESSON,
      actorId: creatorReg.user.id,
      actorRole: creatorReg.user.role,
      courseId: course.id,
      moduleId: mod.id,
      title: 'Video Preview Gratis',
      videoUrl: '/videos/sample-lesson.mp4',
      durationSeconds: 512,
      isFreePreview: true,
    } satisfies AddCourseLessonCommand);
    assert.equal(l1.durationSeconds, 512);

    const l2 = await mediator.send<CourseLessonEntity>({
      type: COURSE_COMMAND_TYPES.ADD_LESSON,
      actorId: creatorReg.user.id,
      actorRole: creatorReg.user.role,
      courseId: course.id,
      moduleId: mod.id,
      title: 'Video Materi Penuh YouTube',
      videoUrl: 'https://youtu.be/dQw4w9WgXcQ',
      durationSeconds: 4210,
      isFreePreview: false,
    } satisfies AddCourseLessonCommand);
    assert.equal(l2.durationSeconds, 4210);
    assert.equal(l2.videoUrl, 'https://www.youtube.com/embed/dQw4w9WgXcQ');

    // 4c. Verify per-lesson Free Preview toggle works on PAID course
    const toggledOn = await mediator.send<CourseLessonEntity>({
      type: COURSE_COMMAND_TYPES.TOGGLE_LESSON_PREVIEW,
      actorId: creatorReg.user.id,
      actorRole: creatorReg.user.role,
      courseId: course.id,
      lessonId: l2.id,
      isFreePreview: true,
    } satisfies ToggleLessonPreviewCommand);
    assert.equal(toggledOn.isFreePreview, true);

    const toggledOff = await mediator.send<CourseLessonEntity>({
      type: COURSE_COMMAND_TYPES.TOGGLE_LESSON_PREVIEW,
      actorId: creatorReg.user.id,
      actorRole: creatorReg.user.role,
      courseId: course.id,
      lessonId: l2.id,
      isFreePreview: false,
    } satisfies ToggleLessonPreviewCommand);
    assert.equal(toggledOff.isFreePreview, false);

    // 5. Buyer selects the 2nd registered bank (BSI) and clicks pay -> Order + Professional HTML Email use BSI
    const checkout = await mediator.send<EnrollOrCreateOrderResult>({
      type: ENROLLMENT_COMMAND_TYPES.ENROLL_OR_CREATE_ORDER,
      userId: learnerReg.user.id,
      courseId: course.id,
      selectedBankAccountNumber: secondBank.accountNumber,
    } satisfies EnrollOrCreateOrderCommand);

    assert.equal(checkout.mode, 'PAYMENT_ORDER_CREATED');
    assert.ok(checkout.order);
    assert.equal(checkout.order.bankName, 'Bank Syariah Indonesia (BSI)');
    assert.equal(checkout.order.bankAccountNumber, '7190028831');
    assert.ok(checkout.emailLog?.htmlBody.includes('7190028831'));
    assert.ok(checkout.creatorEmailLog);
    assert.equal(checkout.creatorEmailLog.recipientEmail, creatorReg.user.email);
    assert.ok(checkout.creatorEmailLog.subject.includes('Pesanan Baru'));
    assert.ok(checkout.creatorEmailLog.htmlBody.includes(learnerReg.user.email));
    assert.ok(checkout.creatorEmailLog.htmlBody.includes('7190028831'));
    assert.ok(checkout.creatorEmailLog.htmlBody.includes('/studio'));

    // Buyer invoice remains the latest email log for Email Tagihan preview
    const latestPendingEmail = await mediator.query<EmailLogEntity | null>({
      type: ENROLLMENT_QUERY_TYPES.GET_EMAIL_LOG_BY_ORDER,
      actorId: creatorReg.user.id,
      actorRole: creatorReg.user.role,
      orderId: checkout.order.id,
    } satisfies GetEmailLogByOrderQuery);
    assert.equal(latestPendingEmail?.id, checkout.emailLog?.id);

    // Repeating checkout on the same existing PENDING order does not spam creator again
    const repeatCheckout = await mediator.send<EnrollOrCreateOrderResult>({
      type: ENROLLMENT_COMMAND_TYPES.ENROLL_OR_CREATE_ORDER,
      userId: learnerReg.user.id,
      courseId: course.id,
      selectedBankAccountNumber: secondBank.accountNumber,
    } satisfies EnrollOrCreateOrderCommand);
    assert.equal(repeatCheckout.order?.id, checkout.order.id);
    assert.equal(repeatCheckout.creatorEmailLog, null);

    // Verify deleting primary bank promotes remaining bank cleanly
    await mediator.send<{ deleted: true }>({
      type: COURSE_COMMAND_TYPES.DELETE_BANK_ACCOUNT,
      actorId: creatorReg.user.id,
      actorRole: creatorReg.user.role,
      bankAccountId: listedBanks[0].id,
    } satisfies DeleteCreatorBankAccountCommand);
    const remainingBanks = await mediator.query<CreatorBankAccountEntity[]>({
      type: COURSE_QUERY_TYPES.LIST_BANK_ACCOUNTS,
      userId: creatorReg.user.id,
    } satisfies ListCreatorBankAccountsQuery);
    assert.equal(remainingBanks.length, 1);
    assert.equal(remainingBanks[0].id, secondBank.id);
    assert.equal(remainingBanks[0].isPrimary, true);

    // 6. Buyer cannot complete lesson before manual payment verification
    await assert.rejects(
      () =>
        mediator.send({
          type: ENROLLMENT_COMMAND_TYPES.COMPLETE_LESSON,
          userId: learnerReg.user.id,
          courseId: course.id,
          lessonId: l2.id,
        } satisfies CompleteLessonCommand),
      /verifikasi manual/i
    );

    // 7. Creator manually verifies payment -> unlocks full course enrollment + logs ACC email
    const verified = await mediator.send<VerifyPaymentOrderResult>({
      type: ENROLLMENT_COMMAND_TYPES.VERIFY_PAYMENT_ORDER,
      actorId: creatorReg.user.id,
      actorRole: creatorReg.user.role,
      orderId: checkout.order.id,
      verificationNote: 'Transfer BNI cocok',
    } satisfies VerifyPaymentOrderCommand);
    assert.equal(verified.order.status, 'VERIFIED');
    assert.equal(verified.enrollment.accessType, 'PAID_VERIFIED');
    assert.equal(verified.emailLog.recipientEmail, learnerReg.user.email);
    assert.ok(verified.emailLog.subject.includes('Pembayaran Terverifikasi'));
    assert.ok(verified.emailLog.htmlBody.includes('Transfer BNI cocok'));
    assert.ok(verified.emailLog.htmlBody.includes(`/belajar/${course.slug}`));
    assert.equal(verified.order.latestEmailLogId, verified.emailLog.id);

    const latestVerifiedEmail = await mediator.query<EmailLogEntity | null>({
      type: ENROLLMENT_QUERY_TYPES.GET_EMAIL_LOG_BY_ORDER,
      actorId: creatorReg.user.id,
      actorRole: creatorReg.user.role,
      orderId: checkout.order.id,
    } satisfies GetEmailLogByOrderQuery);
    assert.equal(latestVerifiedEmail?.id, verified.emailLog.id);

    // Re-verifying an already verified order is rejected cleanly without duplicate email
    const verifiedOrderId = checkout.order.id;
    await assert.rejects(
      () =>
        mediator.send({
          type: ENROLLMENT_COMMAND_TYPES.VERIFY_PAYMENT_ORDER,
          actorId: creatorReg.user.id,
          actorRole: creatorReg.user.role,
          orderId: verifiedOrderId,
        } satisfies VerifyPaymentOrderCommand),
      /sudah diverifikasi/i
    );

    // 8. Buyer finishes all lessons -> Certificate automatically issued!
    const step1 = await mediator.send<CompleteLessonResult>({
      type: ENROLLMENT_COMMAND_TYPES.COMPLETE_LESSON,
      userId: learnerReg.user.id,
      courseId: course.id,
      lessonId: l1.id,
    } satisfies CompleteLessonCommand);
    assert.equal(step1.progressPercent, 50);
    assert.equal(step1.certificate, null);

    const step2 = await mediator.send<CompleteLessonResult>({
      type: ENROLLMENT_COMMAND_TYPES.COMPLETE_LESSON,
      userId: learnerReg.user.id,
      courseId: course.id,
      lessonId: l2.id,
    } satisfies CompleteLessonCommand);
    assert.equal(step2.progressPercent, 100);
    assert.ok(step2.certificate);
    assert.ok(step2.certificate.certificateCode.startsWith('CERT-CDK-'));

    // 9. Certificate can be queried publicly by its unique code
    const cert = await mediator.query<CertificateEntity | null>({
      type: ENROLLMENT_QUERY_TYPES.GET_CERTIFICATE_BY_CODE,
      code: step2.certificate.certificateCode,
    } satisfies GetCertificateByCodeQuery);
    assert.equal(cert?.recipientName, 'Peserta Uji Integrasi');
    assert.equal(cert?.creatorName, 'Creator Uji Integrasi');

    // 10. Verify server-side pagination, CANCELLED, and auto-EXPIRED status filtering
    const learner2 = await mediator.send<AuthSessionResult>({
      type: AUTH_COMMAND_TYPES.REGISTER_USER,
      fullName: 'Peserta Cancel Uji',
      email: `learner-cancel-${stamp}@cendekia.test`,
      password: 'password123',
      registerAsCreator: false,
    } satisfies RegisterUserCommand);
    createdUserIds.push(learner2.user.id);

    const cancelCheckout = await mediator.send<EnrollOrCreateOrderResult>({
      type: ENROLLMENT_COMMAND_TYPES.ENROLL_OR_CREATE_ORDER,
      userId: learner2.user.id,
      courseId: course.id,
    } satisfies EnrollOrCreateOrderCommand);
    assert.ok(cancelCheckout.order);

    const cancelled = await mediator.send<RejectPaymentOrderResult>({
      type: ENROLLMENT_COMMAND_TYPES.REJECT_PAYMENT_ORDER,
      actorId: creatorReg.user.id,
      actorRole: creatorReg.user.role,
      orderId: cancelCheckout.order.id,
      verificationNote: 'Dibatalkan oleh creator uji',
    } satisfies RejectPaymentOrderCommand);
    assert.equal(cancelled.order.status, 'CANCELLED');
    assert.equal(cancelled.emailLog.recipientEmail, learner2.user.email);
    assert.ok(cancelled.emailLog.subject.includes('Pembayaran Dibatalkan'));
    assert.ok(cancelled.emailLog.htmlBody.includes('Dibatalkan oleh creator uji'));
    assert.ok(cancelled.emailLog.htmlBody.includes(`/pelatihan/${course.slug}`));
    assert.equal(cancelled.order.latestEmailLogId, cancelled.emailLog.id);

    const latestRejectedEmail = await mediator.query<EmailLogEntity | null>({
      type: ENROLLMENT_QUERY_TYPES.GET_EMAIL_LOG_BY_ORDER,
      actorId: creatorReg.user.id,
      actorRole: creatorReg.user.role,
      orderId: cancelCheckout.order.id,
    } satisfies GetEmailLogByOrderQuery);
    assert.equal(latestRejectedEmail?.id, cancelled.emailLog.id);

    // Re-rejecting an already cancelled order is rejected cleanly without duplicate email
    const cancelledOrderId = cancelCheckout.order.id;
    await assert.rejects(
      () =>
        mediator.send({
          type: ENROLLMENT_COMMAND_TYPES.REJECT_PAYMENT_ORDER,
          actorId: creatorReg.user.id,
          actorRole: creatorReg.user.role,
          orderId: cancelledOrderId,
        } satisfies RejectPaymentOrderCommand),
      /sudah dibatalkan/i
    );

    const learner3 = await mediator.send<AuthSessionResult>({
      type: AUTH_COMMAND_TYPES.REGISTER_USER,
      fullName: 'Peserta Expired Uji',
      email: `learner-expired-${stamp}@cendekia.test`,
      password: 'password123',
      registerAsCreator: false,
    } satisfies RegisterUserCommand);
    createdUserIds.push(learner3.user.id);

    const expiredCheckout = await mediator.send<EnrollOrCreateOrderResult>({
      type: ENROLLMENT_COMMAND_TYPES.ENROLL_OR_CREATE_ORDER,
      userId: learner3.user.id,
      courseId: course.id,
    } satisfies EnrollOrCreateOrderCommand);
    assert.ok(expiredCheckout.order);

    // Force expires_at into the past to verify automatic EXPIRED sweep
    const db = getDatabasePool();
    await db.execute(
      `UPDATE payment_orders SET expires_at = DATE_SUB(NOW(), INTERVAL 2 HOUR) WHERE id = ?`,
      [expiredCheckout.order.id]
    );

    const page1All = await mediator.query<PaginatedPaymentOrdersResult>({
      type: ENROLLMENT_QUERY_TYPES.LIST_PAYMENT_ORDERS,
      actorId: creatorReg.user.id,
      actorRole: creatorReg.user.role,
      status: 'ALL',
      page: 1,
      pageSize: 2,
    } satisfies ListPaymentOrdersQuery);

    assert.equal(page1All.totalItems, 3);
    assert.equal(page1All.totalPages, 2);
    assert.equal(page1All.items.length, 2);
    assert.equal(page1All.counts.ALL, 3);
    assert.equal(page1All.counts.VERIFIED, 1);
    assert.equal(page1All.counts.EXPIRED, 1);
    assert.equal(page1All.counts.CANCELLED, 1);

    const page2All = await mediator.query<PaginatedPaymentOrdersResult>({
      type: ENROLLMENT_QUERY_TYPES.LIST_PAYMENT_ORDERS,
      actorId: creatorReg.user.id,
      actorRole: creatorReg.user.role,
      status: 'ALL',
      page: 2,
      pageSize: 2,
    } satisfies ListPaymentOrdersQuery);
    assert.equal(page2All.page, 2);
    assert.equal(page2All.items.length, 1);

    const expiredOnly = await mediator.query<PaginatedPaymentOrdersResult>({
      type: ENROLLMENT_QUERY_TYPES.LIST_PAYMENT_ORDERS,
      actorId: creatorReg.user.id,
      actorRole: creatorReg.user.role,
      status: 'EXPIRED',
      page: 1,
      pageSize: 10,
    } satisfies ListPaymentOrdersQuery);
    assert.equal(expiredOnly.totalItems, 1);
    assert.equal(expiredOnly.items[0].status, 'EXPIRED');
    assert.equal(expiredOnly.items[0].id, expiredCheckout.order.id);

    const cancelledOnly = await mediator.query<PaginatedPaymentOrdersResult>({
      type: ENROLLMENT_QUERY_TYPES.LIST_PAYMENT_ORDERS,
      actorId: creatorReg.user.id,
      actorRole: creatorReg.user.role,
      status: 'CANCELLED',
      page: 1,
      pageSize: 10,
    } satisfies ListPaymentOrdersQuery);
    assert.equal(cancelledOnly.totalItems, 1);
    assert.equal(cancelledOnly.items[0].status, 'CANCELLED');
    assert.equal(cancelledOnly.items[0].id, cancelCheckout.order.id);

    // 10b. Admin isolation: Admin ONLY sees & manages own courses, payment orders, bank accounts,
    //      and learner dashboard ("Pelatihan Saya"), never another creator's data!
    const adminReg = await mediator.send<AuthSessionResult>({
      type: AUTH_COMMAND_TYPES.REGISTER_USER,
      fullName: 'Admin Uji Isolasi',
      email: `admin-iso-${stamp}@cendekia.test`,
      password: 'password123',
      registerAsCreator: true,
    } satisfies RegisterUserCommand);
    createdUserIds.push(adminReg.user.id);
    await db.execute(`UPDATE users SET role = 'ADMIN' WHERE id = ?`, [adminReg.user.id]);

    const adminBank = await mediator.send<CreatorBankAccountEntity>({
      type: COURSE_COMMAND_TYPES.ADD_BANK_ACCOUNT,
      actorId: adminReg.user.id,
      actorRole: USER_ROLES.ADMIN,
      bankName: 'Bank Mandiri',
      accountNumber: '1330099988877',
      accountHolderName: 'Admin Uji Isolasi',
      isPrimary: true,
    } satisfies AddCreatorBankAccountCommand);

    const adminCourse = await mediator.send<CourseDetail>({
      type: COURSE_COMMAND_TYPES.CREATE_COURSE,
      actorId: adminReg.user.id,
      actorRole: USER_ROLES.ADMIN,
      title: `Pelatihan Milik Admin ${stamp}`,
      subtitle: 'Pelatihan khusus milik akun admin untuk pengujian isolasi data.',
      description: 'Materi khusus milik admin yang hanya dikelola oleh akun admin pembuatnya sendiri.',
      levelLabel: 'Pemula',
      pricingType: PRICING_TYPES.FREE,
      priceIdr: 0,
      bankAccount: null,
      isPublished: true,
    } satisfies CreateCourseCommand);

    // Kelola Pelatihan & Materi Video: Admin sees ONLY own course, cannot mutate other creator's course
    const adminManageable = await mediator.query<CourseDetail[]>({
      type: COURSE_QUERY_TYPES.LIST_MANAGEABLE,
      actorId: adminReg.user.id,
      actorRole: USER_ROLES.ADMIN,
    } satisfies ListManageableCoursesQuery);
    assert.deepEqual(
      adminManageable.map((c) => c.id),
      [adminCourse.id]
    );
    await assert.rejects(
      () =>
        mediator.send({
          type: COURSE_COMMAND_TYPES.ADD_MODULE,
          actorId: adminReg.user.id,
          actorRole: USER_ROLES.ADMIN,
          courseId: course.id,
          title: 'Modul Illegal Admin',
        } satisfies AddCourseModuleCommand),
      /tidak memiliki izin/i
    );
    await assert.rejects(
      () =>
        mediator.send({
          type: COURSE_COMMAND_TYPES.DELETE_COURSE,
          actorId: adminReg.user.id,
          actorRole: USER_ROLES.ADMIN,
          courseId: course.id,
        } satisfies DeleteCourseCommand),
      /tidak memiliki izin/i
    );

    // Verifikasi Pembayaran Manual: Admin sees 0 of creatorReg's orders & cannot verify/reject/view email
    const adminOrders = await mediator.query<PaginatedPaymentOrdersResult>({
      type: ENROLLMENT_QUERY_TYPES.LIST_PAYMENT_ORDERS,
      actorId: adminReg.user.id,
      actorRole: USER_ROLES.ADMIN,
      status: 'ALL',
      page: 1,
      pageSize: 20,
    } satisfies ListPaymentOrdersQuery);
    assert.equal(adminOrders.totalItems, 0);
    assert.equal(adminOrders.items.length, 0);
    const otherCreatorOrderId = checkout.order.id;
    await assert.rejects(
      () =>
        mediator.send({
          type: ENROLLMENT_COMMAND_TYPES.VERIFY_PAYMENT_ORDER,
          actorId: adminReg.user.id,
          actorRole: USER_ROLES.ADMIN,
          orderId: otherCreatorOrderId,
        } satisfies VerifyPaymentOrderCommand),
      /pelatihan milik Anda sendiri/i
    );
    await assert.rejects(
      () =>
        mediator.send({
          type: ENROLLMENT_COMMAND_TYPES.REJECT_PAYMENT_ORDER,
          actorId: adminReg.user.id,
          actorRole: USER_ROLES.ADMIN,
          orderId: otherCreatorOrderId,
        } satisfies RejectPaymentOrderCommand),
      /pelatihan milik Anda sendiri/i
    );
    await assert.rejects(
      () =>
        mediator.query({
          type: ENROLLMENT_QUERY_TYPES.GET_EMAIL_LOG_BY_ORDER,
          actorId: adminReg.user.id,
          actorRole: USER_ROLES.ADMIN,
          orderId: otherCreatorOrderId,
        } satisfies GetEmailLogByOrderQuery),
      /tidak berhak/i
    );

    // Konfigurasi Rekening Tujuan Transfer: Admin sees ONLY own bank accounts & cannot delete creatorReg's bank
    const adminBanks = await mediator.query<CreatorBankAccountEntity[]>({
      type: COURSE_QUERY_TYPES.LIST_BANK_ACCOUNTS,
      userId: adminReg.user.id,
    } satisfies ListCreatorBankAccountsQuery);
    assert.deepEqual(
      adminBanks.map((b) => b.id),
      [adminBank.id]
    );
    await assert.rejects(
      () =>
        mediator.send({
          type: COURSE_COMMAND_TYPES.DELETE_BANK_ACCOUNT,
          actorId: adminReg.user.id,
          actorRole: USER_ROLES.ADMIN,
          bankAccountId: secondBank.id,
        } satisfies DeleteCreatorBankAccountCommand),
      /tidak ditemukan/i
    );

    // Pelatihan Saya & Akses Kelas: Admin is NOT owner of other creator's course and dashboard shows only own data
    const adminOnOtherCourse = await mediator.query<ClassroomStateResult | null>({
      type: ENROLLMENT_QUERY_TYPES.GET_CLASSROOM_STATE,
      courseSlug: course.slug,
      userId: adminReg.user.id,
      userRole: USER_ROLES.ADMIN,
    } satisfies GetClassroomStateQuery);
    assert.ok(adminOnOtherCourse);
    assert.equal(adminOnOtherCourse.isOwnerOrAdmin, false);
    assert.equal(adminOnOtherCourse.enrollment, null);

    const adminOnOwnCourse = await mediator.query<ClassroomStateResult | null>({
      type: ENROLLMENT_QUERY_TYPES.GET_CLASSROOM_STATE,
      courseSlug: adminCourse.slug,
      userId: adminReg.user.id,
      userRole: USER_ROLES.ADMIN,
    } satisfies GetClassroomStateQuery);
    assert.ok(adminOnOwnCourse);
    assert.equal(adminOnOwnCourse.isOwnerOrAdmin, true);

    const adminLearnerDashboard = await mediator.query<LearnerCourseSummary[]>({
      type: ENROLLMENT_QUERY_TYPES.LIST_LEARNER_DASHBOARD,
      userId: adminReg.user.id,
    } satisfies ListLearnerDashboardQuery);
    assert.equal(adminLearnerDashboard.length, 0);

    // 11. Soft-delete course -> hidden from public catalog & Studio, blocks new purchases,
    //     while preserving full videos, progress, and certificates for enrolled learners!
    await mediator.send<{ deleted: true }>({
      type: COURSE_COMMAND_TYPES.DELETE_COURSE,
      actorId: creatorReg.user.id,
      actorRole: creatorReg.user.role,
      courseId: course.id,
    } satisfies DeleteCourseCommand);

    const publishedAfterDelete = await mediator.query<CourseSummary[]>({
      type: COURSE_QUERY_TYPES.LIST_PUBLISHED,
      filter: {},
    } satisfies ListPublishedCoursesQuery);
    assert.equal(
      publishedAfterDelete.some((c) => c.id === course.id),
      false
    );

    const manageableAfterDelete = await mediator.query<CourseDetail[]>({
      type: COURSE_QUERY_TYPES.LIST_MANAGEABLE,
      actorId: creatorReg.user.id,
      actorRole: creatorReg.user.role,
    } satisfies ListManageableCoursesQuery);
    assert.equal(
      manageableAfterDelete.some((c) => c.id === course.id),
      false
    );

    // New buyer cannot purchase an archived course
    await assert.rejects(
      () =>
        mediator.send({
          type: ENROLLMENT_COMMAND_TYPES.ENROLL_OR_CREATE_ORDER,
          userId: learner2.user.id,
          courseId: course.id,
        } satisfies EnrollOrCreateOrderCommand),
      /diarsipkan/i
    );

    // Unenrolled guest gets null (404) on archived course
    const guestArchivedClassroom = await mediator.query<ClassroomStateResult | null>({
      type: ENROLLMENT_QUERY_TYPES.GET_CLASSROOM_STATE,
      courseSlug: course.slug,
      userId: null,
      userRole: null,
    } satisfies GetClassroomStateQuery);
    assert.equal(guestArchivedClassroom, null);

    // Enrolled learner STILL sees the course, all lessons, progress, and certificate!
    const enrolledDashboard = await mediator.query<LearnerCourseSummary[]>({
      type: ENROLLMENT_QUERY_TYPES.LIST_LEARNER_DASHBOARD,
      userId: learnerReg.user.id,
    } satisfies ListLearnerDashboardQuery);
    const archivedItem = enrolledDashboard.find((item) => item.courseId === course.id);
    assert.ok(archivedItem);
    assert.equal(archivedItem.courseArchived, true);
    assert.equal(archivedItem.progressPercent, 100);
    assert.equal(archivedItem.certificateCode, step2.certificate.certificateCode);

    const enrolledClassroom = await mediator.query<ClassroomStateResult | null>({
      type: ENROLLMENT_QUERY_TYPES.GET_CLASSROOM_STATE,
      courseSlug: course.slug,
      userId: learnerReg.user.id,
      userRole: learnerReg.user.role,
    } satisfies GetClassroomStateQuery);
    assert.ok(enrolledClassroom);
    assert.ok(enrolledClassroom.course.deletedAt instanceof Date);
    assert.equal(enrolledClassroom.totalLessons, 2);
    assert.equal(enrolledClassroom.certificate?.certificateCode, step2.certificate.certificateCode);

    const certAfterSoftDelete = await mediator.query<CertificateEntity | null>({
      type: ENROLLMENT_QUERY_TYPES.GET_CERTIFICATE_BY_CODE,
      code: step2.certificate.certificateCode,
    } satisfies GetCertificateByCodeQuery);
    assert.equal(certAfterSoftDelete?.certificateCode, step2.certificate.certificateCode);
    assert.equal(certAfterSoftDelete?.recipientName, 'Peserta Uji Integrasi');
  });
});
