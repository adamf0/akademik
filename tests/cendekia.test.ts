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
  assertCanDisbursePayout,
  assertCanVerifyPaymentOrder,
  calculateProgressPercent,
  canWatchLesson,
  type CertificateEntity,
  type EmailLogEntity,
  type IEmailLogRepository,
  type IEnrollmentRepository,
  type LearnerCourseSummary,
  type PaginatedPaymentOrdersResult,
  type PaginatedPayoutOrdersResult,
  type PaymentOrderEntity,
} from '../src/modules/enrollment/domain/Enrollment';
import {
  renderCreatorNewOrderEmailHtml,
  renderCreatorPayoutEmailHtml,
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
  buildWhatsAppUrl,
  calculatePaymentBreakdown,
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
  lessonSummaryToPlainText,
  sanitizeLessonHtml,
  sanitizeSafeHref,
} from '../src/shared/utils/sanitizeLessonHtml';
import {
  buildImagesSitemapXml,
  buildPagesSitemapXml,
  buildRobotsTxt,
  buildSitemapIndexXml,
  buildVideosSitemapXml,
  escapeXml,
  resolveAbsoluteUrl,
  resolveSiteOrigin,
} from '../src/shared/utils/sitemapXml';
import {
  buildClassroomSeoGeo,
  buildCourseDetailSeoGeo,
  buildLandingSeoGeo,
  serializeJsonLd,
  toIso8601Duration,
} from '../src/shared/utils/seoGeo';
import {
  obfuscateClientCssMarkers,
  obfuscateClientJsMarkers,
  obfuscateHtmlStackMarkers,
} from '../src/shared/utils/stackStealth';
import {
  DEFAULT_COURSE_THUMBNAIL,
  EMAIL_DELIVERY_STATUSES,
  INDONESIAN_BANKS,
  PAYMENT_STATUSES,
  PAYOUT_STATUSES,
  PLATFORM_FEE_PERCENT,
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
  type ListPublishedCourseDetailsQuery,
  type ListPublishedCoursesQuery,
} from '../src/modules/course/application/CourseQueries';
import type { CreatorBankAccountEntity } from '../src/modules/course/domain/Course';
import {
  ENROLLMENT_COMMAND_TYPES,
  RejectPaymentOrderHandler,
  VerifyPaymentOrderHandler,
  type CompleteLessonCommand,
  type CompleteLessonResult,
  type DisburseCreatorPayoutCommand,
  type DisburseCreatorPayoutResult,
  type EnrollOrCreateOrderCommand,
  type EnrollOrCreateOrderResult,
  type RejectPaymentOrderCommand,
  type RejectPaymentOrderResult,
  type SubmitPaymentProofCommand,
  type SubmitPaymentProofResult,
  type VerifyPaymentOrderCommand,
  type VerifyPaymentOrderResult,
} from '../src/modules/enrollment/application/EnrollmentCommands';
import {
  ENROLLMENT_QUERY_TYPES,
  type ClassroomStateResult,
  type GetCertificateByCodeQuery,
  type GetClassroomStateQuery,
  type GetEmailLogByOrderQuery,
  type ListCreatorPayoutsQuery,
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
      /rekening bank wajib diisi/i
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
      creatorFeeAgreedAt: new Date(),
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

  it('allows only Admin to verify manual payments and disburse creator payouts', () => {
    assert.doesNotThrow(() => assertCanVerifyPaymentOrder(1, USER_ROLES.ADMIN, 1));
    assert.doesNotThrow(() => assertCanVerifyPaymentOrder(1, USER_ROLES.ADMIN, 5));
    assert.throws(() => assertCanVerifyPaymentOrder(5, USER_ROLES.CREATOR, 5));
    assert.throws(() => assertCanVerifyPaymentOrder(6, USER_ROLES.CREATOR, 5));
    assert.throws(() => assertCanVerifyPaymentOrder(7, USER_ROLES.LEARNER, 5));

    assert.doesNotThrow(() => assertCanDisbursePayout(USER_ROLES.ADMIN));
    assert.throws(() => assertCanDisbursePayout(USER_ROLES.CREATOR));
    assert.throws(() => assertCanDisbursePayout(USER_ROLES.LEARNER));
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
    assert.match(formatRupiah(0, { freeOnZero: false }), /^Rp\s*0$/);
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
    assert.equal(PLATFORM_FEE_PERCENT, 10);
    assert.deepEqual(calculatePaymentBreakdown(100000), {
      basePriceIdr: 100000,
      platformFeePercent: 10,
      platformFeeIdr: 10000,
      totalPayableIdr: 110000,
    });
    assert.deepEqual(calculatePaymentBreakdown(150000), {
      basePriceIdr: 150000,
      platformFeePercent: 10,
      platformFeeIdr: 15000,
      totalPayableIdr: 165000,
    });
    assert.deepEqual(calculatePaymentBreakdown(0), {
      basePriceIdr: 0,
      platformFeePercent: 0,
      platformFeeIdr: 0,
      totalPayableIdr: 0,
    });
    assert.equal(
      buildWhatsAppUrl('0812-3456-7801', 'Halo Admin'),
      'https://wa.me/6281234567801?text=Halo%20Admin'
    );
    assert.equal(buildWhatsAppUrl(null, 'Halo'), null);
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

  it('sanitizes CKEditor lesson HTML strictly against XSS, mXSS, and XSS-to-LFI payloads', () => {
    // Preserve clean rich formatting and harden links/headings
    const safeRich = sanitizeLessonHtml(
      '<h1>Ringkasan</h1><p>Belajar <strong>SQL aman</strong> dan <em>validasi</em>.</p><ul><li>Langkah 1</li></ul><pre><code>SELECT 1;</code></pre><table><thead><tr><th colspan="99">Judul</th></tr></thead><tbody><tr><td>Isi</td></tr></tbody></table><a href="https://docs.astro.build/en/guides/">Docs</a><a href="mailto:help@cendekia.id">Email</a>'
    );
    assert.ok(safeRich);
    assert.ok(safeRich.includes('<h3>Ringkasan</h3>'));
    assert.ok(!safeRich.includes('<h1>'));
    assert.ok(safeRich.includes('<strong>SQL aman</strong>'));
    assert.ok(safeRich.includes('<ul><li>Langkah 1</li></ul>'));
    assert.ok(safeRich.includes('<pre><code>SELECT 1;</code></pre>'));
    assert.ok(safeRich.includes('colspan="20"'));
    assert.ok(
      safeRich.includes(
        '<a href="https://docs.astro.build/en/guides/" target="_blank" rel="noopener noreferrer nofollow">Docs</a>'
      )
    );
    assert.ok(safeRich.includes('<a href="mailto:help@cendekia.id">Email</a>'));

    // Strip XSS, event handlers, style, svg, iframe, object/embed, and XSS-to-LFI schemes
    const malicious = sanitizeLessonHtml(
      [
        '<p onclick="alert(1)" style="background:url(javascript:alert(1))" data-x="1">Teks aman</p>',
        '<script>alert("xss")</script>',
        '<style>body{display:none}</style>',
        '<img src="file:///etc/passwd" onerror="alert(1)" />',
        '<svg onload="alert(1)"><script>bad()</script></svg>',
        '<iframe src="file:///etc/passwd"></iframe>',
        '<object data="php://filter/resource=index.php"></object>',
        '<embed src="/etc/passwd">',
        '<a href="javascript:alert(1)">JSLink</a>',
        '<a href="java&#x09;script:alert(1)">EncodedJS</a>',
        '<a href="data:text/html,<script>alert(1)</script>">DataLink</a>',
        '<a href="file:///etc/passwd">FileLink</a>',
        '<a href="php://filter/convert.base64-encode/resource=.env">PhpLink</a>',
        '<a href="../../.env">TraversalLink</a>',
        '<a href="//evil.example/payload">ProtoRel</a>',
      ].join('')
    );
    assert.ok(malicious);
    assert.ok(malicious.includes('<p>Teks aman</p>'));
    assert.ok(!malicious.includes('<script'));
    assert.ok(!malicious.includes('alert('));
    assert.ok(!malicious.includes('onclick'));
    assert.ok(!malicious.includes('onerror'));
    assert.ok(!malicious.includes('onload'));
    assert.ok(!malicious.includes('style='));
    assert.ok(!malicious.includes('data-x='));
    assert.ok(!malicious.includes('<img'));
    assert.ok(!malicious.includes('<svg'));
    assert.ok(!malicious.includes('<iframe'));
    assert.ok(!malicious.includes('<object'));
    assert.ok(!malicious.includes('<embed'));
    assert.ok(!malicious.includes('file://'));
    assert.ok(!malicious.includes('php://'));
    assert.ok(!malicious.includes('javascript:'));
    assert.ok(!malicious.includes('data:text/html'));
    assert.ok(!malicious.includes('../../.env'));
    assert.ok(!malicious.includes('//evil.example'));
    assert.ok(malicious.includes('<span>JSLink</span>'));
    assert.ok(malicious.includes('<span>FileLink</span>'));

    // Empty editor HTML or script-only payloads normalize to null
    assert.equal(sanitizeLessonHtml('<p>&nbsp;</p>'), null);
    assert.equal(sanitizeLessonHtml('<p><br></p>'), null);
    assert.equal(sanitizeLessonHtml('<script>alert(1)</script>'), null);
    assert.equal(sanitizeSafeHref('https://example.com/path?a=1'), 'https://example.com/path?a=1');
    assert.equal(sanitizeSafeHref('file:///etc/passwd'), null);
    assert.equal(sanitizeSafeHref('javascript:alert(1)'), null);
    assert.equal(sanitizeSafeHref('../secret.txt'), null);
    assert.equal(
      lessonSummaryToPlainText('<p>Halo <strong>peserta</strong></p><ul><li>Poin 1</li></ul>'),
      'Halo peserta Poin 1'
    );
  });

  it('renders professional HTML invoice email with escaped values, 10% fee breakdown, and Admin transfer details', () => {
    const html = renderPaymentInvoiceEmailHtml({
      orderCode: 'CDK-20261211-TEST',
      buyerName: 'Siti <script>alert(1)</script>',
      buyerEmail: 'siti@example.com',
      courseTitle: 'Desain Sistem Modular',
      courseSlug: 'desain-sistem-modular',
      creatorName: 'Dr. Larasati',
      basePriceIdr: 100000,
      platformFeeIdr: 10000,
      amountIdr: 110000,
      bankName: 'Bank Central Asia (BCA)',
      bankAccountNumber: '7420981145',
      bankAccountHolder: 'Admin Cendekia',
      createdAt: new Date('2026-12-11T09:00:00Z'),
    });

    assert.ok(html.includes('CDK-20261211-TEST'));
    assert.ok(html.includes('Bank Central Asia (BCA)'));
    assert.ok(html.includes('7420981145'));
    assert.ok(html.includes('Admin Cendekia'));
    assert.ok(html.includes('Desain Sistem Modular'));
    assert.ok(html.includes('Biaya Aplikasi (10%)'));
    assert.ok(html.includes('100.000'));
    assert.ok(html.includes('10.000'));
    assert.ok(html.includes('110.000'));
    assert.ok(html.includes('/pelatihan/desain-sistem-modular#konfirmasi'));
    assert.ok(html.includes('mailto:akademicendekia2@gmail.com'));
    assert.ok(!html.includes('Chat Admin WhatsApp'));
    assert.ok(!html.includes('wa.me'));
    assert.ok(!html.includes('<script>alert(1)</script>'));
    assert.ok(html.includes('&lt;script&gt;alert(1)&lt;/script&gt;'));
  });

  it('renders escaped HTML emails for verified (ACC), rejected (Cancel), new order, and creator payout', () => {
    const baseData: PaymentStatusEmailData = {
      orderCode: 'CDK-20261214-751D',
      buyerName: 'Adam <img src=x>',
      buyerEmail: 'adam@example.com',
      courseTitle: 'Analisis Data & Riset',
      courseSlug: 'analisis-data-riset',
      creatorName: 'Dr. Larasati Wibowo',
      basePriceIdr: 95000,
      platformFeeIdr: 9500,
      amountIdr: 104500,
      bankName: 'Bank Central Asia (BCA)',
      bankAccountNumber: '7420981145',
      bankAccountHolder: 'Raka Pratama',
      verificationNote: 'Catatan <script>bad()</script> verifikasi.',
      processedAt: new Date('2026-12-14T13:55:00Z'),
    };

    const verifiedHtml = renderPaymentVerifiedEmailHtml(baseData);
    assert.ok(verifiedHtml.includes('SUDAH DIBAYAR (ACC)'));
    assert.ok(verifiedHtml.includes('CDK-20261214-751D'));
    assert.ok(verifiedHtml.includes('Biaya Aplikasi (10%)'));
    assert.ok(verifiedHtml.includes('104.500'));
    assert.ok(verifiedHtml.includes('/belajar/analisis-data-riset'));
    assert.ok(verifiedHtml.includes('Mulai Belajar Sekarang'));
    assert.ok(!verifiedHtml.includes('<script>bad()</script>'));
    assert.ok(verifiedHtml.includes('&lt;img src=x&gt;'));

    const rejectedHtml = renderPaymentRejectedEmailHtml(baseData);
    assert.ok(rejectedHtml.includes('DIBATALKAN / DITOLAK'));
    assert.ok(rejectedHtml.includes('CDK-20261214-751D'));
    assert.ok(rejectedHtml.includes('Biaya Aplikasi (10%)'));
    assert.ok(rejectedHtml.includes('/pelatihan/analisis-data-riset'));
    assert.ok(rejectedHtml.includes('Catatan &lt;script&gt;bad()&lt;/script&gt; verifikasi.'));

    const creatorHtml = renderCreatorNewOrderEmailHtml({
      orderCode: 'CDK-20261214-751D',
      creatorName: 'Dr. Larasati <svg>',
      creatorEmail: 'larasati@example.com',
      buyerName: 'Adam Furqon',
      buyerEmail: 'adam@example.com',
      courseTitle: 'Analisis Data & Riset',
      basePriceIdr: 95000,
      platformFeeIdr: 9500,
      amountIdr: 104500,
      bankName: 'Bank Central Asia (BCA)',
      bankAccountNumber: '7420981145',
      bankAccountHolder: 'Raka Pratama',
      createdAt: new Date('2026-12-14T13:55:00Z'),
    });
    assert.ok(creatorHtml.includes('MENUNGGU VERIFIKASI TRANSFER'));
    assert.ok(creatorHtml.includes('CDK-20261214-751D'));
    assert.ok(creatorHtml.includes('adam@example.com'));
    assert.ok(creatorHtml.includes('7420981145'));
    assert.ok(creatorHtml.includes('104.500'));
    assert.ok(creatorHtml.includes('/studio'));
    assert.ok(!creatorHtml.includes('<svg>'));
    assert.ok(creatorHtml.includes('&lt;svg&gt;'));

    const proofAdminHtml = renderCreatorNewOrderEmailHtml({
      orderCode: 'CDK-20261214-751D',
      recipientRole: 'ADMIN',
      recipientName: 'Tim Admin Cendekia',
      recipientEmail: 'akademicendekia2@gmail.com',
      proofUploaded: true,
      proofUpdated: true,
      proofFileName: 'bukti-bca-<img src=x>.jpg',
      proofViewUrl: 'https://akademik.fishiden.com/api/orders/77/proof',
      proofNote: 'Transfer dari BCA a.n. Adam',
      creatorName: 'Dr. Larasati Wibowo',
      creatorEmail: 'larasati@example.com',
      buyerName: 'Adam Furqon',
      buyerEmail: 'adam@example.com',
      courseTitle: 'Analisis Data & Riset',
      basePriceIdr: 95000,
      platformFeeIdr: 9500,
      amountIdr: 104500,
      bankName: 'Bank Central Asia (BCA)',
      bankAccountNumber: '7420981145',
      bankAccountHolder: 'Raka Pratama',
      createdAt: new Date('2026-12-14T14:15:00Z'),
    });
    assert.ok(proofAdminHtml.includes('PEMBARUAN BUKTI TRANSFER'));
    assert.ok(proofAdminHtml.includes('Adam Furqon'));
    assert.ok(proofAdminHtml.includes('Dr. Larasati Wibowo'));
    assert.ok(proofAdminHtml.includes('104.500'));
    assert.ok(proofAdminHtml.includes('bukti-bca-&lt;img src=x&gt;.jpg'));
    assert.ok(!proofAdminHtml.includes('<img src=x>'));
    assert.ok(proofAdminHtml.includes('https://akademik.fishiden.com/api/orders/77/proof'));

    const payoutHtml = renderCreatorPayoutEmailHtml({
      orderCode: 'CDK-20261214-751D',
      creatorName: 'Dr. Larasati <svg>',
      creatorEmail: 'larasati@example.com',
      courseTitle: 'Analisis Data & Riset',
      buyerName: 'Adam Furqon',
      payoutAmountIdr: 95000,
      platformFeeIdr: 9500,
      totalBuyerPaidIdr: 104500,
      payoutBankName: 'Bank Mandiri',
      payoutAccountNumber: '1330028491024',
      payoutAccountHolder: 'Larasati Wibowo',
      payoutNote: 'Ref <script>x</script> #TRF-01',
      payoutAt: new Date('2026-12-14T15:00:00Z'),
    });
    assert.ok(payoutHtml.includes('DANA SUDAH DICAIRKAN'));
    assert.ok(payoutHtml.includes('95.000'));
    assert.ok(payoutHtml.includes('1330028491024'));
    assert.ok(!payoutHtml.includes('<script>x</script>'));
    assert.ok(payoutHtml.includes('&lt;svg&gt;'));
  });

  it('dispatches mailer notifications, sets UNPAID creator payout, and enforces Admin-only verification', async () => {
    const baseOrder: PaymentOrderEntity = {
      id: 77,
      orderCode: 'CDK-20261214-MOCK',
      userId: 12,
      courseId: 5,
      courseTitle: 'Pelatihan Uji Mailer',
      courseSlug: 'pelatihan-uji-mailer',
      creatorId: 3,
      creatorName: 'Creator Mock',
      creatorRole: USER_ROLES.CREATOR,
      creatorEmail: 'creator@example.com',
      creatorPhone: '081234567890',
      creatorPayoutBankName: 'Bank Mandiri',
      creatorPayoutAccountNumber: '1330028491024',
      creatorPayoutAccountHolder: 'Creator Mock',
      basePriceIdr: 95000,
      platformFeeIdr: 9500,
      amountIdr: 104500,
      bankName: 'Bank Central Asia (BCA)',
      bankAccountNumber: '7420981145',
      bankAccountHolder: 'Admin Mock',
      buyerName: 'Peserta Mock',
      buyerEmail: 'peserta@example.com',
      status: PAYMENT_STATUSES.PENDING,
      expiresAt: null,
      paymentProofUrl: null,
      paymentProofNote: null,
      paymentConfirmedAt: null,
      verificationNote: null,
      verifiedBy: null,
      verifiedAt: null,
      payoutStatus: PAYOUT_STATUSES.NOT_APPLICABLE,
      payoutAmountIdr: 0,
      payoutAt: null,
      payoutBy: null,
      payoutNote: null,
      payoutProofUrl: null,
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
        payoutStatus?: PaymentOrderEntity['payoutStatus'];
        payoutAmountIdr?: number;
      }) => {
        currentOrder = {
          ...currentOrder,
          status: input.status,
          verifiedBy: input.verifiedBy,
          verifiedAt: new Date(),
          verificationNote: input.verificationNote,
          payoutStatus: input.payoutStatus ?? currentOrder.payoutStatus,
          payoutAmountIdr: input.payoutAmountIdr ?? currentOrder.payoutAmountIdr,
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
      sendCreatorPayoutEmail: async () => {
        throw new Error('unexpected creator payout call');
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
    await assert.rejects(
      () =>
        verifyHandler.handle({
          type: ENROLLMENT_COMMAND_TYPES.VERIFY_PAYMENT_ORDER,
          actorId: 3,
          actorRole: USER_ROLES.CREATOR,
          orderId: baseOrder.id,
          verificationNote: 'Creator coba verify sendiri',
        }),
      /Hanya Admin/i
    );

    const verified = await verifyHandler.handle({
      type: ENROLLMENT_COMMAND_TYPES.VERIFY_PAYMENT_ORDER,
      actorId: 1,
      actorRole: USER_ROLES.ADMIN,
      orderId: baseOrder.id,
      verificationNote: 'Mutasi cocok',
    });
    assert.equal(verified.emailLog.deliveryStatus, EMAIL_DELIVERY_STATUSES.SENT);
    assert.equal(verified.order.latestEmailDeliveryStatus, EMAIL_DELIVERY_STATUSES.SENT);
    assert.equal(verified.order.payoutStatus, PAYOUT_STATUSES.UNPAID);
    assert.equal(verified.order.payoutAmountIdr, 95000);
    assert.deepEqual(sentEvents[0], {
      kind: 'verified',
      to: 'peserta@example.com',
      note: 'Mutasi cocok',
    });

    // Reset to PENDING and test rejection email dispatch (Admin only)
    currentOrder = { ...baseOrder };
    const rejectHandler = new RejectPaymentOrderHandler(repoStub, emailRepoStub, mailerStub);
    const rejected = await rejectHandler.handle({
      type: ENROLLMENT_COMMAND_TYPES.REJECT_PAYMENT_ORDER,
      actorId: 1,
      actorRole: USER_ROLES.ADMIN,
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

    // 1. Self-register new Creator requires explicit 10% platform fee consent
    await assert.rejects(
      () =>
        mediator.send<AuthSessionResult>({
          type: AUTH_COMMAND_TYPES.REGISTER_USER,
          fullName: 'Creator Tanpa Persetujuan',
          email: `creator-noagree-${stamp}@cendekia.test`,
          password: 'password123',
          registerAsCreator: true,
          acceptedCreatorFeeTerms: false,
          professionLabel: 'Dosen Sistem Informasi',
        } satisfies RegisterUserCommand),
      /biaya aplikasi 10%|ketentuan/i
    );

    const creatorReg = await mediator.send<AuthSessionResult>({
      type: AUTH_COMMAND_TYPES.REGISTER_USER,
      fullName: 'Creator Uji Integrasi',
      email: `creator-test-${stamp}@cendekia.test`,
      password: 'password123',
      registerAsCreator: true,
      acceptedCreatorFeeTerms: true,
      professionLabel: 'Dosen Sistem Informasi',
    } satisfies RegisterUserCommand);
    createdUserIds.push(creatorReg.user.id);
    assert.equal(creatorReg.user.role, USER_ROLES.CREATOR);
    assert.equal(creatorReg.user.profileCompleted, false);
    assert.ok(creatorReg.user.creatorFeeAgreedAt instanceof Date);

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
      summary:
        "'; DROP TABLE course_lessons; -- <p>Ringkasan <strong>aman</strong></p><script>alert('xss')</script><img src=\"file:///etc/passwd\" onerror=\"alert(1)\"><a href=\"javascript:alert(1)\">bad</a><a href=\"https://example.com/panduan\">panduan</a>",
      videoUrl: '/videos/sample-lesson.mp4',
      durationSeconds: 512,
      isFreePreview: true,
    } satisfies AddCourseLessonCommand);
    assert.equal(l1.durationSeconds, 512);
    assert.ok(l1.summary?.includes('<p>Ringkasan <strong>aman</strong></p>'));
    assert.ok(l1.summary?.includes('https://example.com/panduan'));
    assert.ok(!l1.summary?.includes('<script'));
    assert.ok(!l1.summary?.includes('file:///etc/passwd'));
    assert.ok(!l1.summary?.includes('javascript:'));
    assert.ok(!l1.summary?.includes('onerror'));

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

    // 4d. Prepare isolated Admin account (with own bank & own course) to verify centralized Admin escrow,
    //     cross-creator payment verification, creator payout tracking, and strict course/bank isolation
    const db = getDatabasePool();
    const adminReg = await mediator.send<AuthSessionResult>({
      type: AUTH_COMMAND_TYPES.REGISTER_USER,
      fullName: 'Admin Uji Isolasi',
      email: `admin-iso-${stamp}@cendekia.test`,
      password: 'password123',
      registerAsCreator: true,
      acceptedCreatorFeeTerms: true,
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

    // 5. Buyer checks out Creator's 95.000 course -> pays 95.000 + 10% fee (104.500) to Admin's centralized bank!
    const checkout = await mediator.send<EnrollOrCreateOrderResult>({
      type: ENROLLMENT_COMMAND_TYPES.ENROLL_OR_CREATE_ORDER,
      userId: learnerReg.user.id,
      courseId: course.id,
      selectedBankAccountNumber: adminBank.accountNumber,
    } satisfies EnrollOrCreateOrderCommand);

    assert.equal(checkout.mode, 'PAYMENT_ORDER_CREATED');
    assert.ok(checkout.order);
    assert.equal(checkout.order.basePriceIdr, 95000);
    assert.equal(checkout.order.platformFeeIdr, 9500);
    assert.equal(checkout.order.amountIdr, 104500);
    assert.equal(checkout.order.bankName, 'Bank Mandiri');
    assert.equal(checkout.order.bankAccountNumber, adminBank.accountNumber);
    assert.notEqual(checkout.order.bankAccountNumber, secondBank.accountNumber);
    assert.ok(checkout.emailLog?.htmlBody.includes(adminBank.accountNumber));
    assert.ok(checkout.emailLog?.htmlBody.includes('Biaya Aplikasi (10%)'));
    assert.ok(checkout.emailLog?.htmlBody.includes('104.500'));
    assert.ok(checkout.emailLog?.htmlBody.includes(`/pelatihan/${course.slug}#konfirmasi`));
    assert.ok(checkout.creatorEmailLog);
    assert.equal(checkout.creatorEmailLog.recipientEmail, creatorReg.user.email);
    assert.ok(checkout.creatorEmailLog.subject.includes('Pesanan Baru'));
    assert.ok(checkout.creatorEmailLog.htmlBody.includes(learnerReg.user.email));
    assert.ok(checkout.creatorEmailLog.htmlBody.includes(adminBank.accountNumber));
    assert.ok(checkout.creatorEmailLog.htmlBody.includes('/studio'));

    // Buyer invoice remains the latest buyer-targeted email log for Email Tagihan preview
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
      selectedBankAccountNumber: adminBank.accountNumber,
    } satisfies EnrollOrCreateOrderCommand);
    assert.equal(repeatCheckout.order?.id, checkout.order.id);
    assert.equal(repeatCheckout.creatorEmailLog, null);

    // 5b. Buyer submits bank transfer proof (reject non-owner; accept owner)
    const pendingOrderId = checkout.order.id;
    await assert.rejects(
      () =>
        mediator.send({
          type: ENROLLMENT_COMMAND_TYPES.SUBMIT_PAYMENT_PROOF,
          userId: creatorReg.user.id,
          orderId: pendingOrderId,
          proofUrl: 'payment-proofs/unauthorized.jpg',
          proofNote: 'Bukan pembeli',
        } satisfies SubmitPaymentProofCommand),
      /milik Anda sendiri/i
    );

    const proofResult = await mediator.send<SubmitPaymentProofResult>({
      type: ENROLLMENT_COMMAND_TYPES.SUBMIT_PAYMENT_PROOF,
      userId: learnerReg.user.id,
      orderId: pendingOrderId,
      proofUrl: `payment-proofs/order-${pendingOrderId}.jpg`,
      proofOriginalFileName: 'resi-bca-awal.jpg',
      proofNote: 'Transfer dari BCA a.n. Peserta Uji',
    } satisfies SubmitPaymentProofCommand);
    assert.equal(proofResult.order.paymentProofUrl, `payment-proofs/order-${pendingOrderId}.jpg`);
    assert.equal(proofResult.order.paymentProofNote, 'Transfer dari BCA a.n. Peserta Uji');
    assert.ok(proofResult.order.paymentConfirmedAt instanceof Date);
    assert.equal(proofResult.adminEmailLog?.recipientEmail, 'akademicendekia2@gmail.com');
    assert.ok(proofResult.adminEmailLog?.subject.includes('Konfirmasi Bukti Transfer'));
    assert.ok(proofResult.adminEmailLog?.htmlBody.includes('resi-bca-awal.jpg'));
    assert.ok(proofResult.adminEmailLog?.htmlBody.includes('104.500'));

    const updatedProofResult = await mediator.send<SubmitPaymentProofResult>({
      type: ENROLLMENT_COMMAND_TYPES.SUBMIT_PAYMENT_PROOF,
      userId: learnerReg.user.id,
      orderId: pendingOrderId,
      proofUrl: `payment-proofs/order-${pendingOrderId}-rev2.pdf`,
      proofOriginalFileName: 'resi-bca-revisi.pdf',
      proofNote: 'Pembaruan resi transfer',
    } satisfies SubmitPaymentProofCommand);
    assert.equal(updatedProofResult.adminEmailLog?.recipientEmail, 'akademicendekia2@gmail.com');
    assert.ok(updatedProofResult.adminEmailLog?.subject.includes('Pembaruan Bukti Transfer'));
    assert.ok(updatedProofResult.adminEmailLog?.htmlBody.includes('resi-bca-revisi.pdf'));

    // Verify deleting primary bank promotes remaining Creator payout bank (BSI 7190028831) cleanly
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

    // 6. Buyer cannot complete lesson before Admin manual payment verification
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

    // 7. Creator CANNOT verify payment directly; Admin opens scope='others' and verifies Creator's order
    await assert.rejects(
      () =>
        mediator.send({
          type: ENROLLMENT_COMMAND_TYPES.VERIFY_PAYMENT_ORDER,
          actorId: creatorReg.user.id,
          actorRole: creatorReg.user.role,
          orderId: pendingOrderId,
          verificationNote: 'Creator tidak boleh ACC sendiri',
        } satisfies VerifyPaymentOrderCommand),
      /Hanya Admin/i
    );

    const adminOwnOrdersBefore = await mediator.query<PaginatedPaymentOrdersResult>({
      type: ENROLLMENT_QUERY_TYPES.LIST_PAYMENT_ORDERS,
      actorId: adminReg.user.id,
      actorRole: USER_ROLES.ADMIN,
      scope: 'own',
      status: 'ALL',
      page: 1,
      pageSize: 20,
    } satisfies ListPaymentOrdersQuery);
    assert.equal(adminOwnOrdersBefore.totalItems, 0);
    assert.ok(adminOwnOrdersBefore.otherCreatorsPendingCount >= 1);

    const adminOthersOrders = await mediator.query<PaginatedPaymentOrdersResult>({
      type: ENROLLMENT_QUERY_TYPES.LIST_PAYMENT_ORDERS,
      actorId: adminReg.user.id,
      actorRole: USER_ROLES.ADMIN,
      scope: 'others',
      creatorFilterId: creatorReg.user.id,
      status: 'PENDING',
      page: 1,
      pageSize: 20,
    } satisfies ListPaymentOrdersQuery);
    assert.equal(adminOthersOrders.totalItems, 1);
    assert.equal(adminOthersOrders.items[0].id, pendingOrderId);
    assert.equal(
      adminOthersOrders.items[0].paymentProofUrl,
      `payment-proofs/order-${pendingOrderId}-rev2.pdf`
    );

    const verified = await mediator.send<VerifyPaymentOrderResult>({
      type: ENROLLMENT_COMMAND_TYPES.VERIFY_PAYMENT_ORDER,
      actorId: adminReg.user.id,
      actorRole: USER_ROLES.ADMIN,
      orderId: pendingOrderId,
      verificationNote: 'Transfer Mandiri ke Admin cocok',
    } satisfies VerifyPaymentOrderCommand);
    assert.equal(verified.order.status, 'VERIFIED');
    assert.equal(verified.order.payoutStatus, PAYOUT_STATUSES.UNPAID);
    assert.equal(verified.order.payoutAmountIdr, 95000);
    assert.equal(verified.enrollment.accessType, 'PAID_VERIFIED');
    assert.equal(verified.emailLog.recipientEmail, learnerReg.user.email);
    assert.ok(verified.emailLog.subject.includes('Pembayaran Terverifikasi'));
    assert.ok(verified.emailLog.htmlBody.includes('Transfer Mandiri ke Admin cocok'));
    assert.ok(verified.emailLog.htmlBody.includes('Biaya Aplikasi (10%)'));
    assert.ok(verified.emailLog.htmlBody.includes('104.500'));
    assert.ok(verified.emailLog.htmlBody.includes(`/belajar/${course.slug}`));
    assert.equal(verified.order.latestEmailLogId, verified.emailLog.id);

    const latestVerifiedEmail = await mediator.query<EmailLogEntity | null>({
      type: ENROLLMENT_QUERY_TYPES.GET_EMAIL_LOG_BY_ORDER,
      actorId: adminReg.user.id,
      actorRole: USER_ROLES.ADMIN,
      orderId: pendingOrderId,
    } satisfies GetEmailLogByOrderQuery);
    assert.equal(latestVerifiedEmail?.id, verified.emailLog.id);

    // Re-verifying an already verified order is rejected cleanly without duplicate email
    await assert.rejects(
      () =>
        mediator.send({
          type: ENROLLMENT_COMMAND_TYPES.VERIFY_PAYMENT_ORDER,
          actorId: adminReg.user.id,
          actorRole: USER_ROLES.ADMIN,
          orderId: pendingOrderId,
        } satisfies VerifyPaymentOrderCommand),
      /sudah diverifikasi/i
    );

    // 7b. Creator Payout Tracking & Disbursement: appears as UNPAID -> Admin disburses -> PAID + Creator email
    const unpaidPayoutsAdmin = await mediator.query<PaginatedPayoutOrdersResult>({
      type: ENROLLMENT_QUERY_TYPES.LIST_CREATOR_PAYOUTS,
      actorId: adminReg.user.id,
      actorRole: USER_ROLES.ADMIN,
      creatorFilterId: creatorReg.user.id,
      payoutFilter: 'UNPAID',
      page: 1,
      pageSize: 10,
    } satisfies ListCreatorPayoutsQuery);
    assert.equal(unpaidPayoutsAdmin.totalItems, 1);
    assert.equal(unpaidPayoutsAdmin.items[0].id, pendingOrderId);
    assert.equal(unpaidPayoutsAdmin.items[0].creatorPayoutBankName, 'Bank Syariah Indonesia (BSI)');
    assert.equal(unpaidPayoutsAdmin.items[0].creatorPayoutAccountNumber, '7190028831');
    assert.equal(unpaidPayoutsAdmin.summary.unpaidCount, 1);
    assert.equal(unpaidPayoutsAdmin.summary.unpaidAmountIdr, 95000);
    assert.equal(unpaidPayoutsAdmin.summary.totalPlatformFeeIdr, 9500);

    const creatorOwnPayouts = await mediator.query<PaginatedPayoutOrdersResult>({
      type: ENROLLMENT_QUERY_TYPES.LIST_CREATOR_PAYOUTS,
      actorId: creatorReg.user.id,
      actorRole: creatorReg.user.role,
      payoutFilter: 'ALL',
      page: 1,
      pageSize: 10,
    } satisfies ListCreatorPayoutsQuery);
    assert.equal(creatorOwnPayouts.totalItems, 1);
    assert.equal(creatorOwnPayouts.summary.unpaidAmountIdr, 95000);

    await assert.rejects(
      () =>
        mediator.send({
          type: ENROLLMENT_COMMAND_TYPES.DISBURSE_CREATOR_PAYOUT,
          actorId: creatorReg.user.id,
          actorRole: creatorReg.user.role,
          orderId: pendingOrderId,
          payoutNote: 'Creator coba cairkan sendiri',
        } satisfies DisburseCreatorPayoutCommand),
      /Hanya Admin/i
    );

    const disbursed = await mediator.send<DisburseCreatorPayoutResult>({
      type: ENROLLMENT_COMMAND_TYPES.DISBURSE_CREATOR_PAYOUT,
      actorId: adminReg.user.id,
      actorRole: USER_ROLES.ADMIN,
      orderId: pendingOrderId,
      payoutNote: 'Transfer pencairan BSI Ref #PY-001',
      payoutProofUrl: `payout-proofs/payout-${pendingOrderId}.jpg`,
    } satisfies DisburseCreatorPayoutCommand);
    assert.equal(disbursed.order.payoutStatus, PAYOUT_STATUSES.PAID);
    assert.equal(disbursed.order.payoutAmountIdr, 95000);
    assert.equal(disbursed.order.payoutNote, 'Transfer pencairan BSI Ref #PY-001');
    assert.equal(disbursed.order.payoutProofUrl, `payout-proofs/payout-${pendingOrderId}.jpg`);
    assert.ok(disbursed.order.payoutAt instanceof Date);
    assert.equal(disbursed.emailLog?.recipientEmail, creatorReg.user.email);
    assert.ok(disbursed.emailLog?.htmlBody.includes('95.000'));
    assert.ok(disbursed.emailLog?.htmlBody.includes('7190028831'));

    await assert.rejects(
      () =>
        mediator.send({
          type: ENROLLMENT_COMMAND_TYPES.DISBURSE_CREATOR_PAYOUT,
          actorId: adminReg.user.id,
          actorRole: USER_ROLES.ADMIN,
          orderId: pendingOrderId,
        } satisfies DisburseCreatorPayoutCommand),
      /sudah dicairkan/i
    );

    const paidPayoutsAdmin = await mediator.query<PaginatedPayoutOrdersResult>({
      type: ENROLLMENT_QUERY_TYPES.LIST_CREATOR_PAYOUTS,
      actorId: adminReg.user.id,
      actorRole: USER_ROLES.ADMIN,
      creatorFilterId: creatorReg.user.id,
      payoutFilter: 'PAID',
      page: 1,
      pageSize: 10,
    } satisfies ListCreatorPayoutsQuery);
    assert.equal(paidPayoutsAdmin.totalItems, 1);
    assert.equal(paidPayoutsAdmin.summary.unpaidCount, 0);
    assert.equal(paidPayoutsAdmin.summary.paidCount, 1);
    assert.equal(paidPayoutsAdmin.summary.paidAmountIdr, 95000);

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
      actorId: adminReg.user.id,
      actorRole: USER_ROLES.ADMIN,
      orderId: cancelCheckout.order.id,
      verificationNote: 'Dibatalkan oleh admin uji',
    } satisfies RejectPaymentOrderCommand);
    assert.equal(cancelled.order.status, 'CANCELLED');
    assert.equal(cancelled.emailLog.recipientEmail, learner2.user.email);
    assert.ok(cancelled.emailLog.subject.includes('Pembayaran Dibatalkan'));
    assert.ok(cancelled.emailLog.htmlBody.includes('Dibatalkan oleh admin uji'));
    assert.ok(cancelled.emailLog.htmlBody.includes(`/pelatihan/${course.slug}`));
    assert.equal(cancelled.order.latestEmailLogId, cancelled.emailLog.id);

    const latestRejectedEmail = await mediator.query<EmailLogEntity | null>({
      type: ENROLLMENT_QUERY_TYPES.GET_EMAIL_LOG_BY_ORDER,
      actorId: adminReg.user.id,
      actorRole: USER_ROLES.ADMIN,
      orderId: cancelCheckout.order.id,
    } satisfies GetEmailLogByOrderQuery);
    assert.equal(latestRejectedEmail?.id, cancelled.emailLog.id);

    // Re-rejecting an already cancelled order is rejected cleanly without duplicate email
    const cancelledOrderId = cancelCheckout.order.id;
    await assert.rejects(
      () =>
        mediator.send({
          type: ENROLLMENT_COMMAND_TYPES.REJECT_PAYMENT_ORDER,
          actorId: adminReg.user.id,
          actorRole: USER_ROLES.ADMIN,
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

    // 10b. Admin isolation: Admin ONLY sees & manages own courses, bank accounts, and "Pelatihan Saya",
    //      while cross-creator access is strictly limited to manual verification (scope='others'/'all') & payouts!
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

    // Verifikasi Pembayaran Manual default scope='own' stays isolated to Admin's own courses
    const adminOrdersOwn = await mediator.query<PaginatedPaymentOrdersResult>({
      type: ENROLLMENT_QUERY_TYPES.LIST_PAYMENT_ORDERS,
      actorId: adminReg.user.id,
      actorRole: USER_ROLES.ADMIN,
      scope: 'own',
      status: 'ALL',
      page: 1,
      pageSize: 20,
    } satisfies ListPaymentOrdersQuery);
    assert.equal(adminOrdersOwn.totalItems, 0);
    assert.equal(adminOrdersOwn.items.length, 0);

    // Creator cannot view another Creator's payment orders even if passing scope='others'
    const creatorForcedScope = await mediator.query<PaginatedPaymentOrdersResult>({
      type: ENROLLMENT_QUERY_TYPES.LIST_PAYMENT_ORDERS,
      actorId: creatorReg.user.id,
      actorRole: USER_ROLES.CREATOR,
      scope: 'others',
      status: 'ALL',
      page: 1,
      pageSize: 20,
    } satisfies ListPaymentOrdersQuery);
    assert.equal(creatorForcedScope.scope, 'own');
    assert.equal(creatorForcedScope.totalItems, 3);

    // Konfigurasi Rekening Bank: Admin sees ONLY own bank accounts & cannot delete creatorReg's bank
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

    const publishedDetailsAfterDelete = await mediator.query<CourseDetail[]>({
      type: COURSE_QUERY_TYPES.LIST_PUBLISHED_DETAILS,
    } satisfies ListPublishedCourseDetailsQuery);
    assert.equal(
      publishedDetailsAfterDelete.some((c) => c.id === course.id),
      false
    );
  });
});

describe('Dynamic XML Sitemap & SEO/GEO Metadata Builders', () => {
  const origin = 'https://akademicendekia.com';

  const samplePaidCourse: CourseDetail = {
    id: 101,
    creatorId: 5,
    creatorName: 'Dr. Asep & Tim <Riset>',
    creatorProfession: 'Dosen Sistem Informasi',
    slug: 'publikasi-sinta-2026',
    title: 'Publikasi Ilmiah Sinta & Scopus',
    subtitle: 'Panduan menulis artikel ilmiah hingga terbit di jurnal terakreditasi.',
    description: 'Pelatihan terstruktur mengenai strategi riset, penulisan manuskrip, dan submit jurnal.',
    levelLabel: 'Menengah',
    thumbnailUrl: '/uploads/thumbnails/sinta-cover.jpg',
    pricingType: PRICING_TYPES.PAID,
    priceIdr: 100000,
    isPublished: true,
    deletedAt: null,
    moduleCount: 1,
    lessonCount: 3,
    freePreviewCount: 2,
    totalDurationSeconds: 1850,
    effectiveBankAccount: null,
    effectiveBankAccounts: [],
    courseBankAccount: null,
    createdAt: new Date('2026-12-01T08:00:00Z'),
    updatedAt: new Date('2026-12-20T10:30:00Z'),
    modules: [
      {
        id: 11,
        courseId: 101,
        title: 'Strategi Penulisan & Submit',
        sortOrder: 1,
        lessons: [
          {
            id: 201,
            moduleId: 11,
            courseId: 101,
            title: 'Preview Gratis: Anatomi Artikel',
            summary: '<p>Membedah struktur <strong>IMRAD</strong> &amp; abstrak.</p>',
            videoUrl: '/uploads/videos/preview-free.mp4',
            durationSeconds: 420,
            isFreePreview: true,
            sortOrder: 1,
            createdAt: new Date('2026-12-02T08:00:00Z'),
          },
          {
            id: 202,
            moduleId: 11,
            courseId: 101,
            title: 'Preview YouTube: Cek Jurnal Sinta',
            summary: '<p>Cara memeriksa akreditasi jurnal.</p>',
            videoUrl: 'https://youtu.be/dQw4w9WgXcQ',
            durationSeconds: 310,
            isFreePreview: true,
            sortOrder: 2,
            createdAt: new Date('2026-12-03T08:00:00Z'),
          },
          {
            id: 203,
            moduleId: 11,
            courseId: 101,
            title: 'Materi Berbayar: Revisi Reviewer',
            summary: '<p>Teknik menjawab catatan reviewer dengan tepat.</p>',
            videoUrl: '/uploads/videos/secret-paid-lesson.mp4',
            durationSeconds: 1120,
            isFreePreview: false,
            sortOrder: 3,
            createdAt: new Date('2026-12-04T08:00:00Z'),
          },
        ],
      },
    ],
  };

  const sampleDeletedCourse: CourseDetail = {
    ...samplePaidCourse,
    id: 102,
    slug: 'arsip-rahasia',
    title: 'Kelas Arsip',
    deletedAt: new Date('2026-12-15T00:00:00Z'),
  };

  const sampleDraftCourse: CourseDetail = {
    ...samplePaidCourse,
    id: 103,
    slug: 'draft-belum-tayang',
    title: 'Kelas Draft',
    isPublished: false,
  };

  it('resolves canonical site origin and blocks private or unsafe asset URLs', () => {
    assert.equal(
      resolveSiteOrigin(new URL('http://127.0.0.1:4322/sitemap.xml'), 'https://akademicendekia.com/'),
      'https://akademicendekia.com'
    );
    assert.equal(
      resolveSiteOrigin(new URL('https://akademicendekia.com/sitemap.xml'), 'http://localhost:4321'),
      'https://akademicendekia.com'
    );
    assert.equal(resolveAbsoluteUrl('/storage/payment-proofs/secret.jpg', origin), null);
    assert.equal(resolveAbsoluteUrl('/api/orders/12/proof', origin), null);
    assert.equal(resolveAbsoluteUrl('javascript:alert(1)', origin), null);
    assert.equal(
      resolveAbsoluteUrl('/uploads/thumbnails/a.jpg', origin),
      'https://akademicendekia.com/uploads/thumbnails/a.jpg'
    );
    assert.equal(escapeXml(`A & B <C> "D" 'E'`), 'A &amp; B &lt;C&gt; &quot;D&quot; &apos;E&apos;');
  });

  it('generates valid dynamic XML sitemaps for index, pages, images, videos, and robots.txt', () => {
    const courses = [samplePaidCourse, sampleDeletedCourse, sampleDraftCourse];

    const indexXml = buildSitemapIndexXml(origin, [
      { path: '/sitemap-pages.xml', lastModified: samplePaidCourse.updatedAt },
      { path: '/sitemap-images.xml', lastModified: samplePaidCourse.updatedAt },
      { path: '/sitemap-videos.xml', lastModified: samplePaidCourse.updatedAt },
    ]);
    assert.ok(indexXml.includes('<sitemapindex xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">'));
    assert.ok(indexXml.includes('<loc>https://akademicendekia.com/sitemap-pages.xml</loc>'));
    assert.ok(indexXml.includes('<loc>https://akademicendekia.com/sitemap-images.xml</loc>'));
    assert.ok(indexXml.includes('<loc>https://akademicendekia.com/sitemap-videos.xml</loc>'));
    assert.ok(indexXml.includes('<lastmod>2026-12-20T10:30:00Z</lastmod>'));

    const pagesXml = buildPagesSitemapXml(origin, courses);
    assert.ok(pagesXml.includes('<loc>https://akademicendekia.com/</loc>'));
    assert.ok(pagesXml.includes('<loc>https://akademicendekia.com/pelatihan/publikasi-sinta-2026</loc>'));
    assert.ok(pagesXml.includes('<loc>https://akademicendekia.com/belajar/publikasi-sinta-2026</loc>'));
    assert.ok(!pagesXml.includes('arsip-rahasia'));
    assert.ok(!pagesXml.includes('draft-belum-tayang'));
    assert.ok(!pagesXml.includes('/studio'));

    const imagesXml = buildImagesSitemapXml(origin, courses, [
      {
        path: '/images/illustrations/hero-learner-hexagon.jpg',
        title: 'Hero Akademi Cendekia',
        caption: 'Belajar mandiri terstruktur',
      },
    ]);
    assert.ok(imagesXml.includes('xmlns:image="http://www.google.com/schemas/sitemap-image/1.1"'));
    assert.ok(imagesXml.includes('<image:loc>https://akademicendekia.com/images/illustrations/hero-learner-hexagon.jpg</image:loc>'));
    assert.ok(imagesXml.includes('<image:loc>https://akademicendekia.com/uploads/thumbnails/sinta-cover.jpg</image:loc>'));
    assert.ok(!imagesXml.includes('arsip-rahasia'));

    const videosXml = buildVideosSitemapXml(origin, courses);
    assert.ok(videosXml.includes('xmlns:video="http://www.google.com/schemas/sitemap-video/1.1"'));
    assert.ok(videosXml.includes('<loc>https://akademicendekia.com/belajar/publikasi-sinta-2026</loc>'));
    assert.ok(videosXml.includes('<video:content_loc>https://akademicendekia.com/uploads/videos/preview-free.mp4</video:content_loc>'));
    assert.ok(videosXml.includes('<video:requires_subscription>no</video:requires_subscription>'));
    assert.ok(videosXml.includes('<video:player_loc>https://www.youtube.com/embed/dQw4w9WgXcQ</video:player_loc>'));
    assert.ok(!videosXml.includes('secret-paid-lesson.mp4'));
    assert.ok(videosXml.includes('<video:player_loc>https://akademicendekia.com/belajar/publikasi-sinta-2026?lesson=203</video:player_loc>'));
    assert.ok(videosXml.includes('<video:requires_subscription>yes</video:requires_subscription>'));
    assert.ok(videosXml.includes('Dr. Asep &amp; Tim &lt;Riset&gt;'));

    const robots = buildRobotsTxt(origin);
    assert.ok(robots.includes('Sitemap: https://akademicendekia.com/sitemap.xml'));
    assert.ok(robots.includes('Disallow: /api/'));
    assert.ok(robots.includes('Disallow: /studio'));
    assert.ok(robots.includes('User-agent: GPTBot'));
    assert.ok(robots.includes('User-agent: PerplexityBot'));
    assert.ok(robots.includes('User-agent: ia_archiver\nDisallow: /'));
    assert.ok(robots.includes('User-agent: archive.org_bot\nDisallow: /'));
    assert.ok(robots.includes('User-agent: CCBot\nDisallow: /'));
  });

  it('builds grounded SEO & GEO descriptions and safe JSON-LD for /pelatihan/* and /belajar/*', () => {
    assert.equal(toIso8601Duration(3725), 'PT1H2M5S');
    assert.equal(toIso8601Duration(0), 'PT0S');

    const detailSeo = buildCourseDetailSeoGeo(samplePaidCourse, origin);
    assert.ok(detailSeo.seoDescription.length <= 160);
    assert.ok(detailSeo.seoDescription.includes('Publikasi Ilmiah Sinta & Scopus'));
    assert.ok(detailSeo.geoDescription.includes('10%'));
    assert.ok(detailSeo.geoDescription.includes('110.000'));
    assert.equal(detailSeo.canonicalUrl, 'https://akademicendekia.com/pelatihan/publikasi-sinta-2026');
    assert.ok(detailSeo.robots.includes('index, follow, noarchive'));
    assert.ok(detailSeo.geoKeyFacts.length >= 6);
    assert.equal(detailSeo.geoFaqItems.length, 4);
    assert.equal(detailSeo.jsonLd.length, 3);
    assert.equal(detailSeo.jsonLd[0]['@type'], 'Course');
    assert.equal(detailSeo.jsonLd[1]['@type'], 'BreadcrumbList');
    assert.equal(detailSeo.jsonLd[2]['@type'], 'FAQPage');

    const classroomSeo = buildClassroomSeoGeo(
      samplePaidCourse,
      origin,
      samplePaidCourse.modules[0].lessons[0]
    );
    assert.ok(classroomSeo.seoDescription.length <= 160);
    assert.ok(classroomSeo.seoDescription.includes('Preview Gratis: Anatomi Artikel'));
    assert.ok(classroomSeo.geoDescription.includes('Akademi Cendekia'));
    assert.equal(classroomSeo.canonicalUrl, 'https://akademicendekia.com/belajar/publikasi-sinta-2026');
    assert.equal(classroomSeo.jsonLd[0]['@type'], 'LearningResource');
    const serializedClassroomLd = serializeJsonLd(classroomSeo.jsonLd);
    assert.ok(!serializedClassroomLd.includes('secret-paid-lesson.mp4'));
    assert.ok(serializedClassroomLd.includes('preview-free.mp4'));
    assert.ok(!serializedClassroomLd.includes('<Riset>'));
    assert.ok(serializedClassroomLd.includes('\\u003cRiset\\u003e'));

    const archivedSeo = buildCourseDetailSeoGeo(sampleDeletedCourse, origin);
    assert.equal(archivedSeo.robots, 'noindex, nofollow, noarchive');

    const landingSeo = buildLandingSeoGeo(origin, [samplePaidCourse], [
      { question: 'Apakah ada sertifikat?', answer: 'Ya, sertifikat resmi berkode unik.' },
    ]);
    assert.equal(landingSeo.canonicalUrl, origin);
    assert.equal(landingSeo.jsonLd.length, 4);
    assert.ok(!serializeJsonLd({ x: '</script><script>alert(1)</script>' }).includes('</script>'));
  });

  it('obfuscates Astro and Svelte public runtime markers consistently across HTML, CSS, and JS', () => {
    const rawHtml =
      '<style>astro-island,astro-slot,astro-static-slot{display:contents}</style>' +
      '<script>(self.Astro||(self.Astro={})).load=e;window.dispatchEvent(new Event("astro:load"));if(Astro[c]===void 0){window.addEventListener(`astro:${c}`,fn)}</script>' +
      '<section data-astro-cid-3ef6ksr2><astro-island ssr><template data-astro-template></template></astro-island></section>';
    const cleanHtml = obfuscateHtmlStackMarkers(rawHtml);
    assert.ok(!/astro/i.test(cleanHtml));
    assert.ok(cleanHtml.includes('<ui-island ssr>'));
    assert.ok(cleanHtml.includes('data-c-3ef6ksr2'));
    assert.ok(cleanHtml.includes('self.__UI__'));
    assert.ok(cleanHtml.includes('__UI__[c]'));

    const cleanCss = obfuscateClientCssMarkers('.hero[data-astro-cid-3ef6ksr2]{color:red}');
    assert.equal(cleanCss, '.hero[data-c-3ef6ksr2]{color:red}');

    const cleanJs = obfuscateClientJsMarkers(
      '((globalThis.__svelte??={}).v??=new Set).add(5);e.addEventListener("astro:unmount",fn);`<astro-slot>${x}</astro-slot>`;createPolicy("svelte-trusted-html",{createHTML:e=>e});throw new Error("https://svelte.dev/e/hydration_failed")'
    );
    assert.ok(!/svelte|astro/i.test(cleanJs));
    assert.ok(cleanJs.includes('globalThis.__ui_rt'));
    assert.ok(cleanJs.includes('ui-trusted-html'));
    assert.ok(cleanJs.includes('ui:unmount'));
    assert.ok(cleanJs.includes('<ui-slot>'));
  });
});
