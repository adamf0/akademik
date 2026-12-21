<script lang="ts">
  import Icon from '@/components/icons/Icon.svelte';
  import CreatorOnboardingSection from '@/components/svelte/CreatorOnboardingSection.svelte';
  import LessonRichTextEditor from '@/components/svelte/LessonRichTextEditor.svelte';
  import {
    needsCreatorOnboarding,
    type PublicUser,
  } from '@/modules/auth/domain/User';
  import {
    COURSE_LEVELS,
    DEFAULT_COURSE_THUMBNAIL,
    DEFAULT_COURSE_THUMBNAILS,
    EMAIL_DELIVERY_STATUSES,
    INDONESIAN_BANKS,
    MAX_PAYMENT_PROOF_BYTES,
    MAX_VIDEO_UPLOAD_BYTES,
    PAYMENT_STATUS_LABELS,
    PAYMENT_STATUSES,
    PAYOUT_STATUS_LABELS,
    PAYOUT_STATUSES,
    PLATFORM_FEE_PERCENT,
    PRICING_LABELS,
    PRICING_TYPES,
    USER_ROLES,
    VIDEO_SOURCE_TYPES,
    type PricingType,
    type VideoSourceType,
  } from '@/shared/constants/platform';
  import {
    buildPaginationPages,
    buildWhatsAppUrl,
    calculatePaymentBreakdown,
    combineDurationSeconds,
    formatDateTimeIndonesia,
    formatDurationSeconds,
    formatFileSize,
    formatRupiah,
    formatRupiahInput,
    formatUploadSpeed,
    parseGoogleDriveFileId,
    parseRupiahInput,
    parseVimeoVideoId,
    parseYouTubeVideoId,
    splitDurationSeconds,
  } from '@/shared/utils/formatters';
  import {
    uploadVideoInChunks,
    type ChunkUploadProgress,
  } from '@/shared/utils/chunkedUpload';
  import type {
    CourseDetail,
    CourseLessonEntity,
    CourseModuleEntity,
    CreatorBankAccountEntity,
  } from '@/modules/course/domain/Course';
  import type {
    CreatorOptionSummary,
    PaginatedPaymentOrdersResult,
    PaginatedPayoutOrdersResult,
    PaymentOrderEntity,
    PaymentOrderFilterStatus,
    PaymentOrderScope,
    PaymentOrderStatusCounts,
    PayoutFilterStatus,
    PayoutSummaryMetrics,
  } from '@/modules/enrollment/domain/Enrollment';

  interface Props {
    initialProfile: PublicUser;
    initialBankAccounts: CreatorBankAccountEntity[];
    initialCourses: CourseDetail[];
    initialOrdersPage: PaginatedPaymentOrdersResult;
    initialPayoutsPage: PaginatedPayoutOrdersResult;
  }

  let {
    initialProfile,
    initialBankAccounts,
    initialCourses,
    initialOrdersPage,
    initialPayoutsPage,
  }: Props = $props();

  let profile = $state<PublicUser>(initialProfile);
  const isAdmin = $derived(profile.role === USER_ROLES.ADMIN);
  let onboardingJustCompleted = $state(false);
  let activeTab = $state<'payments' | 'payouts' | 'courses' | 'bank'>(
    initialOrdersPage.counts.PENDING > 0 ||
      (initialProfile.role === USER_ROLES.ADMIN &&
        initialOrdersPage.otherCreatorsPendingCount > 0)
      ? 'payments'
      : 'courses'
  );

  // Bank Accounts Config State (mendukung banyak rekening tujuan)
  let bankAccounts = $state<CreatorBankAccountEntity[]>(initialBankAccounts);
  let editingBankId = $state<number | null>(null);
  let bankName = $state<string>('');
  let accountNumber = $state('');
  let accountHolderName = $state('');
  let bankIsPrimary = $state(initialBankAccounts.length === 0);
  let savingBank = $state(false);
  let bankFeedback = $state('');
  let bankError = $state('');

  const showCreatorOnboarding = $derived(
    needsCreatorOnboarding(profile, bankAccounts.length)
  );

  // Courses & Curriculum State
  let courses = $state<CourseDetail[]>(initialCourses);
  let selectedCourseId = $state<number | null>(initialCourses[0]?.id ?? null);
  let showCourseForm = $state(initialCourses.length === 0);
  let editingCourseId = $state<number | null>(null);
  let courseFormEl = $state<HTMLFormElement | null>(null);

  // Course Create / Edit Form Fields
  let cTitle = $state('');
  let cSubtitle = $state('');
  let cDescription = $state('');
  let cLevel = $state<string>(COURSE_LEVELS[0]);
  let cThumbnail = $state<string>('');
  let uploadingThumbnail = $state(false);
  let cPricingType = $state<PricingType>(PRICING_TYPES.PAID);
  let cPriceIdr = $state<number>(99000);
  let cPriceDisplay = $state<string>(formatRupiahInput(99000));
  let cTouched = $state({
    title: false,
    subtitle: false,
    description: false,
    priceIdr: false,
  });
  let cSubmitAttempted = $state(false);
  let cServerFieldErrors = $state<Partial<Record<'title' | 'subtitle' | 'description' | 'priceIdr', string>>>({});
  let savingCourse = $state(false);
  let courseFeedback = $state('');
  let courseError = $state('');
  const coursePriceBreakdown = $derived(
    calculatePaymentBreakdown(cPricingType === PRICING_TYPES.FREE ? 0 : cPriceIdr)
  );

  const COURSE_FIELD_RULES = {
    titleMin: 5,
    titleMax: 200,
    subtitleMin: 10,
    subtitleMax: 320,
    descriptionMin: 20,
    descriptionMax: 5000,
    minPaidPrice: 10000,
  } as const;

  const cTitleLen = $derived(cTitle.trim().length);
  const cSubtitleLen = $derived(cSubtitle.trim().length);
  const cDescriptionLen = $derived(cDescription.trim().length);

  const courseRawFieldErrors = $derived.by(() => {
    const errors: Partial<Record<'title' | 'subtitle' | 'description' | 'priceIdr', string>> = {};
    if (cTitleLen === 0) {
      errors.title = `Judul pelatihan wajib diisi (minimal ${COURSE_FIELD_RULES.titleMin} karakter).`;
    } else if (cTitleLen < COURSE_FIELD_RULES.titleMin) {
      errors.title = `Judul pelatihan minimal ${COURSE_FIELD_RULES.titleMin} karakter (kurang ${COURSE_FIELD_RULES.titleMin - cTitleLen} karakter lagi).`;
    } else if (cTitleLen > COURSE_FIELD_RULES.titleMax) {
      errors.title = `Judul pelatihan maksimal ${COURSE_FIELD_RULES.titleMax} karakter.`;
    }

    if (cSubtitleLen === 0) {
      errors.subtitle = `Ringkasan singkat wajib diisi (minimal ${COURSE_FIELD_RULES.subtitleMin} karakter).`;
    } else if (cSubtitleLen < COURSE_FIELD_RULES.subtitleMin) {
      errors.subtitle = `Ringkasan singkat minimal ${COURSE_FIELD_RULES.subtitleMin} karakter (kurang ${COURSE_FIELD_RULES.subtitleMin - cSubtitleLen} karakter lagi).`;
    } else if (cSubtitleLen > COURSE_FIELD_RULES.subtitleMax) {
      errors.subtitle = `Ringkasan singkat maksimal ${COURSE_FIELD_RULES.subtitleMax} karakter.`;
    }

    if (cDescriptionLen === 0) {
      errors.description = `Deskripsi lengkap pelatihan wajib diisi (minimal ${COURSE_FIELD_RULES.descriptionMin} karakter).`;
    } else if (cDescriptionLen < COURSE_FIELD_RULES.descriptionMin) {
      errors.description = `Deskripsi lengkap pelatihan minimal ${COURSE_FIELD_RULES.descriptionMin} karakter (kurang ${COURSE_FIELD_RULES.descriptionMin - cDescriptionLen} karakter lagi).`;
    } else if (cDescriptionLen > COURSE_FIELD_RULES.descriptionMax) {
      errors.description = `Deskripsi lengkap pelatihan maksimal ${COURSE_FIELD_RULES.descriptionMax.toLocaleString('id-ID')} karakter.`;
    }

    if (cPricingType === PRICING_TYPES.PAID && cPriceIdr < COURSE_FIELD_RULES.minPaidPrice) {
      errors.priceIdr = `Harga pelatihan berbayar minimal ${formatRupiah(COURSE_FIELD_RULES.minPaidPrice)}.`;
    }
    return errors;
  });

  const courseVisibleErrors = $derived({
    title:
      cServerFieldErrors.title ??
      (cTouched.title || cSubmitAttempted ? courseRawFieldErrors.title : undefined),
    subtitle:
      cServerFieldErrors.subtitle ??
      (cTouched.subtitle || cSubmitAttempted ? courseRawFieldErrors.subtitle : undefined),
    description:
      cServerFieldErrors.description ??
      (cTouched.description || cSubmitAttempted ? courseRawFieldErrors.description : undefined),
    priceIdr:
      cServerFieldErrors.priceIdr ??
      (cTouched.priceIdr || cSubmitAttempted ? courseRawFieldErrors.priceIdr : undefined),
  });

  // Module & Lesson Form Fields
  let newModuleTitle = $state('');
  let addingModule = $state(false);
  let editingModuleId = $state<number | null>(null);
  let editingModuleTitle = $state('');
  let savingModuleId = $state<number | null>(null);

  let editingLessonId = $state<number | null>(null);
  let lessonFormEl: HTMLFormElement | null = null;
  let lessonModuleId = $state<number>(0);
  let lessonTitle = $state('');
  let lessonSummary = $state('');
  let lessonSourceType = $state<VideoSourceType>(VIDEO_SOURCE_TYPES.UPLOAD);
  let selectedVideoFile = $state<File | null>(null);
  let localVideoPreviewUrl = $state('');
  let uploadedVideoUrl = $state('');
  let uploadProgress = $state<ChunkUploadProgress | null>(null);
  let uploadAbortController: AbortController | null = null;
  let youtubeUrlInput = $state('');
  let youtubeWarning = $state('');
  let youtubeWarningSource = $state<'' | 'server' | 'player'>('');
  let youtubeShowGuideCta = $state(false);
  let youtubePreviewRefreshTick = $state(0);
  let ytIframeEl = $state<HTMLIFrameElement | null>(null);
  let otherVideoUrlInput = $state('');
  let otherVideoWarning = $state('');
  let otherShowDriveGuideCta = $state(false);
  let otherPreviewRefreshTick = $state(0);
  let otherPreviewFailed = $state(false);
  let lessonHours = $state<number>(0);
  let lessonMinutes = $state<number>(0);
  let lessonSeconds = $state<number>(0);
  let detectingDuration = $state(false);
  let durationSourceMode = $state<'auto' | 'manual'>('manual');
  let durationStatusNote = $state('');
  let lastProbedUrl = '';
  let lessonIsFreePreview = $state(false);
  let showLessonBuilder = $state(false);
  let uploadingVideo = $state(false);
  let addingLesson = $state(false);
  let togglingLessonId = $state<number | null>(null);

  const totalLessonDurationSeconds = $derived(
    combineDurationSeconds(lessonHours, lessonMinutes, lessonSeconds)
  );
  const parsedYouTubeId = $derived(parseYouTubeVideoId(youtubeUrlInput));
  const ytStudioDirectEditUrl = $derived(
    parsedYouTubeId
      ? `https://studio.youtube.com/video/${parsedYouTubeId}/edit`
      : 'https://studio.youtube.com'
  );
  const youtubeEmbedSrc = $derived.by(() => {
    if (!parsedYouTubeId) return '';
    const params = new URLSearchParams({ enablejsapi: '1', rel: '0' });
    if (typeof window !== 'undefined' && window.location?.origin) {
      params.set('origin', window.location.origin);
    }
    return `https://www.youtube.com/embed/${parsedYouTubeId}?${params.toString()}`;
  });
  const parsedOtherVimeoId = $derived(parseVimeoVideoId(otherVideoUrlInput));
  const parsedOtherDriveId = $derived(parseGoogleDriveFileId(otherVideoUrlInput));
  const canPreviewOtherDirectVideo = $derived(
    Boolean(otherVideoUrlInput.trim()) &&
      !parsedOtherVimeoId &&
      !parsedOtherDriveId &&
      !parseYouTubeVideoId(otherVideoUrlInput)
  );

  // Payments, Scope, Filter Tabs, Pagination & Email Preview State
  let orders = $state<PaymentOrderEntity[]>(initialOrdersPage.items);
  let paymentFilter = $state<PaymentOrderFilterStatus>(initialOrdersPage.statusFilter);
  let paymentScope = $state<PaymentOrderScope>(initialOrdersPage.scope);
  let paymentCreatorFilterId = $state<number | null>(initialOrdersPage.creatorFilterId);
  let paymentPage = $state<number>(initialOrdersPage.page);
  let paymentPageSize = $state<number>(initialOrdersPage.pageSize);
  let paymentTotalItems = $state<number>(initialOrdersPage.totalItems);
  let paymentTotalPages = $state<number>(initialOrdersPage.totalPages);
  let paymentCounts = $state<PaymentOrderStatusCounts>(initialOrdersPage.counts);
  let ownPendingCount = $state<number>(
    initialOrdersPage.scope === 'own' ? initialOrdersPage.counts.PENDING : 0
  );
  let otherCreatorsPendingCount = $state<number>(initialOrdersPage.otherCreatorsPendingCount);
  let otherCreatorsTotalCount = $state<number>(initialOrdersPage.otherCreatorsTotalCount);
  let paymentAvailableCreators = $state<CreatorOptionSummary[]>(
    initialOrdersPage.availableCreators
  );
  let loadingPayments = $state(false);
  let processingOrderId = $state<number | null>(null);
  let paymentFeedback = $state('');
  let paymentError = $state('');

  // Creator Payouts State (Tab Pencairan Creator / Dana)
  let payoutOrders = $state<PaymentOrderEntity[]>(initialPayoutsPage.items);
  let payoutFilter = $state<PayoutFilterStatus>(initialPayoutsPage.payoutFilter);
  let payoutCreatorFilterId = $state<number | null>(initialPayoutsPage.creatorFilterId);
  let payoutPage = $state<number>(initialPayoutsPage.page);
  let payoutPageSize = $state<number>(initialPayoutsPage.pageSize);
  let payoutTotalItems = $state<number>(initialPayoutsPage.totalItems);
  let payoutTotalPages = $state<number>(initialPayoutsPage.totalPages);
  let payoutSummary = $state<PayoutSummaryMetrics>(initialPayoutsPage.summary);
  let payoutAvailableCreators = $state<CreatorOptionSummary[]>(
    initialPayoutsPage.availableCreators
  );
  let loadingPayouts = $state(false);
  let payoutFeedback = $state('');
  let payoutError = $state('');

  const payoutFilterTabs: Array<{ value: PayoutFilterStatus; label: string }> = [
    { value: 'UNPAID', label: 'Belum Dicairkan' },
    { value: 'PAID', label: 'Sudah Dicairkan' },
    { value: 'ALL', label: 'Semua' },
  ];

  const payoutPaginationNumbers = $derived(
    buildPaginationPages(payoutPage, payoutTotalPages)
  );
  const payoutRangeStart = $derived(
    payoutTotalItems === 0 ? 0 : (payoutPage - 1) * payoutPageSize + 1
  );
  const payoutRangeEnd = $derived(
    Math.min(payoutPage * payoutPageSize, payoutTotalItems)
  );

  // Proof Viewer & Disbursement Dialog State
  let proofDialogEl: HTMLDialogElement | null = null;
  let proofModalTitle = $state('');
  let proofModalSubtitle = $state('');
  let proofModalNote = $state('');
  let proofModalUrl = $state('');
  let proofModalIsPdf = $state(false);

  let payoutDialogEl: HTMLDialogElement | null = null;
  let activePayoutOrder = $state<PaymentOrderEntity | null>(null);
  let disburseNote = $state('');
  let disburseProofFile = $state<File | null>(null);
  let disburseFileInputEl = $state<HTMLInputElement | null>(null);
  let submittingPayout = $state(false);
  let disburseError = $state('');
  let copiedAccountKey = $state('');

  const paymentFilterTabs: Array<{ value: PaymentOrderFilterStatus; label: string }> = [
    { value: 'ALL', label: 'Semua' },
    { value: PAYMENT_STATUSES.PENDING, label: 'Menunggu' },
    { value: PAYMENT_STATUSES.VERIFIED, label: 'Sudah Bayar' },
    { value: PAYMENT_STATUSES.EXPIRED, label: 'Expired' },
    { value: PAYMENT_STATUSES.CANCELLED, label: 'Cancel' },
  ];

  const paymentPaginationNumbers = $derived(
    buildPaginationPages(paymentPage, paymentTotalPages)
  );
  const paymentRangeStart = $derived(
    paymentTotalItems === 0 ? 0 : (paymentPage - 1) * paymentPageSize + 1
  );
  const paymentRangeEnd = $derived(
    Math.min(paymentPage * paymentPageSize, paymentTotalItems)
  );

  let emailDialogEl: HTMLDialogElement | null = null;
  let imagePreviewDialogEl: HTMLDialogElement | null = null;
  let confirmDialogEl: HTMLDialogElement | null = null;
  let confirmCancelBtnEl: HTMLButtonElement | null = null;
  let ytGuideDrawerEl: HTMLDialogElement | null = null;
  let ytGuideVideoEl = $state<HTMLVideoElement | null>(null);
  let ytGuideDrawerOpen = $state(false);
  let activeGuideProvider = $state<'youtube' | 'google-drive'>('youtube');
  let ytGuideMediaView = $state<'video' | 1 | 2 | 3 | 4>('video');

  interface VisibilityGuideStep {
    step: 1 | 2 | 3 | 4;
    title: string;
    detail: string;
    imageSrc: string;
    imageAlt: string;
  }

  const ytGuideSteps: VisibilityGuideStep[] = [
    {
      step: 1,
      title: 'Buka Detail video di YouTube Studio',
      detail:
        'Pilih menu Konten lalu klik video berstatus Pribadi Anda, atau klik tombol Buka Halaman Edit Video Ini di atas.',
      imageSrc: '/guides/yt-step-1-detail.png',
      imageAlt: 'Menu Konten di YouTube Studio dengan video berstatus Pribadi yang ditandai untuk diklik',
    },
    {
      step: 2,
      title: 'Ubah Visibilitas ke Tidak publik',
      detail:
        'Klik kotak Visibilitas di panel kanan, pilih Tidak publik (tetap tersembunyi dari pencarian), lalu klik Selesai.',
      imageSrc: '/guides/yt-step-2-visibility.png',
      imageAlt: 'Popup Visibilitas YouTube Studio dengan opsi Tidak publik dipilih dan tombol Selesai ditandai',
    },
    {
      step: 3,
      title: 'Klik Simpan lalu Deteksi Ulang',
      detail:
        'Tekan tombol Simpan (hitam) di kanan atas YouTube Studio, lalu kembali ke sini dan klik Coba Deteksi Ulang.',
      imageSrc: '/guides/yt-step-4-save.png',
      imageAlt: 'Halaman Detail video YouTube Studio dengan tombol Simpan aktif di kanan atas ditandai',
    },
  ];

  const driveGuideSteps: VisibilityGuideStep[] = [
    {
      step: 1,
      title: 'Klik ikon titik tiga > Bagikan > Bagikan',
      detail:
        'Di Google Drive, klik ikon titik tiga (⋮) di sisi kanan baris file video Anda, arahkan ke Bagikan, lalu pilih Bagikan.',
      imageSrc: '/guides/gd-step-1-share-menu.png',
      imageAlt: 'Menu ikon titik tiga pada baris file Google Drive dengan pilihan Bagikan lalu submenu Bagikan',
    },
    {
      step: 2,
      title: 'Klik Dibatasi pada bagian Akses umum',
      detail:
        'Di dialog Bagikan, cari bagian Akses umum lalu klik dropdown bertuliskan Dibatasi.',
      imageSrc: '/guides/gd-step-2-general-access.png',
      imageAlt: 'Dialog Bagikan Google Drive dengan kursor mengklik dropdown Dibatasi pada bagian Akses umum',
    },
    {
      step: 3,
      title: 'Pilih Siapa saja yang memiliki link',
      detail:
        'Ubah pilihan menjadi Siapa saja yang memiliki link dan pastikan perannya tetap Pelihat.',
      imageSrc: '/guides/gd-step-3-anyone-link.png',
      imageAlt: 'Dropdown Akses umum Google Drive dengan kursor memilih Siapa saja yang memiliki link',
    },
    {
      step: 4,
      title: 'Salin link, klik Selesai, lalu Deteksi Ulang',
      detail:
        'Setelah akses berubah menjadi Pelihat, klik Salin link bila perlu lalu tekan Selesai. Kembali ke sini dan klik Coba Deteksi Ulang.',
      imageSrc: '/guides/gd-step-4-done-link.png',
      imageAlt: 'Dialog Bagikan Google Drive dengan status Pelihat, tombol Salin link, notifikasi Link disalin, dan kursor pada tombol Selesai',
    },
  ];

  const driveDirectFileUrl = $derived(
    parsedOtherDriveId
      ? `https://drive.google.com/file/d/${parsedOtherDriveId}/view`
      : 'https://drive.google.com/drive/my-drive'
  );

  const activeGuideConfig = $derived.by(() => {
    if (activeGuideProvider === 'google-drive') {
      return {
        kicker: 'PANDUAN GOOGLE DRIVE',
        heading: 'Atur Akses File agar Video Terdeteksi',
        subtitleStrong: 'Siapa saja yang memiliki link',
        subtitleBefore: 'Ubah Akses umum dari Dibatasi menjadi ',
        subtitleAfter: ' (Pelihat) agar durasi terbaca dan peserta dapat memutar video.',
        primaryUrl: driveDirectFileUrl,
        primaryLabel: parsedOtherDriveId
          ? 'Buka File Video Ini di Google Drive'
          : 'Buka Google Drive',
        primaryUrlText: parsedOtherDriveId
          ? `drive.google.com/file/d/${parsedOtherDriveId}/view`
          : 'drive.google.com/drive/my-drive',
        secondaryLinks: [
          { label: 'Buka Google Drive Saya', href: 'https://drive.google.com/drive/my-drive' },
          {
            label: 'Bantuan Resmi Google Drive',
            href: 'https://support.google.com/drive/answer/2494822?hl=id',
          },
        ],
        videoSrc: '/guides/gdrive-sharing-walkthrough.mp4',
        posterSrc: '/guides/gdrive-sharing-poster.png',
        videoWidth: 1280,
        videoHeight: 644,
        steps: driveGuideSteps,
        footerOpenLabel: parsedOtherDriveId ? 'Buka File di Drive' : 'Buka Google Drive',
        canRetry: Boolean(parsedOtherDriveId),
      };
    }
    return {
      kicker: 'PANDUAN YOUTUBE STUDIO',
      heading: 'Atur Visibilitas agar Video Terdeteksi',
      subtitleStrong: 'Tidak publik',
      subtitleBefore: 'Ubah dari Pribadi ke ',
      subtitleAfter: ' (tetap tersembunyi dari publik) lalu simpan perubahan.',
      primaryUrl: ytStudioDirectEditUrl,
      primaryLabel: parsedYouTubeId
        ? 'Buka Halaman Edit Video Ini di YouTube Studio'
        : 'Buka YouTube Studio',
      primaryUrlText: parsedYouTubeId
        ? `studio.youtube.com/video/${parsedYouTubeId}/edit`
        : 'studio.youtube.com',
      secondaryLinks: [
        { label: 'Daftar Konten YouTube Studio', href: 'https://studio.youtube.com' },
        {
          label: 'Bantuan Resmi YouTube',
          href: 'https://support.google.com/youtube/answer/157177?hl=id',
        },
      ],
      videoSrc: '/guides/youtube-visibility-walkthrough.mp4',
      posterSrc: '/guides/youtube-visibility-poster.png',
      videoWidth: 1280,
      videoHeight: 644,
      steps: ytGuideSteps,
      footerOpenLabel: parsedYouTubeId ? 'Buka Detail Video' : 'Buka YouTube Studio',
      canRetry: Boolean(parsedYouTubeId),
    };
  });

  const activeYtGuideStep = $derived(
    ytGuideMediaView === 'video'
      ? null
      : (activeGuideConfig.steps.find((item) => item.step === ytGuideMediaView) ??
          activeGuideConfig.steps[0])
  );
  let emailPreviewSubject = $state('');
  let emailPreviewRecipient = $state('');
  let emailPreviewStatus = $state('');
  let emailPreviewError = $state('');
  let emailPreviewHtml = $state('');
  let loadingEmail = $state(false);

  type PendingDeleteAction =
    | {
        kind: 'course';
        courseId: number;
        title: string;
        moduleCount: number;
        lessonCount: number;
      }
    | {
        kind: 'module';
        courseId: number;
        moduleId: number;
        title: string;
        lessonCount: number;
      }
    | {
        kind: 'lesson';
        courseId: number;
        lessonId: number;
        title: string;
        moduleTitle: string;
      }
    | {
        kind: 'bank';
        account: CreatorBankAccountEntity;
      };

  let pendingDelete = $state<PendingDeleteAction | null>(null);
  let confirmingDelete = $state(false);
  let confirmPressedOutside = false;

  const selectedCourse = $derived(
    courses.find((c) => c.id === selectedCourseId) ?? courses[0] ?? null
  );

  const pendingOrdersCount = $derived(
    !isAdmin
      ? paymentCounts.PENDING
      : paymentScope === 'own'
        ? paymentCounts.PENDING + otherCreatorsPendingCount
        : paymentScope === 'all' && paymentCreatorFilterId === null
          ? paymentCounts.PENDING
          : ownPendingCount + otherCreatorsPendingCount
  );

  $effect(() => {
    if (selectedCourse && selectedCourse.modules.length > 0) {
      const exists = selectedCourse.modules.some((m) => m.id === lessonModuleId);
      if (!exists) {
        lessonModuleId = selectedCourse.modules[0].id;
      }
    } else {
      lessonModuleId = 0;
    }
  });

  $effect(() => {
    const objectUrl = localVideoPreviewUrl;
    return () => {
      if (objectUrl) {
        URL.revokeObjectURL(objectUrl);
      }
    };
  });

  $effect(() => {
    const targetUrl =
      lessonSourceType === VIDEO_SOURCE_TYPES.YOUTUBE
        ? youtubeUrlInput.trim()
        : lessonSourceType === VIDEO_SOURCE_TYPES.OTHER &&
            (parsedOtherVimeoId || parsedOtherDriveId)
          ? otherVideoUrlInput.trim()
          : '';

    const shouldProbe =
      (lessonSourceType === VIDEO_SOURCE_TYPES.YOUTUBE && Boolean(parsedYouTubeId)) ||
      (lessonSourceType === VIDEO_SOURCE_TYPES.OTHER &&
        Boolean(parsedOtherVimeoId || parsedOtherDriveId));

    if (!shouldProbe || !targetUrl || targetUrl === lastProbedUrl) {
      return;
    }

    const label =
      lessonSourceType === VIDEO_SOURCE_TYPES.YOUTUBE
        ? 'YouTube'
        : parsedOtherDriveId
          ? 'Google Drive'
          : 'Vimeo';
    const timer = setTimeout(() => {
      probeRemoteVideoDuration(targetUrl, label);
    }, 450);

    return () => clearTimeout(timer);
  });

  interface YouTubePlayerInstance {
    getDuration?: () => number;
    destroy?: () => void;
  }

  interface YouTubeGlobalApi {
    Player?: new (
      element: HTMLIFrameElement,
      options: {
        events?: {
          onReady?: (event: { target: YouTubePlayerInstance }) => void;
          onError?: (event: { data: number }) => void;
        };
      }
    ) => YouTubePlayerInstance;
  }

  let ytApiLoadPromise: Promise<YouTubeGlobalApi | null> | null = null;

  function loadYouTubeIframeApi(): Promise<YouTubeGlobalApi | null> {
    if (typeof window === 'undefined') return Promise.resolve(null);
    const win = window as unknown as {
      YT?: YouTubeGlobalApi;
      onYouTubeIframeAPIReady?: () => void;
    };
    if (win.YT?.Player) return Promise.resolve(win.YT);
    if (ytApiLoadPromise) return ytApiLoadPromise;

    ytApiLoadPromise = new Promise((resolve) => {
      const prevReady = win.onYouTubeIframeAPIReady;
      win.onYouTubeIframeAPIReady = () => {
        prevReady?.();
        resolve(win.YT ?? null);
      };
      if (!document.querySelector('script[src="https://www.youtube.com/iframe_api"]')) {
        const script = document.createElement('script');
        script.src = 'https://www.youtube.com/iframe_api';
        script.async = true;
        script.onerror = () => resolve(null);
        document.head.appendChild(script);
      }
    });
    return ytApiLoadPromise;
  }

  // Client-side YouTube IFrame API fallback: detects duration for Public/Unlisted videos even if VPS gets HTTP 429,
  // and surfaces official YouTube error codes (100=private/missing, 101/150=embed disabled)
  $effect(() => {
    const videoId = parsedYouTubeId;
    const iframeEl = ytIframeEl;
    const _tick = youtubePreviewRefreshTick;
    void _tick;
    if (lessonSourceType !== VIDEO_SOURCE_TYPES.YOUTUBE || !videoId || !iframeEl) {
      return;
    }

    let cancelled = false;
    let player: YouTubePlayerInstance | null = null;

    loadYouTubeIframeApi().then((yt) => {
      if (cancelled || !yt?.Player || !iframeEl.isConnected) return;
      try {
        player = new yt.Player(iframeEl, {
          events: {
            onReady: (ev) => {
              if (cancelled) return;
              const seconds = Math.round(ev.target.getDuration?.() ?? 0);
              if (seconds > 0) {
                if (totalLessonDurationSeconds === 0 || durationSourceMode === 'auto') {
                  applyDetectedDuration(seconds, 'YouTube');
                }
                if (youtubeWarningSource === 'player') {
                  youtubeWarning = '';
                  youtubeWarningSource = '';
                  youtubeShowGuideCta = false;
                }
              }
            },
            onError: (ev) => {
              if (cancelled || youtubeWarningSource === 'server') return;
              const code = Number(ev.data);
              if (code === 100) {
                youtubeWarning = 'Video YouTube ini disetel ke Pribadi (Private).';
                youtubeWarningSource = 'player';
                youtubeShowGuideCta = true;
                durationSourceMode = 'manual';
                durationStatusNote =
                  'Video YouTube berstatus Pribadi (Private). Klik panduan di atas untuk mengubah visibilitas.';
              } else if (code === 101 || code === 150) {
                youtubeWarning =
                  'Video YouTube ini disetel ke Pribadi (Private) atau penyematan (embed) dinonaktifkan.';
                youtubeWarningSource = 'player';
                youtubeShowGuideCta = true;
                durationSourceMode = 'manual';
                durationStatusNote =
                  'Durasi tidak dapat dideteksi karena video berstatus Pribadi (Private) atau embed diblokir.';
              }
            },
          },
        });
      } catch {
        // Ignore player attach errors when iframe is swapped rapidly
      }
    });

    return () => {
      cancelled = true;
      try {
        player?.destroy?.();
      } catch {
        // Ignore teardown errors
      }
    };
  });

  async function refreshCourses() {
    const res = await fetch('/api/creator/courses');
    if (res.ok) {
      const data = await res.json();
      courses = data.courses;
      if (courses.length > 0 && !courses.some((c) => c.id === selectedCourseId)) {
        selectedCourseId = courses[0].id;
      }
    }
  }

  async function fetchPayments(
    nextFilter: PaymentOrderFilterStatus = paymentFilter,
    nextPage: number = paymentPage,
    nextScope: PaymentOrderScope = paymentScope,
    nextCreatorFilterId: number | null = paymentCreatorFilterId
  ) {
    loadingPayments = true;
    paymentError = '';
    try {
      const params = new URLSearchParams({
        status: nextFilter,
        page: String(nextPage),
        pageSize: String(paymentPageSize),
      });
      if (isAdmin) {
        params.set('scope', nextScope);
        if (nextScope !== 'own' && nextCreatorFilterId) {
          params.set('creatorId', String(nextCreatorFilterId));
        }
      }
      const res = await fetch(`/api/creator/payments?${params.toString()}`);
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Gagal memuat daftar pembayaran.');
      }
      const pageData: PaginatedPaymentOrdersResult = data.pagination;
      orders = pageData.items;
      paymentFilter = pageData.statusFilter;
      paymentScope = pageData.scope;
      paymentCreatorFilterId = pageData.creatorFilterId;
      paymentPage = pageData.page;
      paymentPageSize = pageData.pageSize;
      paymentTotalItems = pageData.totalItems;
      paymentTotalPages = pageData.totalPages;
      paymentCounts = pageData.counts;
      if (pageData.scope === 'own') {
        ownPendingCount = pageData.counts.PENDING;
      }
      otherCreatorsPendingCount = pageData.otherCreatorsPendingCount;
      otherCreatorsTotalCount = pageData.otherCreatorsTotalCount;
      paymentAvailableCreators = pageData.availableCreators;
    } catch (err) {
      paymentError = err instanceof Error ? err.message : 'Gagal memuat daftar pembayaran.';
    } finally {
      loadingPayments = false;
    }
  }

  async function refreshPayments() {
    await fetchPayments(paymentFilter, paymentPage, paymentScope, paymentCreatorFilterId);
  }

  function selectPaymentScope(nextScope: PaymentOrderScope) {
    paymentFeedback = '';
    const nextCreator = nextScope === 'own' ? null : paymentCreatorFilterId;
    fetchPayments('ALL', 1, nextScope, nextCreator);
  }

  function handlePaymentScopeSelect(event: Event) {
    const raw = (event.currentTarget as HTMLSelectElement).value as PaymentOrderScope;
    selectPaymentScope(raw);
  }

  function selectPaymentCreatorFilter(event: Event) {
    const raw = (event.currentTarget as HTMLSelectElement).value;
    const parsed = raw ? Number.parseInt(raw, 10) : null;
    const nextCreatorId = parsed && Number.isInteger(parsed) && parsed > 0 ? parsed : null;
    paymentFeedback = '';
    fetchPayments(paymentFilter, 1, paymentScope, nextCreatorId);
  }

  function selectPaymentFilter(status: PaymentOrderFilterStatus) {
    paymentFeedback = '';
    fetchPayments(status, 1, paymentScope, paymentCreatorFilterId);
  }

  function handlePaymentFilterSelect(event: Event) {
    const raw = (event.currentTarget as HTMLSelectElement).value as PaymentOrderFilterStatus;
    selectPaymentFilter(raw);
  }

  function goToPaymentPage(targetPage: number) {
    if (targetPage < 1 || targetPage > paymentTotalPages || targetPage === paymentPage) {
      return;
    }
    fetchPayments(paymentFilter, targetPage, paymentScope, paymentCreatorFilterId);
  }

  function paymentFilterLabel(status: PaymentOrderFilterStatus): string {
    return paymentFilterTabs.find((tab) => tab.value === status)?.label ?? 'Semua';
  }

  async function fetchPayouts(
    nextFilter: PayoutFilterStatus = payoutFilter,
    nextPage: number = payoutPage,
    nextCreatorFilterId: number | null = payoutCreatorFilterId
  ) {
    loadingPayouts = true;
    payoutError = '';
    try {
      const params = new URLSearchParams({
        payoutStatus: nextFilter,
        page: String(nextPage),
        pageSize: String(payoutPageSize),
      });
      if (isAdmin && nextCreatorFilterId) {
        params.set('creatorId', String(nextCreatorFilterId));
      }
      const res = await fetch(`/api/creator/payouts?${params.toString()}`);
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Gagal memuat data pencairan dana.');
      }
      const pageData: PaginatedPayoutOrdersResult = data.pagination;
      payoutOrders = pageData.items;
      payoutFilter = pageData.payoutFilter;
      payoutCreatorFilterId = pageData.creatorFilterId;
      payoutPage = pageData.page;
      payoutPageSize = pageData.pageSize;
      payoutTotalItems = pageData.totalItems;
      payoutTotalPages = pageData.totalPages;
      payoutSummary = pageData.summary;
      payoutAvailableCreators = pageData.availableCreators;
    } catch (err) {
      payoutError = err instanceof Error ? err.message : 'Gagal memuat data pencairan dana.';
    } finally {
      loadingPayouts = false;
    }
  }

  async function refreshPayouts() {
    await fetchPayouts(payoutFilter, payoutPage, payoutCreatorFilterId);
  }

  function selectPayoutFilter(status: PayoutFilterStatus) {
    payoutFeedback = '';
    fetchPayouts(status, 1, payoutCreatorFilterId);
  }

  function handlePayoutFilterSelect(event: Event) {
    const raw = (event.currentTarget as HTMLSelectElement).value as PayoutFilterStatus;
    selectPayoutFilter(raw);
  }

  function selectPayoutCreatorFilter(event: Event) {
    const raw = (event.currentTarget as HTMLSelectElement).value;
    const parsed = raw ? Number.parseInt(raw, 10) : null;
    const nextCreatorId = parsed && Number.isInteger(parsed) && parsed > 0 ? parsed : null;
    payoutFeedback = '';
    fetchPayouts(payoutFilter, 1, nextCreatorId);
  }

  function goToPayoutPage(targetPage: number) {
    if (targetPage < 1 || targetPage > payoutTotalPages || targetPage === payoutPage) {
      return;
    }
    fetchPayouts(payoutFilter, targetPage, payoutCreatorFilterId);
  }

  function openProofViewer(params: {
    title: string;
    subtitle: string;
    note?: string | null;
    apiUrl: string;
    storedPath: string;
  }) {
    proofModalTitle = params.title;
    proofModalSubtitle = params.subtitle;
    proofModalNote = params.note || '';
    proofModalIsPdf = params.storedPath.toLowerCase().endsWith('.pdf');
    proofModalUrl = `${params.apiUrl}?t=${Date.now()}`;
    proofDialogEl?.showModal();
  }

  function openDisburseDialog(order: PaymentOrderEntity) {
    activePayoutOrder = order;
    disburseNote = '';
    disburseProofFile = null;
    disburseError = '';
    if (disburseFileInputEl) {
      disburseFileInputEl.value = '';
    }
    payoutDialogEl?.showModal();
  }

  function handleDisburseProofChange(event: Event) {
    const input = event.currentTarget as HTMLInputElement;
    const file = input.files?.[0] ?? null;
    disburseError = '';
    if (file && file.size > MAX_PAYMENT_PROOF_BYTES) {
      disburseError = `Ukuran file bukti pencairan melebihi batas maksimal ${formatFileSize(MAX_PAYMENT_PROOF_BYTES)}.`;
      disburseProofFile = null;
      input.value = '';
      return;
    }
    disburseProofFile = file;
  }

  async function submitDisbursePayout(event: SubmitEvent) {
    event.preventDefault();
    if (!activePayoutOrder) return;
    submittingPayout = true;
    disburseError = '';
    payoutError = '';
    payoutFeedback = '';
    try {
      const formData = new FormData();
      if (disburseNote.trim()) {
        formData.append('payoutNote', disburseNote.trim());
      }
      if (disburseProofFile) {
        formData.append('proof', disburseProofFile);
      }

      const res = await fetch(`/api/orders/${activePayoutOrder.id}/payout`, {
        method: 'POST',
        body: formData,
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Gagal mencatat pencairan dana.');
      }

      const notice = `Pencairan dana sebesar ${formatRupiah(data.order.payoutAmountIdr)} untuk ${data.order.creatorName} (${data.order.orderCode}) berhasil dicatat.${describeEmailNotice(data.emailLog, data.order.creatorEmail)}`;
      payoutFeedback = notice;
      if (activeTab === 'payments') {
        paymentFeedback = notice;
      }
      payoutDialogEl?.close();
      activePayoutOrder = null;
      await Promise.all([refreshPayouts(), refreshPayments()]);
    } catch (err) {
      disburseError = err instanceof Error ? err.message : 'Gagal mencatat pencairan dana.';
    } finally {
      submittingPayout = false;
    }
  }

  async function copyAccountNumber(accountNo: string, key: string) {
    try {
      await navigator.clipboard.writeText(accountNo);
      copiedAccountKey = key;
      setTimeout(() => {
        if (copiedAccountKey === key) copiedAccountKey = '';
      }, 2200);
    } catch {
      copiedAccountKey = '';
    }
  }

  function resetBankForm() {
    editingBankId = null;
    bankName = '';
    accountNumber = '';
    accountHolderName = '';
    bankIsPrimary = bankAccounts.length === 0;
  }

  function startEditBankAccount(item: CreatorBankAccountEntity) {
    editingBankId = item.id;
    bankName = item.bankName;
    accountNumber = item.accountNumber;
    accountHolderName = item.accountHolderName;
    bankIsPrimary = item.isPrimary;
    bankFeedback = '';
    bankError = '';
  }

  async function saveBankAccount(event: SubmitEvent) {
    event.preventDefault();
    savingBank = true;
    bankFeedback = '';
    bankError = '';
    const isEditing = editingBankId !== null;
    try {
      const res = await fetch('/api/creator/bank-account', {
        method: isEditing ? 'PUT' : 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(
          isEditing
            ? {
                id: editingBankId,
                bankName,
                accountNumber,
                accountHolderName,
                isPrimary: bankIsPrimary,
              }
            : {
                bankName,
                accountNumber,
                accountHolderName,
                isPrimary: bankIsPrimary,
              }
        ),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Gagal menyimpan konfigurasi rekening.');
      }
      bankAccounts = data.bankAccounts;
      bankFeedback = isEditing
        ? isAdmin
          ? 'Rekening tujuan transfer resmi berhasil diperbarui.'
          : 'Rekening pencairan dana berhasil diperbarui.'
        : isAdmin
          ? 'Rekening tujuan transfer resmi baru berhasil ditambahkan.'
          : 'Rekening pencairan dana baru berhasil ditambahkan.';
      resetBankForm();
      await refreshCourses();
    } catch (err) {
      bankError = err instanceof Error ? err.message : 'Gagal menyimpan rekening.';
    } finally {
      savingBank = false;
    }
  }

  async function setPrimaryBankAccount(item: CreatorBankAccountEntity) {
    savingBank = true;
    bankFeedback = '';
    bankError = '';
    try {
      const res = await fetch('/api/creator/bank-account', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          id: item.id,
          bankName: item.bankName,
          accountNumber: item.accountNumber,
          accountHolderName: item.accountHolderName,
          isPrimary: true,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Gagal mengatur rekening utama.');
      }
      bankAccounts = data.bankAccounts;
      bankFeedback = `${item.bankName} (${item.accountNumber}) ditetapkan sebagai rekening utama.`;
      await refreshCourses();
    } catch (err) {
      bankError = err instanceof Error ? err.message : 'Gagal mengatur rekening utama.';
    } finally {
      savingBank = false;
    }
  }

  function deleteBankAccount(item: CreatorBankAccountEntity) {
    requestDeleteConfirmation({ kind: 'bank', account: item });
  }

  async function performDeleteBankAccount(item: CreatorBankAccountEntity) {
    savingBank = true;
    bankFeedback = '';
    bankError = '';
    try {
      const res = await fetch('/api/creator/bank-account', {
        method: 'DELETE',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id: item.id }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Gagal menghapus rekening.');
      }
      bankAccounts = data.bankAccounts;
      if (editingBankId === item.id) {
        resetBankForm();
      }
      bankFeedback = `Rekening ${item.bankName} (${item.accountNumber}) telah dihapus.`;
      await refreshCourses();
    } catch (err) {
      bankError = err instanceof Error ? err.message : 'Gagal menghapus rekening.';
    } finally {
      savingBank = false;
    }
  }

  const activePreviewThumbnail = $derived(cThumbnail.trim() || DEFAULT_COURSE_THUMBNAIL);
  const isCustomThumbnail = $derived(
    Boolean(cThumbnail.trim()) &&
      !(DEFAULT_COURSE_THUMBNAILS as readonly string[]).includes(cThumbnail.trim())
  );

  function resetCourseForm() {
    editingCourseId = null;
    cTitle = '';
    cSubtitle = '';
    cDescription = '';
    cLevel = COURSE_LEVELS[0];
    cThumbnail = '';
    cPricingType = PRICING_TYPES.PAID;
    cPriceIdr = 99000;
    cPriceDisplay = formatRupiahInput(99000);
    cTouched = { title: false, subtitle: false, description: false, priceIdr: false };
    cSubmitAttempted = false;
    cServerFieldErrors = {};
  }

  function openNewCourseForm() {
    if (showCourseForm && editingCourseId === null) {
      showCourseForm = false;
      return;
    }
    resetCourseForm();
    courseError = '';
    courseFeedback = '';
    showCourseForm = true;
    requestAnimationFrame(() => {
      courseFormEl?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    });
  }

  function startEditCourse(course: CourseDetail) {
    selectedCourseId = course.id;
    editingCourseId = course.id;
    cTitle = course.title;
    cSubtitle = course.subtitle;
    cDescription = course.description;
    cLevel = course.levelLabel;
    cThumbnail = (DEFAULT_COURSE_THUMBNAILS as readonly string[]).includes(course.thumbnailUrl)
      ? ''
      : course.thumbnailUrl;
    cPricingType = course.pricingType;
    cPriceIdr = course.priceIdr > 0 ? course.priceIdr : 99000;
    cPriceDisplay = formatRupiahInput(cPriceIdr);
    cTouched = { title: false, subtitle: false, description: false, priceIdr: false };
    cSubmitAttempted = false;
    cServerFieldErrors = {};
    courseError = '';
    courseFeedback = '';
    showCourseForm = true;
    queueMicrotask(() => {
      courseFormEl?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    });
  }

  function cancelCourseForm() {
    resetCourseForm();
    showCourseForm = false;
  }

  async function handleThumbnailUpload(event: Event) {
    const input = event.currentTarget as HTMLInputElement;
    const file = input.files?.[0];
    if (!file) return;
    uploadingThumbnail = true;
    courseError = '';
    courseFeedback = '';
    try {
      const formData = new FormData();
      formData.append('image', file);
      const res = await fetch('/api/uploads/thumbnail', {
        method: 'POST',
        body: formData,
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Gagal mengunggah gambar sampul.');
      }
      cThumbnail = data.thumbnailUrl;
      courseFeedback = 'Gambar sampul berhasil diunggah.';
    } catch (err) {
      courseError = err instanceof Error ? err.message : 'Upload gambar sampul gagal.';
    } finally {
      uploadingThumbnail = false;
      input.value = '';
    }
  }

  function handlePriceInput(event: Event) {
    const input = event.currentTarget as HTMLInputElement;
    const numeric = parseRupiahInput(input.value);
    cPriceIdr = numeric;
    const formatted = formatRupiahInput(numeric);
    cPriceDisplay = formatted;
    input.value = formatted;
    if (cServerFieldErrors.priceIdr) {
      cServerFieldErrors = { ...cServerFieldErrors, priceIdr: undefined };
    }
  }

  function focusFirstInvalidCourseField(
    errors: Partial<Record<'title' | 'subtitle' | 'description' | 'priceIdr', string>>
  ) {
    const order: Array<{ key: 'title' | 'subtitle' | 'description' | 'priceIdr'; id: string }> = [
      { key: 'title', id: 'c-title' },
      { key: 'subtitle', id: 'c-subtitle' },
      { key: 'description', id: 'c-desc' },
      { key: 'priceIdr', id: 'c-price' },
    ];
    for (const item of order) {
      if (errors[item.key]) {
        const el = document.getElementById(item.id);
        el?.focus();
        el?.scrollIntoView({ behavior: 'smooth', block: 'center' });
        return;
      }
    }
  }

  async function saveCourse(event: SubmitEvent) {
    event.preventDefault();
    cSubmitAttempted = true;
    cServerFieldErrors = {};
    courseFeedback = '';
    courseError = '';

    const localErrors = courseRawFieldErrors;
    if (Object.keys(localErrors).length > 0) {
      const firstMessage =
        localErrors.title ||
        localErrors.subtitle ||
        localErrors.description ||
        localErrors.priceIdr ||
        'Periksa kembali kolom yang ditandai merah sebelum menyimpan.';
      courseError = firstMessage;
      queueMicrotask(() => focusFirstInvalidCourseField(localErrors));
      return;
    }

    savingCourse = true;
    const isEditing = editingCourseId !== null;
    try {
      const payload = {
        title: cTitle,
        subtitle: cSubtitle,
        description: cDescription,
        levelLabel: cLevel,
        thumbnailUrl: cThumbnail,
        pricingType: cPricingType,
        priceIdr: cPricingType === PRICING_TYPES.FREE ? 0 : Number(cPriceIdr),
        bankAccount: null,
        isPublished: true,
      };

      const url = isEditing
        ? `/api/creator/courses/${editingCourseId}`
        : '/api/creator/courses';
      const res = await fetch(url, {
        method: isEditing ? 'PUT' : 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) {
        if (Array.isArray(data.issues)) {
          const mapped: Partial<
            Record<'title' | 'subtitle' | 'description' | 'priceIdr', string>
          > = {};
          for (const issue of data.issues as Array<{ path?: string; message?: string }>) {
            if (
              issue.path === 'title' ||
              issue.path === 'subtitle' ||
              issue.path === 'description' ||
              issue.path === 'priceIdr'
            ) {
              mapped[issue.path] = issue.message;
            }
          }
          cServerFieldErrors = mapped;
          if (Object.keys(mapped).length > 0) {
            queueMicrotask(() => focusFirstInvalidCourseField(mapped));
          }
        }
        throw new Error(
          data.error ||
            (isEditing ? 'Gagal memperbarui pelatihan.' : 'Gagal membuat pelatihan.')
        );
      }

      courseFeedback = isEditing
        ? `Perubahan pada pelatihan "${data.course.title}" berhasil disimpan.`
        : `Pelatihan "${data.course.title}" berhasil dipublikasikan. Tambahkan modul dan video di bawah ini.`;
      resetCourseForm();
      showCourseForm = false;

      await refreshCourses();
      selectedCourseId = data.course.id;
    } catch (err) {
      courseError =
        err instanceof Error
          ? err.message
          : isEditing
            ? 'Gagal memperbarui pelatihan.'
            : 'Gagal membuat pelatihan.';
    } finally {
      savingCourse = false;
    }
  }

  async function addModule(event: SubmitEvent) {
    event.preventDefault();
    if (!selectedCourse || !newModuleTitle.trim()) return;
    addingModule = true;
    courseError = '';
    courseFeedback = '';
    try {
      const res = await fetch(`/api/creator/courses/${selectedCourse.id}/modules`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ title: newModuleTitle.trim() }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Gagal menambah modul.');
      }
      newModuleTitle = '';
      courseFeedback = 'Modul baru ditambahkan.';
      await refreshCourses();
      lessonModuleId = data.module.id;
    } catch (err) {
      courseError = err instanceof Error ? err.message : 'Gagal menambah modul.';
    } finally {
      addingModule = false;
    }
  }

  function applyDetectedDuration(seconds: number, sourceLabel: string) {
    const safeSeconds = Math.max(1, Math.round(seconds));
    const parts = splitDurationSeconds(safeSeconds);
    lessonHours = parts.hours;
    lessonMinutes = parts.minutes;
    lessonSeconds = parts.seconds;
    durationSourceMode = 'auto';
    durationStatusNote = `Durasi otomatis dari ${sourceLabel}: ${formatDurationSeconds(safeSeconds)}`;
  }

  function selectVideoSource(nextSource: VideoSourceType) {
    if (uploadingVideo || nextSource === lessonSourceType) return;
    lessonSourceType = nextSource;
    courseError = '';
    youtubeWarning = '';
    youtubeWarningSource = '';
    youtubeShowGuideCta = false;
    otherVideoWarning = '';
    otherShowDriveGuideCta = false;
    otherPreviewFailed = false;
    lessonHours = 0;
    lessonMinutes = 0;
    lessonSeconds = 0;
    durationSourceMode = 'manual';
    durationStatusNote = '';
    lastProbedUrl = '';
  }

  function handleVideoFileSelect(event: Event) {
    const input = event.currentTarget as HTMLInputElement;
    const file = input.files?.[0];
    if (!file) return;

    courseError = '';
    courseFeedback = '';
    if (file.size === 0 || file.size > MAX_VIDEO_UPLOAD_BYTES) {
      courseError = `Ukuran video tidak valid (maksimal ${Math.round(MAX_VIDEO_UPLOAD_BYTES / (1024 * 1024))} MB).`;
      input.value = '';
      return;
    }

    selectedVideoFile = file;
    uploadedVideoUrl = '';
    uploadProgress = null;
    localVideoPreviewUrl = URL.createObjectURL(file);
    durationSourceMode = 'manual';
    durationStatusNote = 'Membaca durasi dari file video lokal...';
    input.value = '';
  }

  function clearSelectedVideoFile() {
    if (uploadingVideo) return;
    selectedVideoFile = null;
    localVideoPreviewUrl = '';
    uploadedVideoUrl = '';
    uploadProgress = null;
    if (durationSourceMode === 'auto') {
      lessonHours = 0;
      lessonMinutes = 0;
      lessonSeconds = 0;
      durationStatusNote = '';
      durationSourceMode = 'manual';
    }
  }

  function handleLocalVideoMetadata(event: Event) {
    const videoEl = event.currentTarget as HTMLVideoElement;
    if (Number.isFinite(videoEl.duration) && videoEl.duration > 0) {
      applyDetectedDuration(videoEl.duration, 'file video lokal');
    } else {
      durationStatusNote =
        'Durasi file video tidak terbaca otomatis. Pastikan file video valid (MP4/WebM/MOV).';
    }
  }

  function handleOtherVideoMetadata(event: Event) {
    otherPreviewFailed = false;
    const videoEl = event.currentTarget as HTMLVideoElement;
    if (Number.isFinite(videoEl.duration) && videoEl.duration > 0) {
      applyDetectedDuration(videoEl.duration, 'link video');
    }
  }

  function handleOtherVideoError() {
    if (otherVideoUrlInput.trim()) {
      otherPreviewFailed = true;
      durationStatusNote =
        'Browser tidak dapat membaca metadata langsung dari tautan ini. Pastikan tautan mengarah ke video yang dapat diakses (YouTube, Google Drive, Vimeo, atau direct MP4/WebM).';
    }
  }

  async function probeRemoteVideoDuration(rawUrl: string, providerLabel: string) {
    const cleanUrl = rawUrl.trim();
    if (!cleanUrl) return;
    lastProbedUrl = cleanUrl;
    detectingDuration = true;
    if (providerLabel === 'YouTube') {
      youtubeWarning = '';
      youtubeWarningSource = '';
      youtubeShowGuideCta = false;
    } else {
      otherVideoWarning = '';
      otherShowDriveGuideCta = false;
    }
    durationStatusNote = `Mendeteksi durasi dari ${providerLabel}...`;
    try {
      const res = await fetch(`/api/media/video-meta?url=${encodeURIComponent(cleanUrl)}`);
      const data = await res.json();
      if (providerLabel === 'YouTube' && typeof data.warningMessage === 'string' && data.warningMessage) {
        youtubeWarning = data.warningMessage;
        youtubeWarningSource = 'server';
        youtubeShowGuideCta =
          data.availability === 'private' || data.availability === 'embed_disabled';
      } else if (
        providerLabel === 'Google Drive' &&
        typeof data.warningMessage === 'string' &&
        data.warningMessage
      ) {
        otherVideoWarning = data.warningMessage;
        otherShowDriveGuideCta = data.availability === 'restricted';
      }
      if (res.ok && typeof data.durationSeconds === 'number' && data.durationSeconds > 0) {
        applyDetectedDuration(data.durationSeconds, providerLabel);
      } else if (providerLabel === 'YouTube' && data.availability === 'private') {
        durationSourceMode = 'manual';
        durationStatusNote =
          'Video YouTube berstatus Pribadi (Private). Klik panduan di atas untuk mengubah visibilitas.';
      } else if (providerLabel === 'YouTube' && data.availability === 'unavailable') {
        durationSourceMode = 'manual';
        durationStatusNote =
          'Video YouTube tidak tersedia sehingga durasi tidak dapat dideteksi.';
      } else if (providerLabel === 'Google Drive' && data.availability === 'restricted') {
        durationSourceMode = 'manual';
        durationStatusNote =
          'File Google Drive masih dibatasi (Restricted). Klik panduan di atas untuk mengubah akses berbagi.';
      } else if (
        providerLabel === 'Google Drive' &&
        (data.availability === 'unavailable' || data.availability === 'not_video')
      ) {
        durationSourceMode = 'manual';
        durationStatusNote = 'Durasi tidak dapat dideteksi dari tautan Google Drive ini.';
      } else if (durationSourceMode !== 'auto') {
        durationSourceMode = 'manual';
        durationStatusNote =
          providerLabel === 'YouTube'
            ? 'Durasi belum terbaca dari server; menunggu pemutar YouTube selesai memuat.'
            : `Durasi ${providerLabel} belum dapat dideteksi otomatis. Periksa tautan atau klik Deteksi Durasi lagi.`;
      }
    } catch {
      if (durationSourceMode !== 'auto') {
        durationSourceMode = 'manual';
        durationStatusNote = `Gagal mendeteksi durasi ${providerLabel}. Periksa koneksi lalu klik Deteksi Durasi lagi.`;
      }
    } finally {
      detectingDuration = false;
    }
  }

  async function startChunkedVideoUpload(): Promise<string | null> {
    if (!selectedVideoFile) {
      courseError = 'Pilih file video terlebih dahulu sebelum mengunggah.';
      return null;
    }
    uploadingVideo = true;
    courseError = '';
    courseFeedback = '';
    uploadProgress = {
      uploadedBytes: 0,
      totalBytes: selectedVideoFile.size,
      percent: 0,
      chunkIndex: 1,
      totalChunks: Math.max(1, Math.ceil(selectedVideoFile.size / (1024 * 1024))),
      speedBytesPerSec: 0,
    };

    const controller = new AbortController();
    uploadAbortController = controller;

    try {
      const finalUrl = await uploadVideoInChunks({
        file: selectedVideoFile,
        signal: controller.signal,
        onProgress: (progress) => {
          uploadProgress = progress;
        },
      });
      uploadedVideoUrl = finalUrl;
      courseFeedback = 'Video selesai diunggah melalui chunked upload dan siap disimpan ke materi.';
      return finalUrl;
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') {
        courseFeedback = 'Unggahan video dibatalkan.';
        uploadProgress = null;
      } else {
        courseError = err instanceof Error ? err.message : 'Upload video gagal.';
      }
      return null;
    } finally {
      uploadingVideo = false;
      uploadAbortController = null;
    }
  }

  function cancelChunkedVideoUpload() {
    uploadAbortController?.abort();
  }

  function startEditModule(mod: CourseModuleEntity) {
    editingModuleId = mod.id;
    editingModuleTitle = mod.title;
    courseError = '';
    courseFeedback = '';
  }

  function cancelEditModule() {
    editingModuleId = null;
    editingModuleTitle = '';
  }

  async function saveModuleTitle(event: SubmitEvent, moduleId: number) {
    event.preventDefault();
    if (!selectedCourse) return;
    const cleanTitle = editingModuleTitle.trim();
    if (cleanTitle.length < 3) {
      courseError = 'Judul modul minimal 3 karakter.';
      return;
    }
    savingModuleId = moduleId;
    courseError = '';
    courseFeedback = '';
    try {
      const res = await fetch(`/api/creator/courses/${selectedCourse.id}/modules`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ moduleId, title: cleanTitle }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Gagal memperbarui judul modul.');
      }
      editingModuleId = null;
      editingModuleTitle = '';
      courseFeedback = 'Judul modul berhasil diperbarui.';
      await refreshCourses();
    } catch (err) {
      courseError = err instanceof Error ? err.message : 'Gagal memperbarui judul modul.';
    } finally {
      savingModuleId = null;
    }
  }

  function openNewLessonForm() {
    if (showLessonBuilder && editingLessonId === null) {
      showLessonBuilder = false;
      return;
    }
    resetLessonForm();
    editingLessonId = null;
    if (selectedCourse && selectedCourse.modules.length > 0 && !lessonModuleId) {
      lessonModuleId = selectedCourse.modules[0].id;
    }
    showLessonBuilder = true;
    courseError = '';
    courseFeedback = '';
  }

  function startEditLesson(lesson: CourseLessonEntity) {
    uploadAbortController?.abort();
    resetLessonForm();
    editingLessonId = lesson.id;
    lessonModuleId = lesson.moduleId;
    lessonTitle = lesson.title;
    lessonSummary = lesson.summary ?? '';
    lessonIsFreePreview = lesson.isFreePreview;

    const parts = splitDurationSeconds(lesson.durationSeconds);
    lessonHours = parts.hours;
    lessonMinutes = parts.minutes;
    lessonSeconds = parts.seconds;
    durationSourceMode = 'manual';

    const url = lesson.videoUrl.trim();
    if (parseYouTubeVideoId(url)) {
      lessonSourceType = VIDEO_SOURCE_TYPES.YOUTUBE;
      youtubeUrlInput = url;
      lastProbedUrl = url;
    } else if (url.startsWith('/uploads/') || url.startsWith('/videos/')) {
      lessonSourceType = VIDEO_SOURCE_TYPES.UPLOAD;
      uploadedVideoUrl = url;
    } else {
      lessonSourceType = VIDEO_SOURCE_TYPES.OTHER;
      otherVideoUrlInput = url;
      lastProbedUrl = url;
    }

    showLessonBuilder = true;
    courseError = '';
    courseFeedback = '';
    requestAnimationFrame(() => {
      lessonFormEl?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    });
  }

  function cancelLessonBuilder() {
    uploadAbortController?.abort();
    resetLessonForm();
    editingLessonId = null;
    showLessonBuilder = false;
  }

  function resetLessonForm() {
    lessonTitle = '';
    lessonSummary = '';
    lessonIsFreePreview = false;
    selectedVideoFile = null;
    localVideoPreviewUrl = '';
    uploadedVideoUrl = '';
    uploadProgress = null;
    youtubeUrlInput = '';
    youtubeWarning = '';
    youtubeWarningSource = '';
    youtubeShowGuideCta = false;
    otherVideoUrlInput = '';
    otherVideoWarning = '';
    otherShowDriveGuideCta = false;
    otherPreviewFailed = false;
    lessonHours = 0;
    lessonMinutes = 0;
    lessonSeconds = 0;
    durationSourceMode = 'manual';
    durationStatusNote = '';
    lastProbedUrl = '';
  }

  async function addLesson(event: SubmitEvent) {
    event.preventDefault();
    if (!selectedCourse || !lessonModuleId) return;
    courseError = '';
    courseFeedback = '';

    let resolvedVideoUrl = '';
    if (lessonSourceType === VIDEO_SOURCE_TYPES.UPLOAD) {
      if (selectedVideoFile && !uploadedVideoUrl) {
        const uploaded = await startChunkedVideoUpload();
        if (!uploaded) return;
        resolvedVideoUrl = uploaded;
      } else if (uploadedVideoUrl) {
        resolvedVideoUrl = uploadedVideoUrl;
      } else {
        courseError = 'Pilih file video terlebih dahulu untuk diunggah.';
        return;
      }
    } else if (lessonSourceType === VIDEO_SOURCE_TYPES.YOUTUBE) {
      const ytId = parseYouTubeVideoId(youtubeUrlInput);
      if (!ytId) {
        courseError =
          'Masukkan tautan YouTube yang valid (misalnya https://www.youtube.com/watch?v=... atau https://youtu.be/...).';
        return;
      }
      resolvedVideoUrl = `https://www.youtube.com/embed/${ytId}`;
    } else {
      const cleanOtherUrl = otherVideoUrlInput.trim();
      if (!cleanOtherUrl) {
        courseError = 'Masukkan tautan video terlebih dahulu.';
        return;
      }
      resolvedVideoUrl = cleanOtherUrl;
    }

    if (totalLessonDurationSeconds < 1) {
      courseError =
        'Durasi video belum terdeteksi (minimal 1 detik). Pastikan video dapat diputar atau klik Deteksi Durasi terlebih dahulu.';
      return;
    }

    const isEditing = editingLessonId !== null;
    addingLesson = true;
    try {
      const res = await fetch(`/api/creator/courses/${selectedCourse.id}/lessons`, {
        method: isEditing ? 'PUT' : 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ...(isEditing ? { lessonId: editingLessonId } : {}),
          moduleId: lessonModuleId,
          title: lessonTitle,
          summary: lessonSummary,
          videoUrl: resolvedVideoUrl,
          durationSeconds: totalLessonDurationSeconds,
          isFreePreview: lessonIsFreePreview,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(
          data.error || (isEditing ? 'Gagal memperbarui materi video.' : 'Gagal menambah materi video.')
        );
      }
      resetLessonForm();
      editingLessonId = null;
      showLessonBuilder = false;
      courseFeedback = isEditing
        ? 'Materi video berhasil diperbarui.'
        : 'Materi video berhasil ditambahkan ke modul.';
      await refreshCourses();
    } catch (err) {
      courseError =
        err instanceof Error
          ? err.message
          : isEditing
            ? 'Gagal memperbarui materi.'
            : 'Gagal menambah materi.';
    } finally {
      addingLesson = false;
    }
  }

  async function toggleLessonFreePreview(
    courseId: number,
    lessonId: number,
    nextState: boolean
  ) {
    togglingLessonId = lessonId;
    courseError = '';
    courseFeedback = '';
    try {
      const res = await fetch(`/api/creator/courses/${courseId}/lessons`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ lessonId, isFreePreview: nextState }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Gagal memperbarui status Free Preview.');
      }
      courseFeedback = nextState
        ? 'Materi ditandai sebagai Free Preview (dapat ditonton gratis sebelum membeli).'
        : 'Status Free Preview dicabut (materi terkunci untuk peserta berbayar).';
      await refreshCourses();
    } catch (err) {
      courseError =
        err instanceof Error ? err.message : 'Gagal memperbarui status Free Preview.';
    } finally {
      togglingLessonId = null;
    }
  }

  function requestDeleteConfirmation(action: PendingDeleteAction) {
    pendingDelete = action;
    confirmPressedOutside = false;
    confirmDialogEl?.showModal();
    queueMicrotask(() => {
      confirmCancelBtnEl?.focus();
    });
  }

  function closeConfirmDialog() {
    if (confirmingDelete) return;
    confirmDialogEl?.close();
  }

  function handleConfirmDialogClose() {
    if (confirmDialogEl) {
      confirmDialogEl.returnValue = '';
    }
    if (!confirmingDelete) {
      pendingDelete = null;
    }
  }

  function handleConfirmDialogCancel(event: Event) {
    if (confirmingDelete) {
      event.preventDefault();
    }
  }

  function isPointerOutsideDialog(event: PointerEvent, dialog: HTMLDialogElement | null): boolean {
    if (!dialog) return false;
    const rect = dialog.getBoundingClientRect();
    return (
      event.clientX < rect.left ||
      event.clientX > rect.right ||
      event.clientY < rect.top ||
      event.clientY > rect.bottom
    );
  }

  function handleConfirmPointerDown(event: PointerEvent) {
    if ('closedBy' in HTMLDialogElement.prototype) return;
    confirmPressedOutside = isPointerOutsideDialog(event, confirmDialogEl);
  }

  function handleConfirmPointerUp(event: PointerEvent) {
    if ('closedBy' in HTMLDialogElement.prototype) return;
    if (
      confirmPressedOutside &&
      !confirmingDelete &&
      isPointerOutsideDialog(event, confirmDialogEl)
    ) {
      confirmDialogEl?.close();
    }
    confirmPressedOutside = false;
  }

  async function executeConfirmedDelete() {
    if (!pendingDelete || confirmingDelete) return;
    const action = pendingDelete;
    confirmingDelete = true;
    try {
      if (action.kind === 'bank') {
        await performDeleteBankAccount(action.account);
      } else if (action.kind === 'lesson') {
        courseError = '';
        courseFeedback = '';
        const res = await fetch(`/api/creator/courses/${action.courseId}/lessons`, {
          method: 'DELETE',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ lessonId: action.lessonId }),
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok) {
          throw new Error(data.error || 'Gagal menghapus materi video.');
        }
        if (editingLessonId === action.lessonId) {
          cancelLessonBuilder();
        }
        courseFeedback = `Materi video "${action.title}" telah dihapus.`;
        await refreshCourses();
      } else if (action.kind === 'module') {
        courseError = '';
        courseFeedback = '';
        const res = await fetch(`/api/creator/courses/${action.courseId}/modules`, {
          method: 'DELETE',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ moduleId: action.moduleId }),
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok) {
          throw new Error(data.error || 'Gagal menghapus modul.');
        }
        if (editingModuleId === action.moduleId) {
          cancelEditModule();
        }
        if (lessonModuleId === action.moduleId && editingLessonId !== null) {
          cancelLessonBuilder();
        }
        courseFeedback = `Modul "${action.title}" telah dihapus.`;
        await refreshCourses();
      } else if (action.kind === 'course') {
        courseError = '';
        courseFeedback = '';
        const res = await fetch(`/api/creator/courses/${action.courseId}`, {
          method: 'DELETE',
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok) {
          throw new Error(data.error || 'Gagal menghapus pelatihan.');
        }
        if (editingCourseId === action.courseId) {
          cancelCourseForm();
        }
        cancelEditModule();
        cancelLessonBuilder();
        courseFeedback = `Pelatihan "${action.title}" telah diarsipkan dari katalog. Peserta yang sudah terdaftar tetap dapat mengakses materi dan sertifikat mereka.`;
        await refreshCourses();
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Gagal menghapus data.';
      if (action.kind === 'bank') {
        bankError = msg;
      } else {
        courseError = msg;
      }
    } finally {
      confirmingDelete = false;
      pendingDelete = null;
      confirmDialogEl?.close();
    }
  }

  function describeEmailNotice(
    emailLog: { deliveryStatus?: string; errorMessage?: string | null } | null | undefined,
    recipientEmail: string
  ): string {
    if (!emailLog) {
      return '';
    }
    if (emailLog.deliveryStatus === EMAIL_DELIVERY_STATUSES.SENT) {
      return ` Email notifikasi telah dikirim ke ${recipientEmail}.`;
    }
    if (emailLog.deliveryStatus === EMAIL_DELIVERY_STATUSES.FAILED) {
      return ` Email ke ${recipientEmail} gagal dikirim (${emailLog.errorMessage || 'periksa konfigurasi SMTP'}).`;
    }
    return ` Pratinjau email tersimpan untuk ${recipientEmail} (mode preview lokal, isi SMTP_HOST di .env untuk pengiriman langsung).`;
  }

  async function verifyOrder(orderId: number) {
    processingOrderId = orderId;
    paymentError = '';
    paymentFeedback = '';
    try {
      const res = await fetch(`/api/orders/${orderId}/verify`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          verificationNote: 'Transfer diterima dan diverifikasi manual.',
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Gagal memverifikasi pembayaran.');
      }
      const payoutNoteText =
        data.order.payoutStatus === PAYOUT_STATUSES.UNPAID
          ? ` Hak Creator sebesar ${formatRupiah(data.order.payoutAmountIdr)} otomatis tercatat pada tab Pencairan Creator.`
          : '';
      paymentFeedback = `Pesanan ${data.order.orderCode} terverifikasi. Akses belajar pembeli langsung aktif.${payoutNoteText}${describeEmailNotice(data.emailLog, data.order.buyerEmail)}`;
      await Promise.all([refreshPayments(), refreshPayouts()]);
    } catch (err) {
      paymentError = err instanceof Error ? err.message : 'Verifikasi gagal.';
    } finally {
      processingOrderId = null;
    }
  }

  async function rejectOrder(orderId: number) {
    processingOrderId = orderId;
    paymentError = '';
    paymentFeedback = '';
    try {
      const res = await fetch(`/api/orders/${orderId}/reject`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          verificationNote: 'Pesanan dibatalkan (dana transfer belum ditemukan pada rekening tujuan).',
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Gagal membatalkan pesanan.');
      }
      paymentFeedback = `Pesanan ${data.order.orderCode} berhasil dibatalkan (Cancel).${describeEmailNotice(data.emailLog, data.order.buyerEmail)}`;
      await refreshPayments();
    } catch (err) {
      paymentError = err instanceof Error ? err.message : 'Gagal memperbarui status.';
    } finally {
      processingOrderId = null;
    }
  }

  function handleDialogBackdropClick(
    event: MouseEvent,
    dialog: HTMLDialogElement | null
  ) {
    if (!dialog) return;
    const rect = dialog.getBoundingClientRect();
    const isOutside =
      event.clientX < rect.left ||
      event.clientX > rect.right ||
      event.clientY < rect.top ||
      event.clientY > rect.bottom;
    if (isOutside) {
      dialog.close();
    }
  }

  let cachedDisplayTransitionSupport: boolean | undefined;
  function canTransitionDisplay(): boolean {
    if (cachedDisplayTransitionSupport !== undefined) return cachedDisplayTransitionSupport;
    if (
      typeof window === 'undefined' ||
      !window.CSS?.supports?.('transition-behavior', 'allow-discrete') ||
      !document.body
    ) {
      return false;
    }
    const probe = document.createElement('div');
    // Shorthand intentionally tests real allow-discrete display transitions (Firefox bug 1882408)
    probe.style.cssText = 'transition: display 1s allow-discrete !important; display: block;';
    document.body.appendChild(probe);
    getComputedStyle(probe).display;
    probe.style.display = 'none';
    cachedDisplayTransitionSupport = getComputedStyle(probe).display === 'block';
    probe.remove();
    return cachedDisplayTransitionSupport;
  }

  function supportsTopLayerExit(): boolean {
    return (
      typeof window !== 'undefined' &&
      Boolean(window.CSS?.supports?.('overlay', 'auto')) &&
      canTransitionDisplay()
    );
  }

  function openVisibilityGuideDrawer(provider: 'youtube' | 'google-drive') {
    if (!ytGuideDrawerEl) return;
    ytGuideDrawerEl.removeAttribute('data-closing');
    activeGuideProvider = provider;
    ytGuideMediaView = 'video';
    if (!ytGuideDrawerEl.open) {
      ytGuideDrawerEl.showModal();
    }
    ytGuideDrawerOpen = true;
    const prefersReducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    if (!prefersReducedMotion) {
      requestAnimationFrame(() => {
        if (!ytGuideVideoEl) return;
        ytGuideVideoEl.currentTime = 0;
        void ytGuideVideoEl.play().catch(() => {});
      });
    }
  }

  function showYouTubeGuideVideo() {
    ytGuideMediaView = 'video';
    requestAnimationFrame(() => {
      if (!ytGuideVideoEl) return;
      ytGuideVideoEl.currentTime = 0;
      void ytGuideVideoEl.play().catch(() => {});
    });
  }

  function selectYouTubeGuideStep(step: 1 | 2 | 3 | 4) {
    ytGuideVideoEl?.pause();
    ytGuideMediaView = step;
  }

  function replayYouTubeGuideVideo() {
    if (!ytGuideVideoEl) return;
    ytGuideVideoEl.currentTime = 0;
    void ytGuideVideoEl.play().catch(() => {});
  }

  async function closeYouTubeGuideDrawer() {
    if (!ytGuideDrawerEl || !ytGuideDrawerEl.open) {
      ytGuideDrawerOpen = false;
      return;
    }
    if (!supportsTopLayerExit()) {
      ytGuideDrawerEl.setAttribute('data-closing', '');
      const animations = ytGuideDrawerEl.getAnimations({ subtree: true });
      if (animations.length > 0) {
        await Promise.race([
          Promise.allSettled(animations.map((anim) => anim.finished)),
          new Promise((resolve) => setTimeout(resolve, 600)),
        ]);
      }
      if (!ytGuideDrawerEl || !ytGuideDrawerEl.hasAttribute('data-closing')) return;
      ytGuideDrawerEl.removeAttribute('data-closing');
    }
    ytGuideDrawerEl.close();
  }

  function handleYouTubeGuideCancel(event: Event) {
    if (!event.cancelable) return;
    if (!supportsTopLayerExit()) {
      event.preventDefault();
      void closeYouTubeGuideDrawer();
    }
  }

  function handleYouTubeGuideClick(event: MouseEvent) {
    if (!ytGuideDrawerEl || 'closedBy' in HTMLDialogElement.prototype) return;
    if (event.target !== ytGuideDrawerEl) return;
    const rect = ytGuideDrawerEl.getBoundingClientRect();
    const insideContent =
      rect.top <= event.clientY &&
      event.clientY <= rect.top + rect.height &&
      rect.left <= event.clientX &&
      event.clientX <= rect.left + rect.width;
    if (!insideContent) {
      void closeYouTubeGuideDrawer();
    }
  }

  function handleYouTubeGuideClose() {
    ytGuideDrawerEl?.removeAttribute('data-closing');
    ytGuideVideoEl?.pause();
    ytGuideDrawerOpen = false;
  }

  async function retryDetectionFromGuideDrawer() {
    const provider = activeGuideProvider;
    await closeYouTubeGuideDrawer();
    if (provider === 'google-drive') {
      if (!parsedOtherDriveId) return;
      otherPreviewRefreshTick += 1;
      await probeRemoteVideoDuration(otherVideoUrlInput, 'Google Drive');
      return;
    }
    if (!parsedYouTubeId) return;
    youtubePreviewRefreshTick += 1;
    await probeRemoteVideoDuration(youtubeUrlInput, 'YouTube');
  }

  async function openEmailPreview(orderId: number) {
    loadingEmail = true;
    emailPreviewHtml = '';
    emailPreviewSubject = 'Memuat pratinjau email...';
    emailPreviewRecipient = '';
    emailPreviewStatus = '';
    emailPreviewError = '';
    emailDialogEl?.showModal();
    try {
      const res = await fetch(`/api/orders/${orderId}/email`);
      const data = await res.json();
      if (!res.ok || !data.emailLog) {
        emailPreviewSubject = 'Log email tidak tersedia untuk pesanan ini.';
        return;
      }
      emailPreviewSubject = data.emailLog.subject;
      emailPreviewRecipient = data.emailLog.recipientEmail;
      emailPreviewStatus = data.emailLog.deliveryStatus;
      emailPreviewError = data.emailLog.errorMessage || '';
      emailPreviewHtml = data.emailLog.htmlBody;
    } finally {
      loadingEmail = false;
    }
  }
</script>

<div class="studio-shell">
  {#if showCreatorOnboarding}
    <CreatorOnboardingSection
      {profile}
      {bankAccounts}
      onProfileUpdated={(updatedUser) => {
        profile = updatedUser;
      }}
      onBankAccountsUpdated={(accounts) => {
        bankAccounts = accounts;
        refreshCourses();
      }}
      onOnboardingCompleted={() => {
        onboardingJustCompleted = true;
        refreshCourses();
      }}
    />
  {:else if onboardingJustCompleted}
    <div class="alert alert-success" role="status" aria-live="polite">
      <strong>Persiapan akun Creator selesai.</strong> Info pribadi dan rekening pencairan dana Anda sudah aktif. Anda kini siap membuat dan memublikasikan pelatihan video.
    </div>
  {:else if bankAccounts.length === 0}
    <div class="alert alert-info bank-warning">
      {#if isAdmin}
        <strong>Konfigurasi rekening tujuan transfer resmi belum diisi.</strong> Tambahkan minimal satu rekening bank agar peserta dapat melakukan pembayaran pelatihan berbayar.
      {:else}
        <strong>Rekening pencairan dana belum diisi.</strong> Tambahkan minimal satu rekening bank agar Admin dapat mencairkan hasil penjualan pelatihan berbayar Anda.
      {/if}
      <button type="button" class="btn btn-primary btn-sm" onclick={() => (activeTab = 'bank')}>
        Tambah Rekening Sekarang
      </button>
    </div>
  {/if}

  <div class="studio-tabs" role="tablist" aria-label={isAdmin ? 'Menu Studio Admin' : 'Menu Studio Creator'}>
    <button
      type="button"
      role="tab"
      aria-selected={activeTab === 'payments'}
      class="studio-tab"
      class:studio-tab--active={activeTab === 'payments'}
      onclick={() => (activeTab = 'payments')}
    >
      <Icon name="verify-check" size={18} />
      <span>{isAdmin ? 'Verifikasi Pembayaran' : 'Pesanan Masuk'}</span>
      {#if pendingOrdersCount > 0}
        <span class="tab-counter mono">{pendingOrdersCount}</span>
      {/if}
    </button>

    <button
      type="button"
      role="tab"
      aria-selected={activeTab === 'payouts'}
      class="studio-tab"
      class:studio-tab--active={activeTab === 'payouts'}
      onclick={() => (activeTab = 'payouts')}
    >
      <Icon name="invoice-mail" size={18} />
      <span>{isAdmin ? 'Pencairan Creator' : 'Pencairan Dana'}</span>
      {#if payoutSummary.unpaidCount > 0}
        <span class="tab-counter mono">{payoutSummary.unpaidCount}</span>
      {/if}
    </button>

    <button
      type="button"
      role="tab"
      aria-selected={activeTab === 'courses'}
      class="studio-tab"
      class:studio-tab--active={activeTab === 'courses'}
      onclick={() => (activeTab = 'courses')}
    >
      <Icon name="creator-studio" size={18} />
      <span>Pelatihan &amp; Video</span>
      <span class="tab-muted-count mono">{courses.length}</span>
    </button>

    <button
      type="button"
      role="tab"
      aria-selected={activeTab === 'bank'}
      class="studio-tab"
      class:studio-tab--active={activeTab === 'bank'}
      onclick={() => (activeTab = 'bank')}
    >
      <Icon name="bank-ledger" size={18} />
      <span>{isAdmin ? 'Rekening Transfer' : 'Rekening Pencairan'}</span>
      <span class="tab-muted-count mono">{bankAccounts.length}</span>
    </button>
  </div>

  <!-- TAB 1: VERIFIKASI PEMBAYARAN MANUAL -->
  {#if activeTab === 'payments'}
    <div class="studio-panel" role="tabpanel" aria-label={isAdmin ? 'Verifikasi Pembayaran Manual' : 'Daftar Pesanan Masuk'}>
      <div class="panel-head">
        <div>
          <h2>{isAdmin ? 'Verifikasi Pembayaran Manual' : 'Daftar Pesanan & Status Verifikasi'}</h2>
          <p>
            {#if isAdmin}
              Seluruh transfer peserta masuk ke rekening resmi Admin. Periksa bukti transfer dan mutasi rekening, lalu klik Verifikasi Sudah Bayar.
            {:else}
              Pembayaran peserta (harga pelatihan + biaya aplikasi {PLATFORM_FEE_PERCENT}%) masuk ke rekening resmi Admin. Setelah diverifikasi, hak 100% harga pelatihan Anda tercatat pada menu Pencairan Dana.
            {/if}
          </p>
        </div>
        <button
          type="button"
          class="btn btn-secondary btn-sm"
          disabled={loadingPayments}
          onclick={refreshPayments}
        >
          {loadingPayments ? 'Memuat...' : 'Muat Ulang Data'}
        </button>
      </div>

      <div class="filter-bar" role="region" aria-label="Filter daftar pembayaran">
        <div class="filter-controls">
          {#if isAdmin}
            <div class="filter-field">
              <label for="payment-scope-filter" class="filter-label">Cakupan</label>
              <select
                id="payment-scope-filter"
                class="select filter-select"
                value={paymentScope}
                disabled={loadingPayments}
                onchange={handlePaymentScopeSelect}
              >
                <option value="own">Produk Saya</option>
                <option value="others">
                  Produk Creator Lain{otherCreatorsPendingCount > 0
                    ? ` (${otherCreatorsPendingCount} menunggu)`
                    : otherCreatorsTotalCount > 0
                      ? ` (${otherCreatorsTotalCount})`
                      : ''}
                </option>
                <option value="all">Semua Produk</option>
              </select>
            </div>

            {#if paymentScope !== 'own' && paymentAvailableCreators.length > 0}
              <div class="filter-field">
                <label for="payment-creator-filter" class="filter-label">Creator</label>
                <select
                  id="payment-creator-filter"
                  class="select filter-select"
                  value={paymentCreatorFilterId ?? ''}
                  disabled={loadingPayments}
                  onchange={selectPaymentCreatorFilter}
                >
                  <option value="">Semua Creator</option>
                  {#each paymentAvailableCreators as creator (creator.id)}
                    <option value={creator.id}>{creator.fullName}</option>
                  {/each}
                </select>
              </div>
            {/if}
          {/if}

          <div class="filter-field">
            <label for="payment-status-filter" class="filter-label">Status</label>
            <select
              id="payment-status-filter"
              class="select filter-select"
              value={paymentFilter}
              disabled={loadingPayments}
              onchange={handlePaymentFilterSelect}
            >
              {#each paymentFilterTabs as tab}
                <option value={tab.value}>{tab.label} ({paymentCounts[tab.value]})</option>
              {/each}
            </select>
          </div>
        </div>

        {#if isAdmin && paymentScope === 'own' && otherCreatorsPendingCount > 0}
          <button
            type="button"
            class="btn btn-accent btn-sm filter-quick-action"
            disabled={loadingPayments}
            onclick={() => selectPaymentScope('others')}
          >
            Lihat {otherCreatorsPendingCount} menunggu di Creator lain
          </button>
        {/if}
      </div>

      {#if paymentFeedback}
        <div class="alert alert-success" role="status" aria-live="polite">{paymentFeedback}</div>
      {/if}
      {#if paymentError}
        <div class="alert alert-error" role="alert">{paymentError}</div>
      {/if}

      {#if loadingPayments && orders.length === 0}
        <div class="empty-panel" role="status" aria-live="polite">
          <p>Memuat daftar pesanan pembayaran...</p>
        </div>
      {:else if orders.length === 0}
        <div class="empty-panel">
          <Icon name="invoice-mail" size={28} />
          {#if paymentFilter === 'ALL'}
            <h3>
              {#if isAdmin && paymentScope === 'others'}
                Belum ada pesanan pada produk Creator lain
              {:else}
                Belum ada pesanan pada cakupan ini
              {/if}
            </h3>
            <p>
              {#if isAdmin && paymentScope === 'own' && otherCreatorsTotalCount > 0}
                Pesanan pada produk Anda sendiri masih kosong, namun ada {otherCreatorsTotalCount} pesanan milik Creator lain yang masuk ke rekening Admin.
              {:else}
                Pesanan dari peserta yang membeli pelatihan berbayar akan muncul di sini beserta rincian biaya aplikasi dan bukti transfernya.
              {/if}
            </p>
            {#if isAdmin && paymentScope === 'own' && otherCreatorsTotalCount > 0}
              <button
                type="button"
                class="btn btn-primary btn-sm"
                onclick={() => selectPaymentScope('others')}
              >
                Buka Pesanan Produk Creator Lain ({otherCreatorsTotalCount})
              </button>
            {/if}
          {:else}
            <h3>Belum ada pesanan dengan status {paymentFilterLabel(paymentFilter)}</h3>
            <p>Tidak ditemukan transaksi pada filter status ini.</p>
            <button
              type="button"
              class="btn btn-secondary btn-sm"
              onclick={() => selectPaymentFilter('ALL')}
            >
              Tampilkan Semua Status ({paymentCounts.ALL})
            </button>
          {/if}
        </div>
      {:else}
        <div tabindex="0" role="region" aria-labelledby="payment-table-caption" class="table-wrapper">
          <table class="data-table">
            <caption id="payment-table-caption">
              Daftar Pesanan & Status Verifikasi Pembayaran ({paymentFilterLabel(paymentFilter)}: {paymentTotalItems} pesanan)
            </caption>
            <thead>
              <tr>
                <th>Kode & Tanggal</th>
                <th>Pembeli</th>
                <th>Pelatihan</th>
                <th>Nominal & Rekening Tujuan</th>
                <th>Status & Bukti</th>
                <th>{isAdmin ? 'Aksi Verifikasi' : 'Detail'}</th>
              </tr>
            </thead>
            <tbody>
              {#each orders as order (order.id)}
                <tr>
                  <th>
                    <div class="mono order-code">{order.orderCode}</div>
                    <div class="cell-sub">{formatDateTimeIndonesia(order.createdAt)}</div>
                    {#if order.status === PAYMENT_STATUSES.PENDING && order.expiresAt}
                      <div class="cell-sub mono">Batas: {formatDateTimeIndonesia(order.expiresAt)}</div>
                    {/if}
                  </th>
                  <td data-label="Pembeli">
                    <strong>{order.buyerName}</strong>
                    <div class="cell-sub mono">{order.buyerEmail}</div>
                  </td>
                  <td data-label="Pelatihan">
                    <strong>{order.courseTitle}</strong>
                    <div class="cell-sub">
                      Creator: {order.creatorName}
                      {#if isAdmin && order.creatorId !== profile.id}
                        <span class="creator-ext-badge">Creator Lain</span>
                      {/if}
                    </div>
                  </td>
                  <td data-label="Transfer">
                    <div class="mono amount-cell">{formatRupiah(order.amountIdr, { freeOnZero: false })}</div>
                    {#if order.platformFeeIdr > 0}
                      <div class="cell-sub mono">
                        Kelas {formatRupiah(order.basePriceIdr, { freeOnZero: false })} + Fee {PLATFORM_FEE_PERCENT}% ({formatRupiah(order.platformFeeIdr, { freeOnZero: false })})
                      </div>
                    {/if}
                    <div class="cell-sub">{order.bankName}</div>
                    <div class="cell-sub mono">{order.bankAccountNumber} · {order.bankAccountHolder}</div>
                  </td>
                  <td data-label="Status">
                    <span
                      class={`status-tag ${
                        order.status === PAYMENT_STATUSES.VERIFIED
                          ? 'status-tag--verified'
                          : order.status === PAYMENT_STATUSES.PENDING
                            ? 'status-tag--pending'
                            : order.status === PAYMENT_STATUSES.EXPIRED
                              ? 'status-tag--expired'
                              : 'status-tag--rejected'
                      }`}
                    >
                      {PAYMENT_STATUS_LABELS[order.status]}
                    </span>

                    {#if order.paymentProofUrl}
                      <div class="proof-status-line">
                        Bukti diunggah{order.paymentConfirmedAt
                          ? ` · ${formatDateTimeIndonesia(order.paymentConfirmedAt)}`
                          : ''}
                      </div>
                      {#if order.paymentProofNote}
                        <div class="cell-sub">Catatan pembeli: {order.paymentProofNote}</div>
                      {/if}
                    {:else if order.status === PAYMENT_STATUSES.PENDING}
                      <div class="cell-sub">Belum mengunggah bukti transfer</div>
                    {/if}

                    {#if order.status === PAYMENT_STATUSES.VERIFIED && order.payoutStatus !== PAYOUT_STATUSES.NOT_APPLICABLE}
                      <div class="payout-inline-wrap">
                        <span
                          class={`payout-chip ${
                            order.payoutStatus === PAYOUT_STATUSES.PAID
                              ? 'payout-chip--paid'
                              : 'payout-chip--unpaid'
                          }`}
                        >
                          Pencairan: {PAYOUT_STATUS_LABELS[order.payoutStatus]}
                        </span>
                      </div>
                    {/if}

                    {#if order.verificationNote}
                      <div class="cell-sub">{order.verificationNote}</div>
                    {/if}
                  </td>
                  <td data-label="Aksi">
                    <div class="row-actions">
                      {#if isAdmin && order.paymentProofUrl}
                        <button
                          type="button"
                          class="btn btn-secondary btn-sm"
                          onclick={() =>
                            openProofViewer({
                              title: `Bukti Transfer ${order.orderCode}`,
                              subtitle: `${order.buyerName} · Total ${formatRupiah(order.amountIdr)} ke ${order.bankName}`,
                              note: order.paymentProofNote,
                              apiUrl: `/api/orders/${order.id}/proof`,
                              storedPath: order.paymentProofUrl!,
                            })}
                        >
                          <Icon name="eye-open" size={15} />
                          Lihat Bukti
                        </button>
                      {/if}

                      {#if isAdmin && (order.status === PAYMENT_STATUSES.PENDING || order.status === PAYMENT_STATUSES.EXPIRED)}
                        <button
                          type="button"
                          class="btn btn-primary btn-sm"
                          disabled={processingOrderId === order.id}
                          onclick={() => verifyOrder(order.id)}
                        >
                          <Icon name="verify-check" size={15} />
                          {processingOrderId === order.id ? 'Memproses...' : 'Sudah Bayar'}
                        </button>
                      {/if}

                      {#if isAdmin && order.status === PAYMENT_STATUSES.VERIFIED && order.payoutStatus === PAYOUT_STATUSES.UNPAID}
                        <button
                          type="button"
                          class="btn btn-accent btn-sm"
                          onclick={() => openDisburseDialog(order)}
                        >
                          <Icon name="bank-ledger" size={15} />
                          Cairkan Dana
                        </button>
                      {/if}

                      <button
                        type="button"
                        class="btn btn-secondary btn-sm"
                        onclick={() => openEmailPreview(order.id)}
                      >
                        <Icon name="invoice-mail" size={15} />
                        {order.status === PAYMENT_STATUSES.VERIFIED
                          ? 'Email Konfirmasi'
                          : order.status === PAYMENT_STATUSES.CANCELLED
                            ? 'Email Pembatalan'
                            : 'Email Tagihan'}
                      </button>

                      {#if isAdmin && order.status === PAYMENT_STATUSES.PENDING}
                        <button
                          type="button"
                          class="btn-danger-ghost"
                          disabled={processingOrderId === order.id}
                          onclick={() => rejectOrder(order.id)}
                        >
                          Batalkan Pesanan
                        </button>
                      {/if}

                      {#if !isAdmin && order.status === PAYMENT_STATUSES.PENDING}
                        <span class="cell-sub">Menunggu verifikasi Admin</span>
                      {/if}
                    </div>
                  </td>
                </tr>
              {/each}
            </tbody>
          </table>
        </div>

        <nav class="pagination-bar" aria-label="Navigasi halaman daftar pembayaran">
          <p class="pagination-summary mono" role="status" aria-live="polite">
            Menampilkan {paymentRangeStart}–{paymentRangeEnd} dari {paymentTotalItems} pesanan · Halaman {paymentPage} dari {paymentTotalPages}
          </p>

          <div class="pagination-controls">
            <button
              type="button"
              class="page-btn"
              disabled={paymentPage <= 1 || loadingPayments}
              onclick={() => goToPaymentPage(paymentPage - 1)}
            >
              Sebelumnya
            </button>

            {#each paymentPaginationNumbers as item, idx (`${item}-${idx}`)}
              {#if item === 'ellipsis'}
                <span class="page-ellipsis" aria-hidden="true">…</span>
              {:else}
                <button
                  type="button"
                  class="page-btn page-btn--num mono"
                  aria-current={item === paymentPage ? 'page' : undefined}
                  disabled={loadingPayments}
                  onclick={() => goToPaymentPage(item)}
                >
                  {item}
                </button>
              {/if}
            {/each}

            <button
              type="button"
              class="page-btn"
              disabled={paymentPage >= paymentTotalPages || loadingPayments}
              onclick={() => goToPaymentPage(paymentPage + 1)}
            >
              Berikutnya
            </button>
          </div>
        </nav>
      {/if}
    </div>
  {/if}

  <!-- TAB 2: PENCAIRAN DANA CREATOR -->
  {#if activeTab === 'payouts'}
    <div class="studio-panel" role="tabpanel" aria-label={isAdmin ? 'Pencairan Dana Creator' : 'Status Pencairan Dana Anda'}>
      <div class="panel-head">
        <div>
          <h2>{isAdmin ? 'Pencairan Dana ke Creator' : 'Status Pencairan Dana Anda'}</h2>
          <p>
            {#if isAdmin}
              Pantau seluruh transaksi produk Creator lain yang sudah terverifikasi dan lacak mana yang belum dicairkan ke rekening Creator. Hak Creator sebesar 100% harga kelas, sedangkan biaya aplikasi {PLATFORM_FEE_PERCENT}% menjadi pendapatan platform.
            {:else}
              Pantau seluruh transaksi pelatihan Anda yang sudah diverifikasi Admin beserta status pencairan 100% harga kelas ke rekening utama Anda.
            {/if}
          </p>
        </div>
        <button
          type="button"
          class="btn btn-secondary btn-sm"
          disabled={loadingPayouts}
          onclick={refreshPayouts}
        >
          {loadingPayouts ? 'Memuat...' : 'Muat Ulang Data'}
        </button>
      </div>

      <div class="payout-metrics-grid" class:payout-metrics-grid--two={!isAdmin}>
        <div class="metric-card metric-card--unpaid">
          <span class="metric-kicker mono">BELUM DICAIRKAN</span>
          <strong class="metric-amount mono">
            {formatRupiah(payoutSummary.unpaidAmountIdr, { freeOnZero: false })}
          </strong>
          <span class="metric-sub">{payoutSummary.unpaidCount} pesanan terverifikasi menunggu transfer</span>
        </div>

        <div class="metric-card metric-card--paid">
          <span class="metric-kicker mono">SUDAH DICAIRKAN</span>
          <strong class="metric-amount mono">
            {formatRupiah(payoutSummary.paidAmountIdr, { freeOnZero: false })}
          </strong>
          <span class="metric-sub">{payoutSummary.paidCount} pesanan selesai ditransfer</span>
        </div>

        {#if isAdmin}
          <div class="metric-card metric-card--fee">
            <span class="metric-kicker mono">FEE APLIKASI ({PLATFORM_FEE_PERCENT}%)</span>
            <strong class="metric-amount mono">
              {formatRupiah(payoutSummary.totalPlatformFeeIdr, { freeOnZero: false })}
            </strong>
            <span class="metric-sub">
              Dari {payoutSummary.unpaidCount + payoutSummary.paidCount} transaksi terverifikasi Creator
            </span>
          </div>
        {/if}
      </div>

      <div class="filter-bar" role="region" aria-label="Filter daftar pencairan dana">
        <div class="filter-controls">
          <div class="filter-field">
            <label for="payout-status-filter" class="filter-label">Status</label>
            <select
              id="payout-status-filter"
              class="select filter-select"
              value={payoutFilter}
              disabled={loadingPayouts}
              onchange={handlePayoutFilterSelect}
            >
              {#each payoutFilterTabs as tab}
                <option value={tab.value}>
                  {tab.label} ({tab.value === 'UNPAID'
                    ? payoutSummary.unpaidCount
                    : tab.value === 'PAID'
                      ? payoutSummary.paidCount
                      : payoutSummary.unpaidCount + payoutSummary.paidCount})
                </option>
              {/each}
            </select>
          </div>

          {#if isAdmin && payoutAvailableCreators.length > 0}
            <div class="filter-field">
              <label for="payout-creator-filter" class="filter-label">Creator</label>
              <select
                id="payout-creator-filter"
                class="select filter-select"
                value={payoutCreatorFilterId ?? ''}
                disabled={loadingPayouts}
                onchange={selectPayoutCreatorFilter}
              >
                <option value="">Semua Creator</option>
                {#each payoutAvailableCreators as creator (creator.id)}
                  <option value={creator.id}>{creator.fullName}</option>
                {/each}
              </select>
            </div>
          {/if}
        </div>

        <span class="filter-summary mono">{payoutTotalItems} transaksi</span>
      </div>

      {#if payoutFeedback}
        <div class="alert alert-success" role="status" aria-live="polite">{payoutFeedback}</div>
      {/if}
      {#if payoutError}
        <div class="alert alert-error" role="alert">{payoutError}</div>
      {/if}

      {#if loadingPayouts && payoutOrders.length === 0}
        <div class="empty-panel" role="status" aria-live="polite">
          <p>Memuat daftar pencairan dana Creator...</p>
        </div>
      {:else if payoutOrders.length === 0}
        <div class="empty-panel">
          <Icon name="bank-ledger" size={28} />
          <h3>
            {#if payoutFilter === 'UNPAID'}
              Tidak ada dana Creator yang belum dicairkan
            {:else if payoutFilter === 'PAID'}
              Belum ada riwayat pencairan dana
            {:else}
              Belum ada transaksi pencairan dana
            {/if}
          </h3>
          <p>
            {#if isAdmin}
              Setiap pembayaran produk Creator lain yang Anda verifikasi (ACC) akan otomatis masuk ke daftar pencairan ini.
            {:else}
              Penjualan pelatihan Anda yang sudah diverifikasi Admin akan muncul di sini beserta status pencairannya.
            {/if}
          </p>
        </div>
      {:else}
        <div tabindex="0" role="region" aria-labelledby="payout-table-caption" class="table-wrapper">
          <table class="data-table">
            <caption id="payout-table-caption">
              Daftar Pencairan Dana Creator ({payoutTotalItems} transaksi)
            </caption>
            <thead>
              <tr>
                <th>Kode & Verifikasi</th>
                <th>Pelatihan & Pembeli</th>
                <th>{isAdmin ? 'Creator & Rekening Pencairan' : 'Rekening Pencairan Anda'}</th>
                <th>Rincian Dana</th>
                <th>Status Pencairan</th>
                <th>Aksi</th>
              </tr>
            </thead>
            <tbody>
              {#each payoutOrders as order (order.id)}
                {@const creatorWaUrl = isAdmin
                  ? buildWhatsAppUrl(
                      order.creatorPhone,
                      `Halo ${order.creatorName}, terkait pencairan dana pesanan ${order.orderCode} (${order.courseTitle}) sebesar ${formatRupiah(order.payoutAmountIdr)}.`
                    )
                  : null}
                <tr>
                  <th>
                    <div class="mono order-code">{order.orderCode}</div>
                    <div class="cell-sub">
                      ACC: {formatDateTimeIndonesia(order.verifiedAt ?? order.createdAt)}
                    </div>
                  </th>
                  <td data-label="Pelatihan">
                    <strong>{order.courseTitle}</strong>
                    <div class="cell-sub">Pembeli: {order.buyerName}</div>
                  </td>
                  <td data-label="Rekening Pencairan">
                    {#if isAdmin}
                      <strong>{order.creatorName}</strong>
                    {/if}
                    {#if order.creatorPayoutBankName && order.creatorPayoutAccountNumber}
                      <div class="cell-sub">{order.creatorPayoutBankName}</div>
                      <div class="payout-acct-row">
                        <span class="mono">{order.creatorPayoutAccountNumber}</span>
                        {#if isAdmin}
                          <button
                            type="button"
                            class="copy-mini-btn"
                            onclick={() =>
                              copyAccountNumber(
                                order.creatorPayoutAccountNumber!,
                                `payout-acct-${order.id}`
                              )}
                          >
                            {copiedAccountKey === `payout-acct-${order.id}` ? 'Tersalin' : 'Salin'}
                          </button>
                        {/if}
                      </div>
                      <div class="cell-sub">a.n. {order.creatorPayoutAccountHolder}</div>
                    {:else}
                      <div class="payout-missing-bank">
                        {#if isAdmin}
                          Creator belum mendaftarkan rekening bank.
                        {:else}
                          Belum ada rekening utama.
                          <button
                            type="button"
                            class="inline-link-btn"
                            onclick={() => (activeTab = 'bank')}
                          >
                            Atur Rekening
                          </button>
                        {/if}
                      </div>
                    {/if}

                    {#if creatorWaUrl}
                      <div class="cell-sub">
                        <a
                          href={creatorWaUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          class="yt-inline-link"
                        >
                          Hubungi WhatsApp Creator
                        </a>
                      </div>
                    {/if}
                  </td>
                  <td data-label="Rincian Dana">
                    <div class="mono payout-hak-cell">{formatRupiah(order.payoutAmountIdr, { freeOnZero: false })}</div>
                    <div class="cell-sub">Hak Creator (100% harga kelas)</div>
                    <div class="cell-sub mono">
                      Total bayar {formatRupiah(order.amountIdr, { freeOnZero: false })} · Fee {formatRupiah(order.platformFeeIdr, { freeOnZero: false })}
                    </div>
                  </td>
                  <td data-label="Status">
                    <span
                      class={`status-tag ${
                        order.payoutStatus === PAYOUT_STATUSES.PAID
                          ? 'status-tag--verified'
                          : 'status-tag--pending'
                      }`}
                    >
                      {PAYOUT_STATUS_LABELS[order.payoutStatus]}
                    </span>
                    {#if order.payoutStatus === PAYOUT_STATUSES.PAID && order.payoutAt}
                      <div class="cell-sub">
                        Dicairkan: {formatDateTimeIndonesia(order.payoutAt)}
                      </div>
                    {/if}
                    {#if order.payoutNote}
                      <div class="cell-sub">Catatan: {order.payoutNote}</div>
                    {/if}
                  </td>
                  <td data-label="Aksi">
                    <div class="row-actions">
                      {#if isAdmin && order.payoutStatus === PAYOUT_STATUSES.UNPAID}
                        <button
                          type="button"
                          class="btn btn-primary btn-sm"
                          onclick={() => openDisburseDialog(order)}
                        >
                          <Icon name="verify-check" size={15} />
                          Catat Pencairan
                        </button>
                      {/if}

                      {#if order.payoutStatus === PAYOUT_STATUSES.PAID && order.payoutProofUrl}
                        <button
                          type="button"
                          class="btn btn-secondary btn-sm"
                          onclick={() =>
                            openProofViewer({
                              title: `Bukti Pencairan ${order.orderCode}`,
                              subtitle: `Transfer ke ${order.creatorName} sebesar ${formatRupiah(order.payoutAmountIdr)}`,
                              note: order.payoutNote,
                              apiUrl: `/api/orders/${order.id}/payout-proof`,
                              storedPath: order.payoutProofUrl!,
                            })}
                        >
                          <Icon name="eye-open" size={15} />
                          Lihat Bukti Pencairan
                        </button>
                      {:else if order.payoutStatus === PAYOUT_STATUSES.PAID}
                        <span class="cell-sub">Dicairkan tanpa lampiran</span>
                      {:else if !isAdmin}
                        <span class="cell-sub">Menunggu transfer Admin</span>
                      {/if}
                    </div>
                  </td>
                </tr>
              {/each}
            </tbody>
          </table>
        </div>

        <nav class="pagination-bar" aria-label="Navigasi halaman pencairan dana">
          <p class="pagination-summary mono" role="status" aria-live="polite">
            Menampilkan {payoutRangeStart}–{payoutRangeEnd} dari {payoutTotalItems} transaksi · Halaman {payoutPage} dari {payoutTotalPages}
          </p>

          <div class="pagination-controls">
            <button
              type="button"
              class="page-btn"
              disabled={payoutPage <= 1 || loadingPayouts}
              onclick={() => goToPayoutPage(payoutPage - 1)}
            >
              Sebelumnya
            </button>

            {#each payoutPaginationNumbers as item, idx (`p-${item}-${idx}`)}
              {#if item === 'ellipsis'}
                <span class="page-ellipsis" aria-hidden="true">…</span>
              {:else}
                <button
                  type="button"
                  class="page-btn page-btn--num mono"
                  aria-current={item === payoutPage ? 'page' : undefined}
                  disabled={loadingPayouts}
                  onclick={() => goToPayoutPage(item)}
                >
                  {item}
                </button>
              {/if}
            {/each}

            <button
              type="button"
              class="page-btn"
              disabled={payoutPage >= payoutTotalPages || loadingPayouts}
              onclick={() => goToPayoutPage(payoutPage + 1)}
            >
              Berikutnya
            </button>
          </div>
        </nav>
      {/if}
    </div>
  {/if}

  <!-- TAB 2: KELOLA PELATIHAN & KURIKULUM VIDEO -->
  {#if activeTab === 'courses'}
    <div class="studio-panel" role="tabpanel" aria-label="Kelola Pelatihan dan Materi Video">
      <div class="panel-head">
        <div>
          <h2>Kelola Pelatihan & Materi Video</h2>
          <p>Buat kelas gratis atau berbayar, lalu atur modul, video materi, dan pilihan Free Preview pada masing-masing video.</p>
        </div>
      </div>

      {#if courseFeedback}
        <div class="alert alert-success" role="status" aria-live="polite">{courseFeedback}</div>
      {/if}
      {#if courseError && !showCourseForm && !showLessonBuilder}
        <div class="alert alert-error" role="alert">{courseError}</div>
      {/if}

      {#if showCourseForm}
        <form bind:this={courseFormEl} class="form-card" novalidate onsubmit={saveCourse}>
          <div class="form-card-head">
            <h3>{editingCourseId !== null ? 'Edit Pelatihan' : 'Buat Pelatihan Baru'}</h3>
            <button type="button" class="btn btn-secondary btn-sm" onclick={cancelCourseForm}>
              Batal
            </button>
          </div>

          <div class="field">
            <label for="c-title">Judul Pelatihan <span class="req-mark" aria-hidden="true">*</span></label>
            <input
              id="c-title"
              type="text"
              class="input"
              class:input--invalid={Boolean(courseVisibleErrors.title)}
              required
              minlength={COURSE_FIELD_RULES.titleMin}
              maxlength={COURSE_FIELD_RULES.titleMax}
              aria-invalid={courseVisibleErrors.title ? 'true' : 'false'}
              aria-describedby="c-title-hint"
              placeholder="Contoh: Pengantar Analisis Kebijakan Publik"
              bind:value={cTitle}
              oninput={() => {
                if (cServerFieldErrors.title) {
                  cServerFieldErrors = { ...cServerFieldErrors, title: undefined };
                }
              }}
              onblur={() => (cTouched.title = true)}
            />
            <div id="c-title-hint" class="field-meta">
              {#if courseVisibleErrors.title}
                <span id="c-title-error" class="field-error-msg">
                  <Icon name="alert-diamond" size={14} />
                  <span>{courseVisibleErrors.title}</span>
                </span>
              {:else}
                <span>Min. {COURSE_FIELD_RULES.titleMin} karakter</span>
              {/if}
              <span class="field-meta-count" class:field-meta-count--err={Boolean(courseVisibleErrors.title)}>
                {cTitleLen}/{COURSE_FIELD_RULES.titleMax}
              </span>
            </div>
          </div>

          <div class="field">
            <label for="c-subtitle">Ringkasan Singkat (tampil di kartu katalog) <span class="req-mark" aria-hidden="true">*</span></label>
            <input
              id="c-subtitle"
              type="text"
              class="input"
              class:input--invalid={Boolean(courseVisibleErrors.subtitle)}
              required
              minlength={COURSE_FIELD_RULES.subtitleMin}
              maxlength={COURSE_FIELD_RULES.subtitleMax}
              aria-invalid={courseVisibleErrors.subtitle ? 'true' : 'false'}
              aria-describedby="c-subtitle-hint"
              placeholder="Jelaskan manfaat inti kelas ini dalam satu kalimat padat."
              bind:value={cSubtitle}
              oninput={() => {
                if (cServerFieldErrors.subtitle) {
                  cServerFieldErrors = { ...cServerFieldErrors, subtitle: undefined };
                }
              }}
              onblur={() => (cTouched.subtitle = true)}
            />
            <div id="c-subtitle-hint" class="field-meta">
              {#if courseVisibleErrors.subtitle}
                <span id="c-subtitle-error" class="field-error-msg">
                  <Icon name="alert-diamond" size={14} />
                  <span>{courseVisibleErrors.subtitle}</span>
                </span>
              {:else}
                <span>Min. {COURSE_FIELD_RULES.subtitleMin} karakter</span>
              {/if}
              <span class="field-meta-count" class:field-meta-count--err={Boolean(courseVisibleErrors.subtitle)}>
                {cSubtitleLen}/{COURSE_FIELD_RULES.subtitleMax}
              </span>
            </div>
          </div>

          <div class="field">
            <label for="c-desc">Deskripsi Lengkap Pelatihan <span class="req-mark" aria-hidden="true">*</span></label>
            <textarea
              id="c-desc"
              class="textarea"
              class:input--invalid={Boolean(courseVisibleErrors.description)}
              required
              minlength={COURSE_FIELD_RULES.descriptionMin}
              maxlength={COURSE_FIELD_RULES.descriptionMax}
              aria-invalid={courseVisibleErrors.description ? 'true' : 'false'}
              aria-describedby="c-desc-hint"
              placeholder="Uraikan cakupan materi, studi kasus, dan kompetensi yang dikuasai peserta."
              bind:value={cDescription}
              oninput={() => {
                if (cServerFieldErrors.description) {
                  cServerFieldErrors = { ...cServerFieldErrors, description: undefined };
                }
              }}
              onblur={() => (cTouched.description = true)}
            ></textarea>
            <div id="c-desc-hint" class="field-meta">
              {#if courseVisibleErrors.description}
                <span id="c-desc-error" class="field-error-msg">
                  <Icon name="alert-diamond" size={14} />
                  <span>{courseVisibleErrors.description}</span>
                </span>
              {:else}
                <span>Min. {COURSE_FIELD_RULES.descriptionMin} karakter</span>
              {/if}
              <span class="field-meta-count" class:field-meta-count--err={Boolean(courseVisibleErrors.description)}>
                {cDescriptionLen.toLocaleString('id-ID')}/{COURSE_FIELD_RULES.descriptionMax.toLocaleString('id-ID')}
              </span>
            </div>
          </div>

          <div class="form-grid-2">
            <div class="field">
              <label for="c-level">Tingkat</label>
              <select id="c-level" class="select" bind:value={cLevel}>
                {#each COURSE_LEVELS as lvl}
                  <option value={lvl}>{lvl}</option>
                {/each}
              </select>
            </div>

            <div class="field">
              <label for="c-thumb-upload">Gambar Sampul Pelatihan (opsional)</label>
              <div class="thumb-upload-box">
                <button
                  type="button"
                  class="thumb-preview-btn"
                  aria-label="Perbesar pratinjau gambar sampul"
                  title="Klik untuk memperbesar pratinjau gambar"
                  onclick={() => imagePreviewDialogEl?.showModal()}
                >
                  <img
                    src={activePreviewThumbnail}
                    alt="Pratinjau sampul pelatihan"
                    class="thumb-preview-img"
                    width="160"
                    height="100"
                  />
                  <span class="thumb-zoom-hint" aria-hidden="true">
                    <Icon name="search-lens" size={14} />
                  </span>
                </button>
                <div class="thumb-upload-controls">
                  <span class="thumb-state-label">
                    {isCustomThumbnail ? 'Sampul kustom terunggah' : 'Menggunakan ilustrasi default aplikasi'}
                  </span>
                  <div class="thumb-btn-row">
                    <label for="c-thumb-upload" class="btn btn-secondary btn-sm upload-label">
                      {uploadingThumbnail ? 'Mengunggah...' : 'Upload Gambar Sampul'}
                    </label>
                    <input
                      id="c-thumb-upload"
                      type="file"
                      accept="image/jpeg,image/png,image/webp"
                      class="visually-hidden"
                      onchange={handleThumbnailUpload}
                    />
                    {#if isCustomThumbnail}
                      <button
                        type="button"
                        class="btn btn-secondary btn-sm"
                        onclick={() => (cThumbnail = '')}
                      >
                        Pakai Default
                      </button>
                    {/if}
                  </div>
                  <span class="field-hint">
                    JPG, PNG, atau WebP (maks. 5 MB). Kosongkan untuk memakai ilustrasi bawaan aplikasi.
                  </span>
                </div>
              </div>
            </div>
          </div>

          <div class="form-grid-2">
            <div class="field">
              <label for="c-pricing">Model Harga Pelatihan</label>
              <select id="c-pricing" class="select" bind:value={cPricingType}>
                <option value={PRICING_TYPES.FREE}>Gratis (Rp0 + Sertifikat)</option>
                <option value={PRICING_TYPES.PAID}>Berbayar</option>
              </select>
            </div>

            {#if cPricingType !== PRICING_TYPES.FREE}
              <div class="field">
                <label for="c-price">Harga Pelatihan (Rupiah) <span class="req-mark" aria-hidden="true">*</span></label>
                <div class="currency-input-wrap">
                  <span class="currency-prefix mono" aria-hidden="true">Rp</span>
                  <input
                    id="c-price"
                    type="text"
                    inputmode="numeric"
                    autocomplete="off"
                    class="input mono currency-input"
                    class:input--invalid={Boolean(courseVisibleErrors.priceIdr)}
                    placeholder="95.000"
                    required
                    aria-invalid={courseVisibleErrors.priceIdr ? 'true' : 'false'}
                    aria-describedby="c-price-hint"
                    value={cPriceDisplay}
                    oninput={handlePriceInput}
                    onblur={() => (cTouched.priceIdr = true)}
                  />
                </div>
                <div id="c-price-hint" class="field-meta">
                  {#if courseVisibleErrors.priceIdr}
                    <span id="c-price-error" class="field-error-msg">
                      <Icon name="alert-diamond" size={14} />
                      <span>{courseVisibleErrors.priceIdr}</span>
                    </span>
                  {:else}
                    <span>Minimal Rp 10.000</span>
                  {/if}
                </div>
                <div class="fee-preview-box">
                  <div class="fee-preview-row">
                    <span>Harga Pelatihan Anda (Hak Anda 100%)</span>
                    <strong class="mono">{formatRupiah(coursePriceBreakdown.basePriceIdr, { freeOnZero: false })}</strong>
                  </div>
                  <div class="fee-preview-row">
                    <span>Biaya Aplikasi {PLATFORM_FEE_PERCENT}% (dibayar peserta)</span>
                    <span class="mono">+ {formatRupiah(coursePriceBreakdown.platformFeeIdr, { freeOnZero: false })}</span>
                  </div>
                  <div class="fee-preview-row fee-preview-row--total">
                    <span>Total Dibayar Peserta ke Rekening Admin</span>
                    <strong class="mono">{formatRupiah(coursePriceBreakdown.totalPayableIdr, { freeOnZero: false })}</strong>
                  </div>
                </div>
              </div>
            {/if}
          </div>

          {#if courseError}
            <div class="alert alert-error alert-mb-4" role="alert">
              <strong>Belum dapat disimpan:</strong> {courseError}
            </div>
          {/if}

          <div class="form-actions">
            <button type="submit" class="btn btn-primary" disabled={savingCourse || uploadingThumbnail}>
              {#if savingCourse}
                Menyimpan Pelatihan...
              {:else if editingCourseId !== null}
                Simpan Perubahan Pelatihan
              {:else}
                Publikasikan Pelatihan
              {/if}
            </button>
            <button type="button" class="btn btn-secondary" onclick={cancelCourseForm}>
              Batal
            </button>
          </div>
        </form>
      {/if}

      <div class="courses-workspace">
        <div class="course-list-col">
          <h3>Daftar Pelatihan ({courses.length})</h3>
          <button
            type="button"
            class="btn btn-accent course-list-create-btn"
            onclick={openNewCourseForm}
          >
            <Icon name="plus-mark" size={17} />
            <span>
              {showCourseForm && editingCourseId === null
                ? 'Tutup Form Buat Kelas'
                : 'Buat Pelatihan Baru'}
            </span>
          </button>
          {#if courses.length === 0}
            <p class="muted-note">Belum ada pelatihan. Klik Buat Pelatihan Baru di atas untuk memulai.</p>
          {:else}
            <ul class="manage-course-list">
              {#each courses as course (course.id)}
                <li>
                  <button
                    type="button"
                    class="manage-course-btn"
                    class:manage-course-btn--active={selectedCourse?.id === course.id}
                    onclick={() => {
                      selectedCourseId = course.id;
                      editingModuleId = null;
                      editingLessonId = null;
                      showLessonBuilder = false;
                    }}
                  >
                    <strong>{course.title}</strong>
                    <span class="manage-course-meta mono">
                      {#if course.pricingType === PRICING_TYPES.FREE}
                        Gratis · {course.lessonCount} video
                      {:else}
                        Berbayar · {formatRupiah(course.priceIdr)} · {course.lessonCount} video
                      {/if}
                    </span>
                  </button>
                </li>
              {/each}
            </ul>
          {/if}
        </div>

        {#if selectedCourse}
          <div class="curriculum-editor-col">
            <div class="editor-course-head">
              <div class="editor-course-topbar">
                <span
                  class={`status-tag ${
                    selectedCourse.pricingType === PRICING_TYPES.FREE
                      ? 'status-tag--free'
                      : 'status-tag--paid'
                  }`}
                >
                  {PRICING_LABELS[selectedCourse.pricingType]}
                </span>
                <a
                  href={`/pelatihan/${selectedCourse.slug}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  class="public-page-link"
                  title="Buka halaman publik pelatihan di tab baru"
                >
                  <span>Buka Halaman</span>
                  <Icon name="external-link" size={15} />
                </a>
              </div>

              <div>
                <h3>{selectedCourse.title}</h3>
                <p class="cell-sub">
                  {#if selectedCourse.pricingType === PRICING_TYPES.FREE}
                    Kelas gratis · Peserta dapat langsung belajar tanpa pembayaran
                  {:else}
                    {@const selectedBreakdown = calculatePaymentBreakdown(selectedCourse.priceIdr)}
                    Harga Anda: <strong class="mono">{formatRupiah(selectedBreakdown.basePriceIdr)}</strong> · Total dibayar peserta: <strong class="mono">{formatRupiah(selectedBreakdown.totalPayableIdr)}</strong> (termasuk biaya aplikasi {PLATFORM_FEE_PERCENT}%). Transfer peserta masuk ke rekening resmi Admin.
                  {/if}
                </p>
              </div>
              <div class="editor-head-btns">
                <button
                  type="button"
                  class="btn btn-primary btn-sm"
                  onclick={() => startEditCourse(selectedCourse)}
                >
                  <Icon name="creator-studio" size={15} />
                  Edit Pelatihan
                </button>
                {#if selectedCourse.modules.length > 0}
                  <button
                    type="button"
                    class="btn btn-accent btn-sm"
                    onclick={openNewLessonForm}
                  >
                    <Icon name="plus-mark" size={15} />
                    {showLessonBuilder && editingLessonId === null ? 'Tutup Form Video' : 'Tambah Materi Video'}
                  </button>
                {/if}
                <button
                  type="button"
                  class="btn-danger-ghost btn-danger-ghost--end"
                  onclick={() =>
                    requestDeleteConfirmation({
                      kind: 'course',
                      courseId: selectedCourse.id,
                      title: selectedCourse.title,
                      moduleCount: selectedCourse.moduleCount,
                      lessonCount: selectedCourse.lessonCount,
                    })}
                >
                  <Icon name="trash-bin" size={14} />
                  Hapus Pelatihan
                </button>
              </div>
            </div>

            <!-- Add / Edit Lesson Video (Progressive Disclosure) -->
            {#if selectedCourse.modules.length > 0 && showLessonBuilder}
              <form bind:this={lessonFormEl} class="lesson-builder-form" onsubmit={addLesson}>
                <div class="lesson-builder-head">
                  <h4>{editingLessonId !== null ? 'Edit Materi Video' : 'Tambah Materi Video ke Modul'}</h4>
                  <button
                    type="button"
                    class="btn btn-secondary btn-sm"
                    onclick={cancelLessonBuilder}
                  >
                    Batal
                  </button>
                </div>
                <div class="form-grid-2">
                  <div class="field">
                    <label for="l-module">Pilih Modul</label>
                    <select id="l-module" class="select" bind:value={lessonModuleId}>
                      {#each selectedCourse.modules as mod}
                        <option value={mod.id}>{mod.title}</option>
                      {/each}
                    </select>
                  </div>
                  <div class="field">
                    <label for="l-title">Judul Video Materi <span class="req-mark" aria-hidden="true">*</span></label>
                    <input
                      id="l-title"
                      type="text"
                      class="input"
                      required
                      minlength="3"
                      maxlength="220"
                      aria-describedby="l-title-hint"
                      placeholder="Judul materi video"
                      bind:value={lessonTitle}
                    />
                    <div id="l-title-hint" class="field-meta">
                      <span>Min. 3 karakter</span>
                      <span class="field-meta-count">{lessonTitle.trim().length}/220</span>
                    </div>
                  </div>
                </div>

                <div class="video-source-block">
                  <span class="video-source-heading">Sumber Video Materi</span>
                  <div class="source-tabs" role="tablist" aria-label="Pilih sumber video materi">
                    <button
                      type="button"
                      role="tab"
                      id="vsrc-tab-upload"
                      aria-selected={lessonSourceType === VIDEO_SOURCE_TYPES.UPLOAD}
                      class="source-tab"
                      disabled={uploadingVideo}
                      onclick={() => selectVideoSource(VIDEO_SOURCE_TYPES.UPLOAD)}
                    >
                      <Icon name="upload-video" size={16} />
                      <span>Upload File</span>
                    </button>
                    <button
                      type="button"
                      role="tab"
                      id="vsrc-tab-youtube"
                      aria-selected={lessonSourceType === VIDEO_SOURCE_TYPES.YOUTUBE}
                      class="source-tab"
                      disabled={uploadingVideo}
                      onclick={() => selectVideoSource(VIDEO_SOURCE_TYPES.YOUTUBE)}
                    >
                      <Icon name="play-frame" size={16} />
                      <span>Link YouTube</span>
                    </button>
                    <button
                      type="button"
                      role="tab"
                      id="vsrc-tab-other"
                      aria-selected={lessonSourceType === VIDEO_SOURCE_TYPES.OTHER}
                      class="source-tab"
                      disabled={uploadingVideo}
                      onclick={() => selectVideoSource(VIDEO_SOURCE_TYPES.OTHER)}
                    >
                      <Icon name="link-url" size={16} />
                      <span>Link Lainnya</span>
                    </button>
                  </div>

                  {#if lessonSourceType === VIDEO_SOURCE_TYPES.UPLOAD}
                    <div class="source-panel" role="tabpanel" aria-labelledby="vsrc-tab-upload">
                      <div class="file-picker-row">
                        <label for="l-video-file" class="btn btn-secondary btn-sm upload-label">
                          <Icon name="upload-video" size={16} />
                          {selectedVideoFile || uploadedVideoUrl ? 'Ganti File Video' : 'Pilih File Video (MP4 / WebM / MOV)'}
                        </label>
                        <input
                          id="l-video-file"
                          type="file"
                          accept="video/mp4,video/webm,video/quicktime"
                          class="visually-hidden"
                          disabled={uploadingVideo}
                          onchange={handleVideoFileSelect}
                        />
                        <span class="field-hint">
                          Maksimal {Math.round(MAX_VIDEO_UPLOAD_BYTES / (1024 * 1024))} MB. Putar pratinjau dulu sebelum mengunggah secara bertahap.
                        </span>
                      </div>

                      {#if selectedVideoFile && localVideoPreviewUrl}
                        <div class="video-preview-card">
                          <div class="video-preview-head">
                            <div class="video-file-meta">
                              <strong class="video-file-name">{selectedVideoFile.name}</strong>
                              <span class="mono cell-sub">
                                {formatFileSize(selectedVideoFile.size)}
                              </span>
                            </div>
                            <span
                              class={`status-tag ${
                                uploadedVideoUrl
                                  ? 'status-tag--verified'
                                  : uploadingVideo
                                    ? 'status-tag--pending'
                                    : 'status-tag--paid'
                              }`}
                            >
                              {#if uploadedVideoUrl}
                                Terunggah
                              {:else if uploadingVideo}
                                Mengunggah...
                              {:else}
                                Pratinjau Lokal (Belum Diunggah)
                              {/if}
                            </span>
                          </div>

                          <div class="video-preview-stage">
                            {#key localVideoPreviewUrl}
                              <video
                                class="preview-video-el"
                                controls
                                playsinline
                                preload="metadata"
                                src={localVideoPreviewUrl}
                                onloadedmetadata={handleLocalVideoMetadata}
                              >
                                <track kind="captions" />
                                Browser Anda tidak mendukung pratinjau video HTML5.
                              </video>
                            {/key}
                          </div>

                          {#if uploadProgress}
                            <div class="upload-telemetry" role="status" aria-live="polite">
                              <div class="upload-telemetry-top">
                                <span class="mono upload-pct">{uploadProgress.percent}%</span>
                                <span class="mono upload-speed">
                                  Kecepatan: {formatUploadSpeed(uploadProgress.speedBytesPerSec)}
                                </span>
                              </div>
                              <progress
                                class="upload-progress"
                                value={uploadProgress.percent}
                                max="100"
                                aria-label="Progres unggah file video"
                              ></progress>
                              <div class="upload-telemetry-sub mono">
                                <span>
                                  {formatFileSize(uploadProgress.uploadedBytes)} / {formatFileSize(uploadProgress.totalBytes)}
                                </span>
                                <span>
                                  Chunk {uploadProgress.chunkIndex} / {uploadProgress.totalChunks}
                                </span>
                              </div>
                            </div>
                          {/if}

                          <div class="preview-action-row">
                            {#if uploadingVideo}
                              <button
                                type="button"
                                class="btn btn-danger btn-sm"
                                onclick={cancelChunkedVideoUpload}
                              >
                                Batalkan Upload
                              </button>
                            {:else if !uploadedVideoUrl}
                              <button
                                type="button"
                                class="btn btn-primary btn-sm"
                                onclick={startChunkedVideoUpload}
                              >
                                <Icon name="upload-video" size={15} />
                                Upload Video (Chunked)
                              </button>
                              <button
                                type="button"
                                class="btn btn-secondary btn-sm"
                                onclick={clearSelectedVideoFile}
                              >
                                Hapus Pilihan
                              </button>
                            {:else}
                              <span class="mono cell-sub">Tersimpan di: {uploadedVideoUrl}</span>
                              <button
                                type="button"
                                class="btn btn-secondary btn-sm"
                                onclick={clearSelectedVideoFile}
                              >
                                Ganti Video
                              </button>
                            {/if}
                          </div>
                        </div>
                      {:else if uploadedVideoUrl}
                        <div class="video-preview-card">
                          <div class="video-preview-head">
                            <div class="video-file-meta">
                              <strong class="video-file-name">Video Terpasang Saat Ini</strong>
                              <span class="mono cell-sub">{uploadedVideoUrl}</span>
                            </div>
                            <span class="status-tag status-tag--verified">Tersimpan</span>
                          </div>
                          <div class="video-preview-stage">
                            {#key uploadedVideoUrl}
                              <video
                                class="preview-video-el"
                                controls
                                playsinline
                                preload="metadata"
                                src={uploadedVideoUrl}
                              >
                                <track kind="captions" />
                                Browser tidak dapat memutar pratinjau video ini.
                              </video>
                            {/key}
                          </div>
                        </div>
                      {/if}
                    </div>
                  {:else if lessonSourceType === VIDEO_SOURCE_TYPES.YOUTUBE}
                    <div class="source-panel" role="tabpanel" aria-labelledby="vsrc-tab-youtube">
                      <div class="field">
                        <label for="l-youtube-url">Tautan Video YouTube</label>
                        <div class="url-probe-row">
                          <input
                            id="l-youtube-url"
                            type="url"
                            class="input mono"
                            placeholder="https://www.youtube.com/watch?v=... atau https://youtu.be/..."
                            bind:value={youtubeUrlInput}
                            oninput={() => {
                              youtubeWarning = '';
                              youtubeWarningSource = '';
                              youtubeShowGuideCta = false;
                              if (durationSourceMode === 'auto') {
                                lessonHours = 0;
                                lessonMinutes = 0;
                                lessonSeconds = 0;
                                durationSourceMode = 'manual';
                                durationStatusNote = '';
                              }
                            }}
                          />
                          <button
                            type="button"
                            class="btn btn-secondary btn-sm"
                            disabled={!parsedYouTubeId || detectingDuration}
                            onclick={() => {
                              youtubePreviewRefreshTick += 1;
                              probeRemoteVideoDuration(youtubeUrlInput, 'YouTube');
                            }}
                          >
                            {detectingDuration ? 'Mendeteksi...' : 'Deteksi Durasi'}
                          </button>
                        </div>
                        <span class="field-hint">
                          Mendukung youtube.com/watch?v=..., youtu.be/..., shorts/..., dan embed/.... Gunakan visibilitas <strong>Publik</strong> atau <strong>Tidak Publik (Unlisted)</strong> dengan penyematan aktif (video <strong>Pribadi / Private</strong> diblokir YouTube).
                        </span>
                      </div>

                      {#if youtubeUrlInput.trim() && !parsedYouTubeId}
                        <p class="inline-warn">
                          Format tautan YouTube belum dikenali. Pastikan tautan mengarah ke video YouTube yang valid.
                        </p>
                      {:else if parsedYouTubeId}
                        {#if youtubeWarning}
                          <div class="alert alert-error yt-warning-alert" role="alert">
                            <p class="yt-warning-text">
                              <span>{youtubeWarning}</span>
                              {#if youtubeShowGuideCta}
                                {' '}
                                <button
                                  type="button"
                                  class="yt-guide-trigger"
                                  aria-haspopup="dialog"
                                  aria-controls="youtube-visibility-drawer"
                                  aria-expanded={ytGuideDrawerOpen && activeGuideProvider === 'youtube'}
                                  onclick={() => openVisibilityGuideDrawer('youtube')}
                                >
                                  <span>Ikuti langkah ini agar video terdeteksi</span>
                                  <Icon name="arrow-right" size={14} />
                                </button>
                              {/if}
                            </p>
                          </div>
                        {/if}
                        <div class="video-preview-card">
                          <div class="video-preview-head">
                            <strong>Pratinjau YouTube</strong>
                            <span class="mono cell-sub">ID: {parsedYouTubeId}</span>
                          </div>
                          <div class="video-preview-stage">
                            {#key `${parsedYouTubeId}-${youtubePreviewRefreshTick}`}
                              <iframe
                                bind:this={ytIframeEl}
                                src={youtubeEmbedSrc}
                                title="Pratinjau video YouTube"
                                class="preview-embed-el"
                                allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
                                allowfullscreen
                              ></iframe>
                            {/key}
                          </div>
                        </div>
                      {/if}
                    </div>
                  {:else}
                    <div class="source-panel" role="tabpanel" aria-labelledby="vsrc-tab-other">
                      <div class="field">
                        <label for="l-other-url">Tautan Video Lainnya (Google Drive, Vimeo, atau Direct MP4/WebM)</label>
                        <div class="url-probe-row">
                          <input
                            id="l-other-url"
                            type="text"
                            class="input mono"
                            placeholder="https://drive.google.com/file/d/.../view, https://vimeo.com/..., atau https://.../materi.mp4"
                            bind:value={otherVideoUrlInput}
                            oninput={() => {
                              otherPreviewFailed = false;
                              otherVideoWarning = '';
                              otherShowDriveGuideCta = false;
                              if (durationSourceMode === 'auto') {
                                lessonHours = 0;
                                lessonMinutes = 0;
                                lessonSeconds = 0;
                                durationSourceMode = 'manual';
                                durationStatusNote = '';
                              }
                            }}
                          />
                          {#if parsedOtherVimeoId || parsedOtherDriveId}
                            <button
                              type="button"
                              class="btn btn-secondary btn-sm"
                              disabled={detectingDuration}
                              onclick={() => {
                                otherPreviewRefreshTick += 1;
                                probeRemoteVideoDuration(
                                  otherVideoUrlInput,
                                  parsedOtherDriveId ? 'Google Drive' : 'Vimeo'
                                );
                              }}
                            >
                              {detectingDuration ? 'Mendeteksi...' : 'Deteksi Durasi'}
                            </button>
                          {/if}
                        </div>
                        <span class="field-hint">
                          Mendukung tautan <strong>Google Drive</strong> (akses "Siapa saja yang memiliki link"), Vimeo, dan video langsung (MP4/WebM/MOV). Durasi akan dibaca otomatis bila file dapat diakses.
                        </span>
                      </div>

                      {#if otherVideoWarning}
                        <div class="alert alert-error yt-warning-alert" role="alert">
                          <p class="yt-warning-text">
                            <span>{otherVideoWarning}</span>
                            {#if otherShowDriveGuideCta}
                              {' '}
                              <button
                                type="button"
                                class="yt-guide-trigger"
                                aria-haspopup="dialog"
                                aria-controls="youtube-visibility-drawer"
                                aria-expanded={ytGuideDrawerOpen && activeGuideProvider === 'google-drive'}
                                onclick={() => openVisibilityGuideDrawer('google-drive')}
                              >
                                <span>Ikuti langkah ini agar video terdeteksi</span>
                                <Icon name="arrow-right" size={14} />
                              </button>
                            {/if}
                          </p>
                        </div>
                      {/if}

                      {#if parsedOtherVimeoId}
                        <div class="video-preview-card">
                          <div class="video-preview-head">
                            <strong>Pratinjau Vimeo</strong>
                            <span class="mono cell-sub">ID: {parsedOtherVimeoId}</span>
                          </div>
                          <div class="video-preview-stage">
                            {#key parsedOtherVimeoId}
                              <iframe
                                src={`https://player.vimeo.com/video/${parsedOtherVimeoId}`}
                                title="Pratinjau video Vimeo"
                                class="preview-embed-el"
                                allowfullscreen
                              ></iframe>
                            {/key}
                          </div>
                        </div>
                      {:else if parsedOtherDriveId}
                        <div class="video-preview-card">
                          <div class="video-preview-head">
                            <strong>Pratinjau Google Drive</strong>
                            <span class="mono cell-sub">ID: {parsedOtherDriveId}</span>
                          </div>
                          <div class="video-preview-stage">
                            {#key `${parsedOtherDriveId}-${otherPreviewRefreshTick}`}
                              <iframe
                                src={`https://drive.google.com/file/d/${parsedOtherDriveId}/preview`}
                                title="Pratinjau video Google Drive"
                                class="preview-embed-el"
                                allow="autoplay; fullscreen; encrypted-media; picture-in-picture"
                                allowfullscreen
                              ></iframe>
                            {/key}
                          </div>
                        </div>
                      {:else if canPreviewOtherDirectVideo && !otherPreviewFailed}
                        <div class="video-preview-card">
                          <div class="video-preview-head">
                            <strong>Pratinjau Tautan Video</strong>
                            <span class="mono cell-sub">Direct Video</span>
                          </div>
                          <div class="video-preview-stage">
                            {#key otherVideoUrlInput.trim()}
                              <video
                                class="preview-video-el"
                                controls
                                playsinline
                                preload="metadata"
                                src={otherVideoUrlInput.trim()}
                                onloadedmetadata={handleOtherVideoMetadata}
                                onerror={handleOtherVideoError}
                              >
                                <track kind="captions" />
                                Browser tidak dapat memutar tautan video ini secara langsung.
                              </video>
                            {/key}
                          </div>
                        </div>
                      {/if}
                    </div>
                  {/if}
                </div>

                <!-- Automatic Read-Only Duration (Jam / Menit / Detik) -->
                <div class="duration-box">
                  <div class="duration-box-head">
                    <div class="duration-title-wrap">
                      <Icon name="clock-dial" size={16} />
                      <span>Durasi Video</span>
                      <span class="duration-badge mono">
                        {formatDurationSeconds(totalLessonDurationSeconds)}
                      </span>
                    </div>
                    <span class="duration-mode-tag mono">
                      {#if detectingDuration}
                        Mendeteksi...
                      {:else if totalLessonDurationSeconds > 0}
                        Otomatis
                      {:else}
                        Menunggu video
                      {/if}
                    </span>
                  </div>

                  <div class="duration-inputs-grid">
                    <div class="field duration-field">
                      <label for="l-dur-hours">Jam</label>
                      <input
                        id="l-dur-hours"
                        type="number"
                        min="0"
                        max="23"
                        inputmode="numeric"
                        class="input mono"
                        value={lessonHours}
                        disabled
                      />
                    </div>
                    <div class="field duration-field">
                      <label for="l-dur-minutes">Menit</label>
                      <input
                        id="l-dur-minutes"
                        type="number"
                        min="0"
                        max="59"
                        inputmode="numeric"
                        class="input mono"
                        value={lessonMinutes}
                        disabled
                      />
                    </div>
                    <div class="field duration-field">
                      <label for="l-dur-seconds">Detik</label>
                      <input
                        id="l-dur-seconds"
                        type="number"
                        min="0"
                        max="59"
                        inputmode="numeric"
                        class="input mono"
                        value={lessonSeconds}
                        disabled
                      />
                    </div>
                  </div>

                  {#if durationStatusNote}
                    <p class="field-hint duration-note" role="status" aria-live="polite">
                      {durationStatusNote}
                    </p>
                  {:else}
                    <p class="field-hint duration-note">
                      Durasi terisi otomatis dari file video atau tautan yang terdeteksi dan tidak dapat diubah manual.
                    </p>
                  {/if}
                </div>

                <div class="field">
                  <span id="l-summary-label" class="field-label-text">Ringkasan Materi (opsional)</span>
                  <LessonRichTextEditor
                    id="l-summary"
                    ariaLabelledBy="l-summary-label"
                    bind:value={lessonSummary}
                    disabled={addingLesson || uploadingVideo}
                    placeholder="Tulis poin pembelajaran, daftar langkah, catatan kode, atau tautan referensi (https://)..."
                  />
                  <span class="field-hint">
                    Mendukung format teks, subjudul, daftar, kutipan, kode, tabel, dan tautan aman (https://). Konten disanitasi otomatis di server dan browser untuk mencegah XSS dan skrip berbahaya.
                  </span>
                </div>

                {#if selectedCourse.pricingType === PRICING_TYPES.PAID}
                  <div class="custom-bank-toggle">
                    <input id="l-free-preview" type="checkbox" bind:checked={lessonIsFreePreview} />
                    <label for="l-free-preview">Tandai sebagai <strong>Free Preview</strong> (dapat ditonton gratis sebelum membeli)</label>
                  </div>
                {/if}

                {#if courseError}
                  <div class="alert alert-error alert-mb-4" role="alert">{courseError}</div>
                {/if}

                <div class="lesson-builder-actions">
                  <button type="submit" class="btn btn-accent" disabled={addingLesson || uploadingVideo}>
                    {#if uploadingVideo}
                      Mengunggah Video ({uploadProgress?.percent ?? 0}%)...
                    {:else if addingLesson}
                      Menyimpan Materi...
                    {:else if lessonSourceType === VIDEO_SOURCE_TYPES.UPLOAD && selectedVideoFile && !uploadedVideoUrl}
                      {editingLessonId !== null ? 'Upload & Simpan Perubahan' : 'Upload & Simpan Materi Video'}
                    {:else if editingLessonId !== null}
                      Simpan Perubahan Materi
                    {:else}
                      Simpan Materi Video
                    {/if}
                  </button>
                  {#if editingLessonId !== null}
                    <button
                      type="button"
                      class="btn btn-secondary"
                      disabled={addingLesson || uploadingVideo}
                      onclick={cancelLessonBuilder}
                    >
                      Batal
                    </button>
                  {/if}
                </div>
              </form>
            {/if}

            <!-- Existing Modules & Lessons -->
            <div class="existing-modules">
              {#each selectedCourse.modules as mod (mod.id)}
                <div class="existing-mod-card">
                  <div class="existing-mod-title">
                    {#if editingModuleId === mod.id}
                      <form
                        class="inline-mod-edit-form"
                        onsubmit={(e) => saveModuleTitle(e, mod.id)}
                      >
                        <label for={`edit-mod-${mod.id}`} class="visually-hidden">
                          Ubah judul modul
                        </label>
                        <input
                          id={`edit-mod-${mod.id}`}
                          type="text"
                          class="input inline-mod-input"
                          required
                          minlength="3"
                          bind:value={editingModuleTitle}
                        />
                        <button
                          type="submit"
                          class="btn btn-primary btn-sm"
                          disabled={savingModuleId === mod.id}
                        >
                          {savingModuleId === mod.id ? 'Menyimpan...' : 'Simpan'}
                        </button>
                        <button
                          type="button"
                          class="btn btn-secondary btn-sm"
                          disabled={savingModuleId === mod.id}
                          onclick={cancelEditModule}
                        >
                          Batal
                        </button>
                      </form>
                    {:else}
                      <strong>{mod.title}</strong>
                      <div class="existing-mod-meta">
                        <span class="mono cell-sub">{mod.lessons.length} video</span>
                        <button
                          type="button"
                          class="mod-edit-btn"
                          aria-label={`Edit judul modul ${mod.title}`}
                          title="Edit judul modul"
                          onclick={() => startEditModule(mod)}
                        >
                          <Icon name="edit-pen" size={14} />
                          <span>Edit</span>
                        </button>
                        <button
                          type="button"
                          class="btn-danger-ghost mod-delete-btn"
                          aria-label={`Hapus modul ${mod.title}`}
                          title={`Hapus modul ${mod.title}`}
                          onclick={() =>
                            requestDeleteConfirmation({
                              kind: 'module',
                              courseId: selectedCourse.id,
                              moduleId: mod.id,
                              title: mod.title,
                              lessonCount: mod.lessons.length,
                            })}
                        >
                          <Icon name="trash-bin" size={14} />
                        </button>
                      </div>
                    {/if}
                  </div>
                  {#if mod.lessons.length === 0}
                    <p class="empty-mod-note">Belum ada materi video pada modul ini.</p>
                  {:else}
                    <ul class="existing-lesson-list">
                      {#each mod.lessons as lesson (lesson.id)}
                        <li class:lesson-row--editing={editingLessonId === lesson.id}>
                          <div class="lesson-row-info">
                            <div class="lesson-row-title">
                              <strong>{lesson.title}</strong>
                              {#if lesson.isFreePreview && selectedCourse.pricingType === PRICING_TYPES.PAID}
                                <span class="status-tag status-tag--free">Free Preview</span>
                              {/if}
                            </div>
                            <div class="cell-sub mono lesson-row-meta">{formatDurationSeconds(lesson.durationSeconds)} · {lesson.videoUrl}</div>
                          </div>
                          <div class="lesson-row-actions">
                            {#if selectedCourse.pricingType === PRICING_TYPES.PAID}
                              <button
                                type="button"
                                class={`btn btn-sm ${lesson.isFreePreview ? 'btn-primary' : 'btn-secondary'}`}
                                aria-pressed={lesson.isFreePreview}
                                disabled={togglingLessonId === lesson.id}
                                onclick={() =>
                                  toggleLessonFreePreview(
                                    selectedCourse.id,
                                    lesson.id,
                                    !lesson.isFreePreview
                                  )}
                              >
                                <Icon
                                  name={lesson.isFreePreview ? 'unlock-preview' : 'lock-closed'}
                                  size={14}
                                />
                                {lesson.isFreePreview ? 'Free Preview Aktif' : 'Jadikan Free Preview'}
                              </button>
                            {/if}
                            <button
                              type="button"
                              class="btn btn-secondary btn-sm"
                              aria-label={`Edit materi ${lesson.title}`}
                              onclick={() => startEditLesson(lesson)}
                            >
                              <Icon name="edit-pen" size={14} />
                              Edit
                            </button>
                            <button
                              type="button"
                              class="btn-danger-ghost"
                              aria-label={`Hapus materi ${lesson.title}`}
                              title={`Hapus materi ${lesson.title}`}
                              onclick={() =>
                                requestDeleteConfirmation({
                                  kind: 'lesson',
                                  courseId: selectedCourse.id,
                                  lessonId: lesson.id,
                                  title: lesson.title,
                                  moduleTitle: mod.title,
                                })}
                            >
                              <Icon name="trash-bin" size={14} />
                            </button>
                          </div>
                        </li>
                      {/each}
                    </ul>
                  {/if}
                </div>
              {/each}
            </div>

            <!-- Add Module (below current modules so curriculum stays immediately visible) -->
            <form class="inline-module-form inline-module-form--footer" onsubmit={addModule}>
              <label for="new-module-title" class="visually-hidden">Judul Modul Baru</label>
              <input
                id="new-module-title"
                type="text"
                class="input"
                required
                minlength="3"
                placeholder="Tambah modul baru, mis: Modul 3: Studi Kasus Produksi"
                bind:value={newModuleTitle}
              />
              <button type="submit" class="btn btn-secondary" disabled={addingModule}>
                <Icon name="plus-mark" size={16} />
                Tambah Modul
              </button>
            </form>
          </div>
        {/if}
      </div>
    </div>
  {/if}

  <!-- TAB 4: KONFIGURASI REKENING BANK -->
  {#if activeTab === 'bank'}
    <div class="studio-panel" role="tabpanel" aria-label={isAdmin ? 'Konfigurasi Rekening Tujuan Transfer Resmi' : 'Konfigurasi Rekening Pencairan Dana'}>
      <div class="panel-head">
        <div>
          <h2>
            {isAdmin
              ? 'Konfigurasi Rekening Tujuan Transfer Resmi'
              : 'Konfigurasi Rekening Pencairan Dana'}
          </h2>
          <p>
            {#if isAdmin}
              Rekening pada daftar ini otomatis tampil pada halaman pembayaran dan email tagihan seluruh pelatihan berbayar (termasuk pelatihan Creator lain). Peserta mentransfer total pembayaran (harga kelas + biaya aplikasi {PLATFORM_FEE_PERCENT}%) ke rekening Admin ini.
            {:else}
              Rekening utama pada daftar ini digunakan Admin untuk mencairkan dana hasil penjualan pelatihan berbayar Anda (100% dari harga pelatihan). Pembayaran peserta sendiri masuk terlebih dahulu ke rekening resmi Admin.
            {/if}
          </p>
        </div>
      </div>

      {#if bankFeedback}
        <div class="alert alert-success" role="status" aria-live="polite">{bankFeedback}</div>
      {/if}
      {#if bankError}
        <div class="alert alert-error" role="alert">{bankError}</div>
      {/if}

      <div class="bank-workspace">
        <div class="bank-list-col">
          <h3>Daftar Rekening Terdaftar ({bankAccounts.length})</h3>
          {#if bankAccounts.length === 0}
            <div class="empty-panel">
              <Icon name="bank-ledger" size={26} />
              <h4>{isAdmin ? 'Belum ada rekening tujuan transfer' : 'Belum ada rekening pencairan dana'}</h4>
              <p>Tambahkan rekening bank pertama Anda melalui formulir di samping.</p>
            </div>
          {:else}
            <ul class="bank-cards-list">
              {#each bankAccounts as item (item.id)}
                <li class="bank-item-card" class:bank-item-card--primary={item.isPrimary}>
                  <div class="bank-item-top">
                    <strong>{item.bankName}</strong>
                    {#if item.isPrimary}
                      <span class="status-tag status-tag--verified">Utama</span>
                    {/if}
                  </div>
                  <div class="mono bank-item-number">{item.accountNumber}</div>
                  <div class="cell-sub">a.n. {item.accountHolderName}</div>

                  <div class="bank-item-actions">
                    {#if !item.isPrimary}
                      <button
                        type="button"
                        class="btn btn-secondary btn-sm"
                        disabled={savingBank}
                        onclick={() => setPrimaryBankAccount(item)}
                      >
                        Jadikan Utama
                      </button>
                    {/if}
                    <button
                      type="button"
                      class="btn btn-secondary btn-sm"
                      disabled={savingBank}
                      onclick={() => startEditBankAccount(item)}
                    >
                      Edit
                    </button>
                    <button
                      type="button"
                      class="btn-danger-ghost btn-danger-ghost--end"
                      disabled={savingBank}
                      onclick={() => deleteBankAccount(item)}
                    >
                      <Icon name="trash-bin" size={14} />
                      Hapus
                    </button>
                  </div>
                </li>
              {/each}
            </ul>
          {/if}
        </div>

        <form class="form-card bank-form" onsubmit={saveBankAccount}>
          <div class="form-card-head">
            <h3>
              {editingBankId !== null
                ? isAdmin
                  ? 'Edit Rekening Tujuan Resmi'
                  : 'Edit Rekening Pencairan'
                : isAdmin
                  ? 'Tambah Rekening Tujuan Baru'
                  : 'Tambah Rekening Pencairan Baru'}
            </h3>
            {#if editingBankId !== null}
              <button type="button" class="btn btn-secondary btn-sm" onclick={resetBankForm}>
                Batal
              </button>
            {/if}
          </div>

          <div class="field">
            <label for="bank-name-select">Nama Bank</label>
            <input
              id="bank-name-select"
              list="indonesian-banks-list"
              type="text"
              class="input"
              required
              placeholder="Ketik atau pilih bank (mis. BCA, Mandiri, SeaBank, Bank Jatim)"
              bind:value={bankName}
            />
            <datalist id="indonesian-banks-list">
              {#each INDONESIAN_BANKS as bank}
                <option value={bank}></option>
              {/each}
            </datalist>
            <span class="field-hint">
              Tersedia {INDONESIAN_BANKS.length} bank di Indonesia (BUMN, Swasta, Syariah, Bank Digital, BPD, & Bank Asing). Ketik nama bank untuk mencari cepat.
            </span>
          </div>

          <div class="field">
            <label for="bank-account-num">Nomor Rekening <span class="req-mark" aria-hidden="true">*</span></label>
            <input
              id="bank-account-num"
              type="text"
              inputmode="numeric"
              class="input mono"
              required
              minlength="5"
              aria-describedby="bank-account-num-hint"
              placeholder="Contoh: 7420981145"
              bind:value={accountNumber}
            />
            <span id="bank-account-num-hint" class="field-hint">Min. 5 digit angka</span>
          </div>

          <div class="field">
            <label for="bank-account-holder">Nama Pemilik Rekening (sesuai buku tabungan)</label>
            <input
              id="bank-account-holder"
              type="text"
              class="input"
              required
              placeholder="Nama lengkap pemilik rekening"
              bind:value={accountHolderName}
            />
          </div>

          <div class="custom-bank-toggle">
            <input id="bank-is-primary" type="checkbox" bind:checked={bankIsPrimary} />
            <label for="bank-is-primary">Jadikan sebagai rekening utama (tampil urutan pertama)</label>
          </div>

          <div class="form-actions">
            <button type="submit" class="btn btn-primary" disabled={savingBank}>
              <Icon name="bank-ledger" size={18} />
              {#if savingBank}
                Menyimpan...
              {:else if editingBankId !== null}
                Simpan Perubahan Rekening
              {:else}
                {isAdmin ? 'Tambah Rekening Tujuan' : 'Tambah Rekening Pencairan'}
              {/if}
            </button>
          </div>
        </form>
      </div>
    </div>
  {/if}
</div>

<dialog
  bind:this={emailDialogEl}
  class="cendekia-dialog cendekia-dialog--wide"
  aria-labelledby="email-preview-title"
>
  <div class="dialog-header">
    <div>
      <h1 id="email-preview-title" class="dialog-heading">{emailPreviewSubject}</h1>
      {#if emailPreviewRecipient}
        <p class="cell-sub mono">
          Kepada: {emailPreviewRecipient} · Status: {emailPreviewStatus}
        </p>
      {/if}
      {#if emailPreviewError}
        <p class="cell-sub" role="alert">Gagal SMTP: {emailPreviewError}</p>
      {/if}
    </div>
    <button type="button" class="btn btn-secondary btn-sm" onclick={() => emailDialogEl?.close()}>
      <Icon name="close-mark" size={16} />
      Tutup
    </button>
  </div>
  <div class="dialog-body">
    {#if loadingEmail}
      <p>Memuat konten email HTML...</p>
    {:else if emailPreviewHtml}
      <iframe
        title="Pratinjau Email Pesanan"
        srcdoc={emailPreviewHtml}
        class="email-modal-iframe"
        sandbox=""
      ></iframe>
    {:else}
      <p>Log email belum tersedia.</p>
    {/if}
  </div>
</dialog>

<dialog
  bind:this={proofDialogEl}
  class="cendekia-dialog cendekia-dialog--wide"
  aria-labelledby="proof-viewer-title"
  onclick={(e) => handleDialogBackdropClick(e, proofDialogEl)}
>
  <div class="dialog-header">
    <div>
      <h1 id="proof-viewer-title" class="dialog-heading">{proofModalTitle}</h1>
      {#if proofModalSubtitle}
        <p class="cell-sub">{proofModalSubtitle}</p>
      {/if}
      {#if proofModalNote}
        <p class="cell-sub"><strong>Catatan:</strong> {proofModalNote}</p>
      {/if}
    </div>
    <div class="dialog-head-actions">
      {#if proofModalUrl}
        <a
          href={proofModalUrl}
          target="_blank"
          rel="noopener noreferrer"
          class="btn btn-secondary btn-sm"
        >
          <Icon name="external-link" size={15} />
          Buka di Tab Baru
        </a>
      {/if}
      <button type="button" class="btn btn-secondary btn-sm" onclick={() => proofDialogEl?.close()}>
        <Icon name="close-mark" size={16} />
        Tutup
      </button>
    </div>
  </div>
  <div class="dialog-body proof-viewer-body">
    {#if proofModalUrl}
      {#if proofModalIsPdf}
        <iframe
          src={proofModalUrl}
          title={proofModalTitle}
          class="email-modal-iframe"
        ></iframe>
      {:else}
        <img
          src={proofModalUrl}
          alt={proofModalTitle}
          class="image-preview-full"
        />
      {/if}
    {/if}
  </div>
</dialog>

<dialog
  bind:this={payoutDialogEl}
  class="cendekia-dialog"
  aria-labelledby="payout-dialog-title"
  onclick={(e) => {
    if (!submittingPayout) handleDialogBackdropClick(e, payoutDialogEl);
  }}
>
  {#if activePayoutOrder}
    <div class="dialog-header">
      <div>
        <h1 id="payout-dialog-title" class="dialog-heading">Catat Pencairan Dana Creator</h1>
        <p class="cell-sub mono">
          {activePayoutOrder.orderCode} · {activePayoutOrder.courseTitle}
        </p>
      </div>
      <button
        type="button"
        class="btn btn-secondary btn-sm"
        disabled={submittingPayout}
        onclick={() => payoutDialogEl?.close()}
      >
        <Icon name="close-mark" size={16} />
        Tutup
      </button>
    </div>

    <form class="dialog-body disburse-form" onsubmit={submitDisbursePayout}>
      <div class="disburse-summary-box">
        <div class="disburse-summary-row">
          <span>Creator</span>
          <strong>{activePayoutOrder.creatorName}</strong>
        </div>
        <div class="disburse-summary-row">
          <span>Hak Creator (100% Harga Kelas)</span>
          <strong class="mono disburse-amount-big">
            {formatRupiah(activePayoutOrder.payoutAmountIdr)}
          </strong>
        </div>
        <div class="disburse-summary-row">
          <span>Rekening Pencairan Creator</span>
          <div class="disburse-bank-val">
            {#if activePayoutOrder.creatorPayoutBankName && activePayoutOrder.creatorPayoutAccountNumber}
              <strong>{activePayoutOrder.creatorPayoutBankName}</strong>
              <div class="payout-acct-row">
                <span class="mono">{activePayoutOrder.creatorPayoutAccountNumber}</span>
                <button
                  type="button"
                  class="copy-mini-btn"
                  onclick={() =>
                    copyAccountNumber(
                      activePayoutOrder!.creatorPayoutAccountNumber!,
                      `modal-acct-${activePayoutOrder!.id}`
                    )}
                >
                  {copiedAccountKey === `modal-acct-${activePayoutOrder.id}` ? 'Tersalin' : 'Salin'}
                </button>
              </div>
              <span class="cell-sub">a.n. {activePayoutOrder.creatorPayoutAccountHolder}</span>
            {:else}
              <span class="payout-missing-bank">Creator belum mendaftarkan rekening bank.</span>
            {/if}
          </div>
        </div>
      </div>

      {#if disburseError}
        <div class="alert alert-error" role="alert">{disburseError}</div>
      {/if}

      <div class="field">
        <label for="disburse-note">Catatan / Nomor Referensi Transfer (opsional)</label>
        <input
          id="disburse-note"
          type="text"
          class="input"
          maxlength="300"
          placeholder="Contoh: Transfer BCA Ref #TRF-88219 tanggal hari ini"
          bind:value={disburseNote}
        />
      </div>

      <div class="field">
        <label for="disburse-proof">Bukti Transfer Pencairan (opsional, JPG/PNG/WebP/PDF maks. 5 MB)</label>
        <input
          bind:this={disburseFileInputEl}
          id="disburse-proof"
          type="file"
          class="input"
          accept="image/jpeg,image/png,image/webp,application/pdf"
          onchange={handleDisburseProofChange}
        />
        {#if disburseProofFile}
          <span class="field-hint mono">
            File dipilih: {disburseProofFile.name} ({formatFileSize(disburseProofFile.size)})
          </span>
        {/if}
      </div>

      <div class="form-actions disburse-actions">
        <button
          type="button"
          class="btn btn-secondary"
          disabled={submittingPayout}
          onclick={() => payoutDialogEl?.close()}
        >
          Batal
        </button>
        <button type="submit" class="btn btn-primary" disabled={submittingPayout}>
          <Icon name="verify-check" size={16} />
          {submittingPayout ? 'Menyimpan Pencairan...' : 'Catat Sudah Dicairkan'}
        </button>
      </div>
    </form>
  {/if}
</dialog>

<dialog
  bind:this={imagePreviewDialogEl}
  class="cendekia-dialog cendekia-dialog--wide"
  aria-labelledby="image-preview-title"
  onclick={(e) => handleDialogBackdropClick(e, imagePreviewDialogEl)}
>
  <div class="dialog-header">
    <div>
      <h1 id="image-preview-title" class="dialog-heading">Pratinjau Gambar Sampul</h1>
      <p class="cell-sub">
        {isCustomThumbnail ? 'Sampul kustom terunggah' : 'Ilustrasi default aplikasi'}
      </p>
    </div>
    <button
      type="button"
      class="btn btn-secondary btn-sm"
      onclick={() => imagePreviewDialogEl?.close()}
    >
      <Icon name="close-mark" size={16} />
      Tutup
    </button>
  </div>
  <div class="dialog-body image-preview-body">
    <img
      src={activePreviewThumbnail}
      alt="Pratinjau penuh sampul pelatihan"
      class="image-preview-full"
    />
  </div>
</dialog>

<dialog
  bind:this={confirmDialogEl}
  class="cendekia-dialog cendekia-dialog--confirm"
  aria-labelledby="confirm-delete-title"
  {...({ closedby: confirmingDelete ? 'none' : 'any' } as Record<string, string>)}
  onclose={handleConfirmDialogClose}
  oncancel={handleConfirmDialogCancel}
  onpointerdown={handleConfirmPointerDown}
  onpointerup={handleConfirmPointerUp}
>
  {#if pendingDelete}
    <div class="dialog-header confirm-dialog-header">
      <div class="confirm-header-lead">
        <span class="confirm-icon-badge" aria-hidden="true">
          <Icon name="alert-diamond" size={20} />
        </span>
        <div>
          <h1 id="confirm-delete-title" class="dialog-heading">
            {#if pendingDelete.kind === 'course'}
              Hapus Pelatihan dari Katalog?
            {:else if pendingDelete.kind === 'module'}
              Hapus Modul Pelatihan?
            {:else if pendingDelete.kind === 'lesson'}
              Hapus Materi Video dari Modul?
            {:else}
              Hapus Rekening Tujuan Transfer?
            {/if}
          </h1>
          <p class="cell-sub">
            {#if pendingDelete.kind === 'course'}
              Arsip lunak (soft delete) agar hak belajar peserta tetap terlindungi
            {:else}
              Konfirmasi sebelum menghapus data kurikulum ini
            {/if}
          </p>
        </div>
      </div>
      <button
        type="button"
        class="btn btn-secondary btn-sm"
        disabled={confirmingDelete}
        onclick={closeConfirmDialog}
        aria-label="Tutup dialog konfirmasi"
      >
        <Icon name="close-mark" size={15} />
      </button>
    </div>

    <div class="dialog-body confirm-dialog-body">
      <div class="confirm-target-card">
        {#if pendingDelete.kind === 'course'}
          <span class="confirm-target-kicker mono">PELATIHAN YANG DIARSIPKAN</span>
          <strong>{pendingDelete.title}</strong>
          <span class="cell-sub mono">
            {pendingDelete.moduleCount} modul · {pendingDelete.lessonCount} materi video
          </span>
        {:else if pendingDelete.kind === 'module'}
          <span class="confirm-target-kicker mono">MODUL YANG AKAN DIHAPUS</span>
          <strong>{pendingDelete.title}</strong>
          <span class="cell-sub mono">
            Berisi {pendingDelete.lessonCount} materi video
          </span>
        {:else if pendingDelete.kind === 'lesson'}
          <span class="confirm-target-kicker mono">MATERI VIDEO YANG AKAN DIHAPUS</span>
          <strong>{pendingDelete.title}</strong>
          <span class="cell-sub">Dari {pendingDelete.moduleTitle}</span>
        {:else}
          <span class="confirm-target-kicker mono">REKENING TUJUAN TRANSFER</span>
          <strong>{pendingDelete.account.bankName}</strong>
          <span class="cell-sub mono">
            {pendingDelete.account.accountNumber} · a.n. {pendingDelete.account.accountHolderName}
          </span>
        {/if}
      </div>

      {#if pendingDelete.kind === 'course'}
        <p class="confirm-desc">
          Pelatihan ini tidak dihapus permanen, melainkan <strong>diarsipkan (soft delete)</strong> sehingga hilang dari katalog publik dan Studio Creator.
        </p>
        <div class="confirm-safeguard-note">
          <Icon name="verify-check" size={16} />
          <span>
            Peserta yang sudah membeli atau terdaftar tetap dapat membuka seluruh video yang dipelajari dan mengunduh sertifikat kelulusan mereka kapan saja.
          </span>
        </div>
      {:else if pendingDelete.kind === 'module'}
        <p class="confirm-desc">
          Modul <strong>{pendingDelete.title}</strong>{pendingDelete.lessonCount > 0 ? ` beserta ${pendingDelete.lessonCount} materi video di dalamnya` : ''} akan dihapus dari kurikulum pelatihan ini. Tindakan ini tidak dapat dibatalkan.
        </p>
      {:else if pendingDelete.kind === 'lesson'}
        <p class="confirm-desc">
          Materi video <strong>{pendingDelete.title}</strong> pada <strong>{pendingDelete.moduleTitle}</strong> akan dihapus dari kurikulum pelatihan ini. Tindakan ini tidak dapat dibatalkan.
        </p>
      {:else}
        <p class="confirm-desc">
          Rekening <strong>{pendingDelete.account.bankName}</strong> (<span class="mono">{pendingDelete.account.accountNumber}</span>) akan dihapus dari daftar tujuan transfer aktif. Riwayat tagihan pesanan lama tetap tersimpan.
        </p>
      {/if}
    </div>

    <div class="dialog-footer">
      <button
        bind:this={confirmCancelBtnEl}
        type="button"
        class="btn btn-secondary"
        autofocus
        disabled={confirmingDelete}
        onclick={closeConfirmDialog}
      >
        Batal
      </button>
      <button
        type="button"
        class="btn btn-danger"
        disabled={confirmingDelete}
        onclick={executeConfirmedDelete}
      >
        <Icon name="trash-bin" size={15} />
        {#if confirmingDelete}
          Memproses...
        {:else if pendingDelete.kind === 'course'}
          Ya, Hapus Pelatihan
        {:else if pendingDelete.kind === 'module'}
          Ya, Hapus Modul
        {:else if pendingDelete.kind === 'lesson'}
          Ya, Hapus Materi
        {:else}
          Ya, Hapus Rekening
        {/if}
      </button>
    </div>
  {/if}
</dialog>

<dialog
  id="youtube-visibility-drawer"
  bind:this={ytGuideDrawerEl}
  class="cendekia-drawer"
  aria-labelledby="yt-guide-title"
  {...({ closedby: 'any' } as Record<string, string>)}
  oncancel={handleYouTubeGuideCancel}
  onclose={handleYouTubeGuideClose}
  onclick={handleYouTubeGuideClick}
>
  <div class="dialog-header yt-guide-header">
    <div>
      <span class="yt-guide-kicker mono">{activeGuideConfig.kicker}</span>
      <h2 id="yt-guide-title" class="dialog-heading">
        {activeGuideConfig.heading}
      </h2>
      <p class="cell-sub">
        {activeGuideConfig.subtitleBefore}<strong>{activeGuideConfig.subtitleStrong}</strong>{activeGuideConfig.subtitleAfter}
      </p>
    </div>
    <button
      type="button"
      class="btn btn-secondary btn-sm yt-guide-close-btn"
      autofocus
      onclick={closeYouTubeGuideDrawer}
      aria-label="Tutup panel panduan visibilitas video"
    >
      <Icon name="close-mark" size={15} />
      <span>Tutup</span>
    </button>
  </div>

  <div class="dialog-body yt-guide-body">
    <div class="yt-guide-cta-bar">
      <div class="yt-sublinks">
        {#each activeGuideConfig.secondaryLinks as link, idx (link.href)}
          {#if idx > 0}
            <span aria-hidden="true">·</span>
          {/if}
          <a
            href={link.href}
            target="_blank"
            rel="noopener noreferrer"
            class="yt-inline-link"
          >
            {link.label}
          </a>
        {/each}
      </div>
    </div>

    <div class="yt-stage-card">
      <div class="yt-stage-toolbar">
        <div class="yt-stage-tabs" role="tablist" aria-label="Pilih tampilan panduan visual">
          <button
            type="button"
            role="tab"
            aria-selected={ytGuideMediaView === 'video'}
            class="yt-stage-tab"
            class:yt-stage-tab--active={ytGuideMediaView === 'video'}
            onclick={showYouTubeGuideVideo}
          >
            <Icon name="play-frame" size={13} />
            <span>Video</span>
          </button>
          {#each activeGuideConfig.steps as item (item.step)}
            <button
              type="button"
              role="tab"
              aria-selected={ytGuideMediaView === item.step}
              class="yt-stage-tab mono"
              class:yt-stage-tab--active={ytGuideMediaView === item.step}
              onclick={() => selectYouTubeGuideStep(item.step)}
              aria-label={`Gambar langkah ${item.step}: ${item.title}`}
            >
              {item.step}
            </button>
          {/each}
        </div>
        {#if ytGuideMediaView === 'video'}
          <button
            type="button"
            class="yt-replay-btn"
            onclick={replayYouTubeGuideVideo}
          >
            <span>Putar Ulang</span>
          </button>
        {:else}
          <span class="yt-stage-counter mono">Langkah {ytGuideMediaView} / {activeGuideConfig.steps.length}</span>
        {/if}
      </div>

      <div class="yt-stage-viewport">
        {#if ytGuideMediaView === 'video'}
          {#key activeGuideConfig.videoSrc}
            <video
              bind:this={ytGuideVideoEl}
              class="yt-guide-video"
              src={activeGuideConfig.videoSrc}
              poster={activeGuideConfig.posterSrc}
              width={activeGuideConfig.videoWidth}
              height={activeGuideConfig.videoHeight}
              style={`aspect-ratio: ${activeGuideConfig.videoWidth} / ${activeGuideConfig.videoHeight};`}
              loop
              muted
              playsinline
              controls
              preload="metadata"
            >
              <track kind="captions" />
              Browser Anda tidak mendukung pemutaran video panduan ini.
            </video>
          {/key}
        {:else if activeYtGuideStep}
          <img
            src={activeYtGuideStep.imageSrc}
            alt={activeYtGuideStep.imageAlt}
            class="yt-stage-img"
            width="1120"
            height="700"
            decoding="async"
          />
        {/if}
      </div>
    </div>

    <ol class="yt-step-list" aria-label="Langkah pengaturan akses video">
      {#each activeGuideConfig.steps as item (item.step)}
        <li>
          <button
            type="button"
            class="yt-step-row"
            class:yt-step-row--active={ytGuideMediaView === item.step}
            aria-pressed={ytGuideMediaView === item.step}
            onclick={() => selectYouTubeGuideStep(item.step)}
          >
            <span class="yt-step-badge mono" aria-hidden="true">{item.step}</span>
            <span class="yt-step-copy">
              <span class="yt-step-title">{item.title}</span>
              <span class="yt-step-desc">{item.detail}</span>
            </span>
          </button>
        </li>
      {/each}
    </ol>

    <p class="yt-guide-footnote">
      Ingin video tersimpan penuh di server kelas tanpa tautan eksternal? Gunakan tab <strong>Upload File</strong> (MP4, WebM, atau MOV).
    </p>
  </div>

  <div class="dialog-footer yt-guide-footer">
    <a
      href={activeGuideConfig.primaryUrl}
      target="_blank"
      rel="noopener noreferrer"
      class="btn btn-secondary btn-sm"
    >
      <Icon name="external-link" size={15} />
      <span>{activeGuideConfig.footerOpenLabel}</span>
    </a>
    {#if activeGuideConfig.canRetry}
      <button
        type="button"
        class="btn btn-primary btn-sm"
        disabled={detectingDuration}
        onclick={retryDetectionFromGuideDrawer}
      >
        {detectingDuration ? 'Mendeteksi...' : 'Coba Deteksi Ulang'}
      </button>
    {:else}
      <button
        type="button"
        class="btn btn-primary btn-sm"
        onclick={closeYouTubeGuideDrawer}
      >
        Mengerti
      </button>
    {/if}
  </div>
</dialog>

<style>
  .studio-shell {
    display: flex;
    flex-direction: column;
    gap: 1.5rem;
  }

  .bank-warning {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    gap: 0.85rem;
  }

  .studio-tabs {
    display: flex;
    flex-wrap: nowrap;
    overflow-x: auto;
    gap: 0.25rem;
    border-block-end: 1px solid var(--border-hairline);
    scrollbar-width: thin;
  }

  .studio-tab {
    position: relative;
    flex: 0 0 auto;
    display: inline-flex;
    align-items: center;
    gap: 0.45rem;
    min-height: 48px;
    padding: 0.65rem 1rem;
    border: 0;
    border-radius: var(--radius-sm) var(--radius-sm) 0 0;
    background-color: transparent;
    color: var(--ink-secondary);
    font: inherit;
    font-size: var(--text-sm);
    font-weight: 600;
    white-space: nowrap;
    cursor: pointer;
    transition:
      color var(--dur-fast) var(--ease-editorial),
      background-color var(--dur-fast) var(--ease-editorial);
  }

  .studio-tab:hover {
    color: var(--ink-primary);
    background-color: rgba(15, 61, 62, 0.05);
  }

  .studio-tab--active {
    color: var(--surface-teal);
    font-weight: 700;
    background-color: var(--surface-teal-soft);
  }

  .studio-tab--active::after {
    content: '';
    position: absolute;
    inset-inline: 0;
    inset-block-end: 0;
    height: 3px;
    background-color: var(--surface-teal);
  }

  .tab-counter {
    background-color: var(--accent-terracotta);
    color: var(--surface-white);
    padding: 0.1rem 0.45rem;
    border-radius: var(--radius-sm);
    font-size: 0.72rem;
    font-weight: 700;
  }

  .tab-muted-count {
    font-size: 0.72rem;
    font-weight: 600;
    color: var(--ink-secondary);
    padding: 0.08rem 0.4rem;
    border-radius: var(--radius-sm);
    background-color: var(--surface-parchment);
  }

  .studio-tab--active .tab-muted-count {
    background-color: rgba(15, 61, 62, 0.12);
    color: var(--surface-teal);
  }

  .studio-panel {
    display: flex;
    flex-direction: column;
    gap: 1.25rem;
    min-width: 0;
  }

  .panel-head {
    display: flex;
    flex-wrap: wrap;
    align-items: flex-end;
    justify-content: space-between;
    gap: 1rem;
  }

  .panel-head h2 {
    font-size: 1.5rem;
    margin-block-end: 0.3rem;
  }

  .panel-head p {
    font-size: var(--text-sm);
    color: var(--ink-secondary);
    max-width: 66ch;
  }

  .empty-panel {
    padding: 2.5rem 1.5rem;
    background-color: var(--surface-paper);
    border: 1px dashed var(--border-strong);
    border-radius: var(--radius-lg);
    text-align: center;
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 0.65rem;
    color: var(--surface-teal);
  }

  .empty-panel p {
    color: var(--ink-secondary);
    max-width: 48ch;
    font-size: var(--text-sm);
  }

  .order-code {
    font-weight: 700;
    color: var(--surface-teal);
  }

  .amount-cell {
    font-weight: 700;
    color: var(--accent-terracotta);
  }

  .cell-sub {
    font-size: var(--text-xs);
    color: var(--ink-secondary);
    margin-block-start: 0.15rem;
  }

  .row-actions {
    display: flex;
    flex-wrap: wrap;
    gap: 0.45rem;
  }

  .form-card {
    background-color: var(--surface-paper);
    border: 1px solid var(--border-hairline);
    border-radius: var(--radius-lg);
    padding: 1.5rem;
  }

  .form-card h3 {
    font-size: 1.25rem;
    margin: 0;
  }

  .form-card-head {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 1rem;
    margin-block-end: 1.15rem;
  }

  .form-actions {
    display: flex;
    flex-wrap: wrap;
    gap: 0.65rem;
  }

  .req-mark {
    color: var(--accent-terracotta);
    font-weight: 700;
  }

  .field-meta {
    display: flex;
    align-items: baseline;
    justify-content: space-between;
    gap: 0.4rem 0.75rem;
    font-size: var(--text-xs);
    color: var(--ink-secondary);
    line-height: 1.45;
  }

  .field-meta-count {
    flex-shrink: 0;
    font-variant-numeric: tabular-nums;
    color: var(--ink-secondary);
  }

  .field-meta-count--err {
    color: var(--status-rejected);
    font-weight: 600;
  }

  .input--invalid {
    border-color: var(--status-rejected);
    background-color: var(--status-rejected-bg);
  }

  .input--invalid:focus {
    border-color: var(--status-rejected);
    box-shadow: 0 0 0 3px rgba(158, 42, 43, 0.16);
  }

  .field-error-msg {
    display: flex;
    align-items: flex-start;
    gap: 0.35rem;
    margin: 0;
    font-size: var(--text-xs);
    font-weight: 600;
    color: var(--status-rejected);
    line-height: 1.45;
  }

  .field-error-msg :global(svg) {
    flex-shrink: 0;
    margin-block-start: 0.12rem;
  }

  .currency-input-wrap {
    position: relative;
    display: flex;
    align-items: center;
  }

  .currency-prefix {
    position: absolute;
    inset-inline-start: 0.9rem;
    font-size: var(--text-sm);
    font-weight: 700;
    color: var(--ink-secondary);
    pointer-events: none;
  }

  .currency-input {
    padding-inline-start: 2.75rem;
  }

  .bank-workspace {
    display: grid;
    grid-template-columns: minmax(0, 1.05fr) minmax(0, 0.95fr);
    gap: 1.5rem;
    align-items: start;
  }

  .bank-list-col {
    display: flex;
    flex-direction: column;
    gap: 0.9rem;
  }

  .bank-list-col h3 {
    font-size: 1.15rem;
  }

  .bank-cards-list {
    list-style: none;
    margin: 0;
    padding: 0;
    display: flex;
    flex-direction: column;
    gap: 0.85rem;
  }

  .bank-item-card {
    padding: 1.1rem 1.2rem;
    background-color: var(--surface-paper);
    border: 1px solid var(--border-hairline);
    border-radius: var(--radius-lg);
    display: flex;
    flex-direction: column;
    gap: 0.3rem;
  }

  .bank-item-card--primary {
    border-color: var(--surface-teal);
    box-shadow: inset 3px 0 0 var(--surface-teal);
  }

  .bank-item-top {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 0.5rem;
  }

  .bank-item-number {
    font-size: 1.08rem;
    font-weight: 700;
    color: var(--surface-teal);
  }

  .bank-item-actions {
    display: flex;
    flex-wrap: wrap;
    gap: 0.45rem;
    margin-block-start: 0.65rem;
    padding-block-start: 0.65rem;
    border-block-start: 1px solid var(--border-hairline);
  }

  .bank-form {
    width: 100%;
  }

  .form-grid-2 {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 1rem;
  }

  .form-grid-3 {
    display: grid;
    grid-template-columns: repeat(3, minmax(0, 1fr));
    gap: 1rem;
  }

  .custom-bank-toggle {
    display: flex;
    align-items: flex-start;
    gap: 0.55rem;
    margin-block-end: 1rem;
    font-size: var(--text-sm);
  }

  .custom-bank-toggle input {
    margin-block-start: 0.25rem;
    accent-color: var(--surface-teal);
  }

  .custom-bank-fields {
    padding: 1rem;
    background-color: var(--surface-parchment);
    border-radius: var(--radius-md);
    margin-block-end: 1rem;
  }

  .courses-workspace {
    display: grid;
    grid-template-columns: minmax(250px, 0.72fr) minmax(0, 1.45fr);
    gap: 1.5rem;
    align-items: start;
  }

  .course-list-col,
  .curriculum-editor-col {
    background-color: var(--surface-paper);
    border: 1px solid var(--border-hairline);
    border-radius: var(--radius-lg);
    padding: 1.25rem;
    min-width: 0;
  }

  .course-list-col h3 {
    font-size: 1.05rem;
    margin-block-end: 0.85rem;
  }

  .course-list-create-btn {
    width: 100%;
    margin-block-end: 0.75rem;
  }

  .manage-course-list {
    list-style: none;
    margin: 0;
    padding: 0;
    display: flex;
    flex-direction: column;
    gap: 0.55rem;
  }

  .manage-course-btn {
    width: 100%;
    text-align: left;
    padding: 0.85rem 0.95rem;
    border-radius: var(--radius-md);
    border: 1px solid var(--border-hairline);
    background-color: var(--surface-canvas);
    color: var(--ink-primary);
    font: inherit;
    cursor: pointer;
    display: flex;
    flex-direction: column;
    gap: 0.25rem;
  }

  .manage-course-btn--active {
    background-color: var(--surface-teal);
    border-color: var(--surface-teal);
    color: var(--ink-on-teal);
  }

  .manage-course-btn--active .manage-course-meta {
    color: var(--ink-muted-on-teal);
  }

  .manage-course-meta {
    font-size: 0.72rem;
    color: var(--ink-secondary);
  }

  .editor-course-head {
    display: flex;
    flex-direction: column;
    gap: 0.75rem;
    padding-block-end: 1rem;
    border-block-end: 1px solid var(--border-hairline);
    margin-block-end: 1.1rem;
  }

  .editor-course-topbar {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 0.75rem;
  }

  .public-page-link {
    min-height: 44px;
    padding: 0.4rem 0.8rem;
    border-radius: var(--radius-md);
    border: 1px solid var(--border-strong);
    background-color: var(--surface-canvas);
    color: var(--surface-teal);
    font-size: var(--text-xs);
    font-weight: 600;
    white-space: nowrap;
    display: inline-flex;
    align-items: center;
    gap: 0.45rem;
    flex-shrink: 0;
    transition:
      background-color var(--dur-fast) var(--ease-editorial),
      border-color var(--dur-fast) var(--ease-editorial),
      color var(--dur-fast) var(--ease-editorial);
  }

  .public-page-link:hover {
    background-color: var(--surface-teal);
    border-color: var(--surface-teal);
    color: var(--ink-on-teal);
  }

  .editor-course-head h3 {
    font-size: 1.25rem;
    margin-block: 0 0.25rem;
  }

  .editor-head-btns {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 0.55rem;
  }

  .btn-danger-ghost {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    gap: 0.35rem;
    min-height: 36px;
    padding: 0.35rem 0.65rem;
    border-radius: var(--radius-sm);
    border: 1px solid transparent;
    background-color: transparent;
    color: var(--ink-secondary);
    font: inherit;
    font-size: var(--text-xs);
    font-weight: 600;
    cursor: pointer;
    transition:
      color var(--dur-fast) var(--ease-editorial),
      background-color var(--dur-fast) var(--ease-editorial),
      border-color var(--dur-fast) var(--ease-editorial);
  }

  .btn-danger-ghost:hover:not(:disabled) {
    color: var(--status-rejected);
    background-color: var(--status-rejected-bg);
    border-color: #e6b8b5;
  }

  .btn-danger-ghost:disabled {
    opacity: 0.5;
    cursor: not-allowed;
  }

  .btn-danger-ghost--end {
    margin-inline-start: auto;
  }

  .lesson-builder-head {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 0.75rem;
    margin-block-end: 0.9rem;
  }

  .lesson-builder-head h4 {
    margin: 0;
  }

  .inline-module-form {
    display: flex;
    gap: 0.65rem;
    margin-block-end: 1.25rem;
  }

  .inline-module-form--footer {
    margin-block: 1.15rem 0;
    padding-block-start: 1.15rem;
    border-block-start: 1px solid var(--border-hairline);
  }

  .lesson-builder-form {
    padding: 1.15rem;
    background-color: var(--surface-canvas);
    border: 1px solid var(--border-hairline);
    border-radius: var(--radius-md);
    margin-block-end: 1.35rem;
    min-width: 0;
  }

  .lesson-builder-form h4 {
    font-family: var(--font-body);
    font-size: var(--text-sm);
    font-weight: 700;
    margin-block-end: 0.9rem;
  }

  .upload-label {
    cursor: pointer;
  }

  .video-source-block {
    display: flex;
    flex-direction: column;
    gap: 0.75rem;
    margin-block-end: 1rem;
    min-width: 0;
  }

  .video-source-heading,
  .field-label-text {
    font-size: var(--text-xs);
    font-weight: 700;
    color: var(--ink-primary);
  }

  .source-tabs {
    display: flex;
    flex-wrap: nowrap;
    overflow-x: auto;
    gap: 0.35rem;
    padding: 0.25rem;
    min-width: 0;
    max-width: 100%;
    background-color: var(--surface-parchment);
    border: 1px solid var(--border-hairline);
    border-radius: var(--radius-md);
  }

  .source-tab {
    position: relative;
    flex: 1 0 auto;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    gap: 0.45rem;
    min-height: 44px;
    padding: 0.45rem 0.9rem;
    border: 0;
    border-radius: var(--radius-sm);
    background-color: transparent;
    color: var(--ink-secondary);
    font: inherit;
    font-size: var(--text-sm);
    font-weight: 600;
    white-space: nowrap;
    cursor: pointer;
    transition:
      background-color var(--dur-fast) var(--ease-editorial),
      color var(--dur-fast) var(--ease-editorial);
  }

  .source-tab:hover:not(:disabled) {
    background-color: rgba(15, 61, 62, 0.08);
    color: var(--ink-primary);
  }

  .source-tab[aria-selected='true'] {
    background-color: var(--surface-teal);
    color: var(--ink-on-teal);
  }

  .source-tab[aria-selected='true']::after {
    content: '';
    position: absolute;
    inset-inline: 0.75rem;
    inset-block-end: 0;
    border-block-end: 3px solid var(--accent-gold-dark);
  }

  .source-tab:disabled {
    opacity: 0.55;
    cursor: not-allowed;
  }

  .source-panel {
    display: flex;
    flex-direction: column;
    gap: 0.85rem;
    padding: 0.95rem;
    min-width: 0;
    background-color: var(--surface-paper);
    border: 1px solid var(--border-hairline);
    border-radius: var(--radius-md);
  }

  .file-picker-row {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 0.75rem;
  }

  .url-probe-row {
    display: grid;
    grid-template-columns: minmax(0, 1fr) auto;
    gap: 0.5rem;
    align-items: center;
  }

  .inline-warn {
    font-size: var(--text-xs);
    color: var(--status-pending);
    background-color: var(--status-pending-bg);
    border: 1px solid #ebd0ac;
    border-radius: var(--radius-sm);
    padding: 0.55rem 0.75rem;
  }

  .video-preview-card {
    display: flex;
    flex-direction: column;
    gap: 0.75rem;
    padding: 0.85rem;
    background-color: var(--surface-canvas);
    border: 1px solid var(--border-hairline);
    border-radius: var(--radius-md);
  }

  .video-preview-head {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    gap: 0.5rem;
    font-size: var(--text-xs);
  }

  .video-file-meta {
    display: flex;
    flex-direction: column;
    min-width: 0;
  }

  .video-file-name {
    font-size: var(--text-sm);
    overflow-wrap: anywhere;
  }

  .video-preview-stage {
    border-radius: var(--radius-sm);
    overflow: hidden;
    background-color: #091d1e;
    border: 1px solid var(--border-hairline);
    aspect-ratio: 16 / 9;
    max-height: 300px;
  }

  .preview-video-el,
  .preview-embed-el {
    width: 100%;
    height: 100%;
    border: 0;
    display: block;
    background-color: #091d1e;
  }

  .upload-telemetry {
    display: flex;
    flex-direction: column;
    gap: 0.4rem;
    padding: 0.75rem 0.85rem;
    background-color: var(--surface-paper);
    border: 1px solid var(--border-hairline);
    border-radius: var(--radius-sm);
  }

  .upload-telemetry-top,
  .upload-telemetry-sub {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    gap: 0.5rem;
    font-size: var(--text-xs);
  }

  .upload-pct {
    font-weight: 700;
    color: var(--surface-teal);
  }

  .upload-speed {
    font-weight: 600;
    color: var(--accent-terracotta);
  }

  .upload-telemetry-sub {
    color: var(--ink-secondary);
  }

  .upload-progress {
    appearance: none;
    border: 0 solid;
    overflow: clip;
    width: 100%;
    height: 10px;
    border-radius: 99px;
    background: var(--surface-parchment);
    box-shadow: inset 0 1px 2px rgba(15, 61, 62, 0.14);
  }

  .upload-progress::-webkit-progress-bar {
    background: transparent;
  }

  .upload-progress::-webkit-progress-value {
    background: var(--surface-teal);
    border-radius: 99px;
    transition: inline-size 0.2s ease;
  }

  .upload-progress::-moz-progress-bar {
    background: var(--surface-teal);
    border-radius: 99px;
    transition: inline-size 0.2s ease;
  }

  .preview-action-row {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    gap: 0.55rem;
  }

  .duration-box {
    padding: 0.9rem 1rem;
    background-color: var(--surface-paper);
    border: 1px solid var(--border-hairline);
    border-radius: var(--radius-md);
    margin-block-end: 1rem;
    display: flex;
    flex-direction: column;
    gap: 0.7rem;
  }

  .duration-box-head {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    gap: 0.5rem;
  }

  .duration-title-wrap {
    display: inline-flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 0.45rem;
    font-size: var(--text-xs);
    font-weight: 700;
    color: var(--ink-primary);
  }

  .duration-badge {
    padding: 0.18rem 0.55rem;
    border-radius: var(--radius-sm);
    background-color: var(--surface-teal-soft);
    color: var(--surface-teal);
    font-weight: 700;
  }

  .duration-mode-tag {
    font-size: 0.72rem;
    color: var(--ink-secondary);
  }

  .duration-inputs-grid {
    display: grid;
    grid-template-columns: repeat(3, minmax(0, 1fr));
    gap: 0.65rem;
  }

  .duration-field {
    margin-block-end: 0;
  }

  .duration-note {
    margin: 0;
  }

  .thumb-upload-box {
    display: flex;
    align-items: center;
    gap: 0.9rem;
    padding: 0.7rem;
    background-color: var(--surface-canvas);
    border: 1px solid var(--border-hairline);
    border-radius: var(--radius-md);
  }

  .thumb-preview-btn {
    position: relative;
    padding: 0;
    border: 0;
    background: transparent;
    border-radius: var(--radius-sm);
    cursor: zoom-in;
    flex-shrink: 0;
    overflow: hidden;
  }

  .thumb-preview-img {
    width: 112px;
    height: 70px;
    object-fit: cover;
    border-radius: var(--radius-sm);
    border: 1px solid var(--border-hairline);
    display: block;
    transition: transform var(--dur-fast) var(--ease-editorial);
  }

  .thumb-preview-btn:hover .thumb-preview-img {
    transform: scale(1.04);
  }

  .thumb-zoom-hint {
    position: absolute;
    inset-inline-end: 4px;
    inset-block-end: 4px;
    width: 24px;
    height: 24px;
    border-radius: var(--radius-sm);
    background-color: rgba(15, 61, 62, 0.85);
    color: var(--ink-on-teal);
    display: inline-flex;
    align-items: center;
    justify-content: center;
  }

  .image-preview-body {
    display: flex;
    justify-content: center;
    background-color: var(--surface-canvas);
  }

  .image-preview-full {
    max-width: 100%;
    max-height: 68dvh;
    width: auto;
    height: auto;
    object-fit: contain;
    border-radius: var(--radius-md);
    border: 1px solid var(--border-hairline);
  }

  .thumb-upload-controls {
    display: flex;
    flex-direction: column;
    gap: 0.4rem;
    min-width: 0;
  }

  .thumb-state-label {
    font-size: var(--text-xs);
    font-weight: 700;
    color: var(--surface-teal);
  }

  .thumb-btn-row {
    display: flex;
    flex-wrap: wrap;
    gap: 0.45rem;
  }

  .existing-modules {
    display: flex;
    flex-direction: column;
    gap: 0.9rem;
  }

  .existing-mod-card {
    border: 1px solid var(--border-hairline);
    border-radius: var(--radius-md);
    overflow: hidden;
  }

  .existing-mod-title {
    display: flex;
    flex-wrap: wrap;
    justify-content: space-between;
    align-items: center;
    gap: 0.65rem;
    padding: 0.75rem 1rem;
    background-color: var(--surface-parchment);
    border-block-end: 1px solid var(--border-hairline);
    font-size: var(--text-sm);
  }

  .existing-mod-meta {
    display: inline-flex;
    align-items: center;
    gap: 0.65rem;
  }

  .mod-edit-btn {
    display: inline-flex;
    align-items: center;
    gap: 0.3rem;
    min-height: 32px;
    padding: 0.2rem 0.55rem;
    border: 1px solid var(--border-strong);
    border-radius: var(--radius-sm);
    background-color: var(--surface-paper);
    color: var(--ink-primary);
    font: inherit;
    font-size: var(--text-xs);
    font-weight: 600;
    cursor: pointer;
    transition:
      background-color var(--dur-fast) var(--ease-editorial),
      border-color var(--dur-fast) var(--ease-editorial),
      color var(--dur-fast) var(--ease-editorial);
  }

  .mod-edit-btn:hover {
    border-color: var(--surface-teal);
    color: var(--surface-teal);
    background-color: var(--surface-teal-soft);
  }

  .mod-delete-btn {
    min-height: 32px;
    padding: 0.25rem 0.45rem;
  }

  :global(dialog.cendekia-dialog--confirm) {
    width: min(94vw, 500px);
  }

  .confirm-header-lead {
    display: flex;
    align-items: flex-start;
    gap: 0.75rem;
  }

  .confirm-icon-badge {
    width: 38px;
    height: 38px;
    border-radius: var(--radius-md);
    background-color: var(--status-rejected-bg);
    color: var(--status-rejected);
    border: 1px solid #f0c0bc;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    flex-shrink: 0;
  }

  .confirm-dialog-body {
    display: flex;
    flex-direction: column;
    gap: 0.95rem;
  }

  .confirm-target-card {
    display: flex;
    flex-direction: column;
    gap: 0.25rem;
    padding: 0.9rem 1rem;
    border-radius: var(--radius-md);
    background-color: var(--surface-canvas);
    border: 1px solid var(--border-hairline);
  }

  .confirm-target-kicker {
    font-size: 0.68rem;
    font-weight: 700;
    letter-spacing: 0.06em;
    color: var(--ink-secondary);
  }

  .confirm-target-card strong {
    font-size: var(--text-sm);
    color: var(--ink-primary);
  }

  .confirm-desc {
    font-size: var(--text-sm);
    line-height: 1.55;
    color: var(--ink-secondary);
    margin: 0;
  }

  .confirm-safeguard-note {
    display: flex;
    align-items: flex-start;
    gap: 0.6rem;
    padding: 0.8rem 0.95rem;
    border-radius: var(--radius-md);
    background-color: var(--status-verified-bg);
    border: 1px solid #b5decb;
    color: var(--status-verified);
    font-size: var(--text-xs);
    line-height: 1.5;
  }

  .confirm-safeguard-note :global(svg) {
    flex-shrink: 0;
    margin-block-start: 0.1rem;
  }

  .inline-mod-edit-form {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 0.5rem;
    width: 100%;
  }

  .inline-mod-input {
    flex: 1 1 220px;
    min-height: 38px;
    padding: 0.35rem 0.7rem;
  }

  .lesson-builder-actions {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 0.6rem;
  }

  .lesson-row--editing {
    background-color: var(--surface-teal-soft);
  }

  .empty-mod-note {
    padding: 0.85rem 1rem;
    font-size: var(--text-xs);
    color: var(--ink-secondary);
  }

  .existing-lesson-list {
    list-style: none;
    margin: 0;
    padding: 0;
  }

  .existing-lesson-list li {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 0.75rem;
    padding: 0.75rem 1rem;
    border-block-end: 1px solid var(--border-hairline);
    font-size: var(--text-sm);
  }

  .existing-lesson-list li:last-child {
    border-block-end: 0;
  }

  .lesson-row-info {
    min-width: 0;
    flex: 1;
  }

  .lesson-row-meta {
    overflow-wrap: anywhere;
  }

  .lesson-row-title {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 0.45rem;
  }

  .lesson-row-actions {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 0.45rem;
    flex-shrink: 0;
  }

  .dialog-heading {
    font-size: 1.15rem;
    line-height: 1.3;
  }

  .yt-warning-alert {
    padding: 0.8rem 0.95rem;
  }

  .yt-warning-text {
    margin: 0;
    line-height: 1.55;
  }

  .yt-guide-trigger {
    display: inline-flex;
    align-items: center;
    gap: 0.28rem;
    padding: 0.1rem 0.3rem;
    margin-inline: -0.15rem;
    border: 0;
    border-radius: var(--radius-sm);
    background: transparent;
    color: inherit;
    font: inherit;
    font-weight: 700;
    text-decoration: underline;
    text-underline-offset: 0.2em;
    text-decoration-thickness: 1.5px;
    cursor: pointer;
    transition: background-color var(--dur-fast) var(--ease-editorial);
  }

  .yt-guide-trigger:hover {
    background-color: rgba(140, 36, 27, 0.12);
  }

  .yt-guide-header {
    padding: 1.05rem 1.25rem;
  }

  .yt-guide-close-btn {
    flex-shrink: 0;
    white-space: nowrap;
  }

  .yt-guide-kicker {
    display: inline-block;
    font-size: 0.68rem;
    font-weight: 700;
    letter-spacing: 0.08em;
    color: var(--accent-terracotta);
    margin-block-end: 0.2rem;
  }

  .yt-guide-body {
    display: flex;
    flex-direction: column;
    gap: 0.95rem;
    padding: 1.05rem 1.25rem;
  }

  .yt-guide-body > * {
    flex-shrink: 0;
  }

  .yt-guide-cta-bar {
    display: flex;
    flex-direction: column;
    gap: 0.45rem;
  }

  .yt-quick-link {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 0.6rem;
    padding: 0.7rem 0.9rem;
    border-radius: var(--radius-md);
    border: 1px solid var(--surface-teal);
    background-color: var(--surface-teal);
    color: var(--ink-on-teal);
    transition:
      border-color var(--dur-fast) var(--ease-editorial),
      background-color var(--dur-fast) var(--ease-editorial);
  }

  .yt-quick-link--primary:hover {
    background-color: var(--surface-teal-deep);
    border-color: var(--surface-teal-deep);
  }

  .yt-quick-link :global(svg) {
    flex-shrink: 0;
  }

  .yt-sublinks {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 0.45rem;
    font-size: var(--text-xs);
    color: var(--ink-secondary);
  }

  .yt-inline-link {
    color: var(--accent-terracotta);
    font-weight: 600;
    text-decoration: underline;
    text-underline-offset: 0.18em;
  }

  .yt-inline-link:hover {
    color: var(--accent-terracotta-hover);
  }

  .yt-stage-card {
    border: 1px solid var(--border-strong);
    border-radius: var(--radius-md);
    background-color: var(--surface-white);
    overflow: hidden;
  }

  .yt-stage-toolbar {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 0.5rem;
    padding: 0.5rem 0.65rem;
    background-color: var(--surface-parchment);
    border-block-end: 1px solid var(--border-hairline);
  }

  .yt-stage-tabs {
    display: inline-flex;
    align-items: center;
    gap: 0.25rem;
  }

  .yt-stage-tab {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    gap: 0.3rem;
    min-width: 32px;
    min-height: 32px;
    padding: 0.25rem 0.6rem;
    border-radius: var(--radius-sm);
    border: 1px solid transparent;
    background: transparent;
    color: var(--ink-secondary);
    font: inherit;
    font-size: var(--text-xs);
    font-weight: 600;
    cursor: pointer;
    transition:
      background-color var(--dur-fast) var(--ease-editorial),
      color var(--dur-fast) var(--ease-editorial),
      border-color var(--dur-fast) var(--ease-editorial);
  }

  .yt-stage-tab:hover {
    background-color: rgba(15, 61, 62, 0.08);
    color: var(--ink-primary);
  }

  .yt-stage-tab--active {
    background-color: var(--surface-teal);
    color: var(--ink-on-teal);
  }

  .yt-stage-tab--active:hover {
    background-color: var(--surface-teal);
    color: var(--ink-on-teal);
  }

  .yt-stage-counter {
    font-size: 0.72rem;
    color: var(--ink-secondary);
    font-weight: 600;
  }

  .yt-replay-btn {
    min-height: 32px;
    padding: 0.2rem 0.6rem;
    border-radius: var(--radius-sm);
    border: 1px solid var(--border-strong);
    background-color: var(--surface-paper);
    color: var(--ink-primary);
    font: inherit;
    font-size: 0.72rem;
    font-weight: 600;
    cursor: pointer;
    transition:
      border-color var(--dur-fast) var(--ease-editorial),
      background-color var(--dur-fast) var(--ease-editorial);
  }

  .yt-replay-btn:hover {
    border-color: var(--surface-teal);
    background-color: var(--surface-teal-soft);
  }

  .yt-stage-viewport {
    width: 100%;
    background-color: var(--surface-white);
  }

  .yt-guide-video {
    display: block;
    width: 100%;
    height: auto;
    object-fit: contain;
    background-color: #ffffff;
  }

  .yt-stage-img {
    display: block;
    width: 100%;
    height: auto;
    aspect-ratio: 1120 / 700;
    object-fit: contain;
  }

  .yt-step-list {
    list-style: none;
    margin: 0;
    padding: 0;
    display: flex;
    flex-direction: column;
    gap: 0.45rem;
  }

  .yt-step-row {
    width: 100%;
    display: grid;
    grid-template-columns: 1.65rem minmax(0, 1fr);
    gap: 0.7rem;
    align-items: start;
    text-align: left;
    padding: 0.65rem 0.75rem;
    border-radius: var(--radius-md);
    border: 1px solid var(--border-hairline);
    background-color: var(--surface-canvas);
    color: inherit;
    font: inherit;
    cursor: pointer;
    transition:
      border-color var(--dur-fast) var(--ease-editorial),
      background-color var(--dur-fast) var(--ease-editorial);
  }

  .yt-step-row:hover {
    border-color: var(--border-strong);
    background-color: var(--surface-parchment);
  }

  .yt-step-row--active {
    border-color: var(--surface-teal);
    background-color: var(--surface-teal-soft);
  }

  .yt-step-badge {
    display: grid;
    place-items: center;
    width: 1.65rem;
    height: 1.65rem;
    border-radius: var(--radius-sm);
    background-color: var(--surface-teal);
    color: var(--ink-on-teal);
    font-size: var(--text-xs);
    font-weight: 700;
    margin-block-start: 0.08rem;
  }

  .yt-step-copy {
    display: flex;
    flex-direction: column;
    gap: 0.16rem;
    min-width: 0;
  }

  .yt-step-title {
    font-size: var(--text-sm);
    font-weight: 700;
    color: var(--ink-primary);
    line-height: 1.35;
  }

  .yt-step-desc {
    font-size: var(--text-xs);
    color: var(--ink-secondary);
    line-height: 1.48;
  }

  .yt-guide-footnote {
    margin: 0;
    padding-block-start: 0.25rem;
    font-size: var(--text-xs);
    color: var(--ink-secondary);
    line-height: 1.5;
  }

  .yt-guide-footnote strong {
    color: var(--ink-primary);
  }

  .yt-guide-footer {
    justify-content: space-between;
    padding: 0.9rem 1.25rem;
  }

  .email-modal-iframe {
    width: 100%;
    height: 520px;
    border: 1px solid var(--border-hairline);
    border-radius: var(--radius-md);
  }

  .muted-note {
    font-size: var(--text-sm);
    color: var(--ink-secondary);
  }

  .filter-bar {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    gap: 0.75rem 1rem;
    padding: 0.75rem 1rem;
    background-color: var(--surface-paper);
    border: 1px solid var(--border-hairline);
    border-radius: var(--radius-md);
  }

  .filter-controls {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 0.65rem 1rem;
    min-width: 0;
  }

  .filter-field {
    display: inline-flex;
    align-items: center;
    gap: 0.45rem;
    min-width: 0;
  }

  .filter-label {
    font-size: var(--text-xs);
    font-weight: 700;
    color: var(--ink-secondary);
    white-space: nowrap;
  }

  .filter-select {
    width: auto;
    min-width: 175px;
    min-height: 44px;
    padding: 0.45rem 0.8rem;
    font-size: var(--text-sm);
  }

  .filter-quick-action {
    flex-shrink: 0;
  }

  .filter-summary {
    font-size: var(--text-xs);
    color: var(--ink-secondary);
    font-weight: 600;
    white-space: nowrap;
  }

  @media (max-width: 640px) {
    .filter-bar {
      padding: 0.75rem;
    }

    .filter-controls {
      width: 100%;
      flex-direction: column;
      align-items: stretch;
    }

    .filter-field {
      flex-direction: column;
      align-items: stretch;
      gap: 0.25rem;
    }

    .filter-select,
    .filter-quick-action {
      width: 100%;
    }
  }

  .pagination-bar {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    gap: 0.85rem;
    padding: 0.85rem 1.1rem;
    background-color: var(--surface-paper);
    border: 1px solid var(--border-hairline);
    border-radius: var(--radius-md);
  }

  .pagination-summary {
    font-size: var(--text-xs);
    color: var(--ink-secondary);
    margin: 0;
  }

  .pagination-controls {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 0.35rem;
  }

  .page-btn {
    min-height: 44px;
    padding: 0.4rem 0.8rem;
    border-radius: var(--radius-sm);
    border: 1px solid var(--border-strong);
    background-color: var(--surface-canvas);
    color: var(--ink-primary);
    font: inherit;
    font-size: var(--text-xs);
    font-weight: 600;
    cursor: pointer;
    transition:
      background-color var(--dur-fast) var(--ease-editorial),
      border-color var(--dur-fast) var(--ease-editorial),
      color var(--dur-fast) var(--ease-editorial);
  }

  .page-btn--num {
    min-width: 44px;
    padding-inline: 0.5rem;
  }

  .page-btn:hover:not(:disabled) {
    background-color: var(--surface-parchment);
    border-color: var(--surface-teal);
  }

  .page-btn[aria-current='page'] {
    background-color: var(--surface-teal);
    border-color: var(--surface-teal);
    color: var(--ink-on-teal);
  }

  .page-btn:disabled {
    opacity: 0.45;
    cursor: not-allowed;
  }

  .page-ellipsis {
    padding-inline: 0.35rem;
    color: var(--ink-secondary);
    font-size: var(--text-sm);
  }

  .creator-ext-badge {
    display: inline-flex;
    align-items: center;
    margin-inline-start: 0.35rem;
    padding: 0.08rem 0.4rem;
    border-radius: var(--radius-sm);
    background-color: var(--surface-parchment);
    border: 1px solid var(--border-strong);
    color: var(--surface-teal);
    font-size: 0.68rem;
    font-weight: 700;
  }

  .proof-status-line {
    font-size: var(--text-xs);
    font-weight: 600;
    color: var(--status-verified);
    margin-block-start: 0.25rem;
  }

  .payout-inline-wrap {
    margin-block-start: 0.3rem;
  }

  .payout-chip {
    display: inline-flex;
    align-items: center;
    padding: 0.12rem 0.45rem;
    border-radius: var(--radius-sm);
    font-size: 0.7rem;
    font-weight: 700;
  }

  .payout-chip--unpaid {
    background-color: var(--status-pending-bg);
    color: var(--status-pending);
    border: 1px solid #ebd0ac;
  }

  .payout-chip--paid {
    background-color: var(--status-verified-bg);
    color: var(--status-verified);
    border: 1px solid #b5decb;
  }

  .payout-metrics-grid {
    display: grid;
    grid-template-columns: repeat(3, minmax(0, 1fr));
    gap: 1rem;
  }

  .payout-metrics-grid--two {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }

  .metric-card {
    padding: 1.1rem 1.2rem;
    background-color: var(--surface-paper);
    border: 1px solid var(--border-hairline);
    border-radius: var(--radius-lg);
    display: flex;
    flex-direction: column;
    gap: 0.25rem;
  }

  .metric-card--unpaid {
    border-inline-start: 4px solid var(--accent-terracotta);
  }

  .metric-card--paid {
    border-inline-start: 4px solid var(--status-verified);
  }

  .metric-card--fee {
    border-inline-start: 4px solid var(--surface-teal);
  }

  .metric-kicker {
    font-size: 0.7rem;
    letter-spacing: 0.08em;
    color: var(--ink-secondary);
    font-weight: 600;
  }

  .metric-amount {
    font-size: 1.35rem;
    font-weight: 700;
    color: var(--ink-primary);
  }

  .metric-sub {
    font-size: var(--text-xs);
    color: var(--ink-secondary);
  }

  .payout-acct-row {
    display: inline-flex;
    align-items: center;
    gap: 0.45rem;
    margin-block-start: 0.12rem;
  }

  .copy-mini-btn {
    min-height: 28px;
    padding: 0.12rem 0.5rem;
    border-radius: var(--radius-sm);
    border: 1px solid var(--border-strong);
    background-color: var(--surface-canvas);
    color: var(--surface-teal);
    font: inherit;
    font-size: 0.7rem;
    font-weight: 700;
    cursor: pointer;
  }

  .copy-mini-btn:hover {
    background-color: var(--surface-teal);
    border-color: var(--surface-teal);
    color: var(--ink-on-teal);
  }

  .payout-missing-bank {
    font-size: var(--text-xs);
    font-weight: 600;
    color: var(--status-rejected);
    margin-block-start: 0.15rem;
  }

  .inline-link-btn {
    background: none;
    border: 0;
    padding: 0;
    margin-inline-start: 0.25rem;
    color: var(--surface-teal);
    font: inherit;
    font-weight: 700;
    text-decoration: underline;
    cursor: pointer;
  }

  .payout-hak-cell {
    font-weight: 700;
    color: var(--surface-teal);
  }

  .fee-preview-box {
    margin-block-start: 0.55rem;
    padding: 0.75rem 0.9rem;
    background-color: var(--surface-canvas);
    border: 1px solid var(--border-hairline);
    border-radius: var(--radius-md);
    display: flex;
    flex-direction: column;
    gap: 0.35rem;
    font-size: var(--text-xs);
    color: var(--ink-secondary);
  }

  .fee-preview-row {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 0.75rem;
  }

  .fee-preview-row--total {
    padding-block-start: 0.4rem;
    border-block-start: 1px dashed var(--border-strong);
    color: var(--ink-primary);
    font-size: var(--text-sm);
  }

  .fee-preview-row--total strong {
    color: var(--accent-terracotta);
  }

  .dialog-head-actions {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 0.45rem;
  }

  .proof-viewer-body {
    display: flex;
    align-items: center;
    justify-content: center;
    background-color: var(--surface-canvas);
  }

  .disburse-form {
    display: flex;
    flex-direction: column;
    gap: 0.95rem;
  }

  .disburse-summary-box {
    padding: 0.95rem 1.05rem;
    background-color: var(--surface-canvas);
    border: 1px solid var(--border-hairline);
    border-radius: var(--radius-md);
    display: flex;
    flex-direction: column;
    gap: 0.65rem;
    font-size: var(--text-sm);
  }

  .disburse-summary-row {
    display: flex;
    align-items: flex-start;
    justify-content: space-between;
    gap: 1rem;
  }

  .disburse-summary-row > span:first-child {
    color: var(--ink-secondary);
    font-size: var(--text-xs);
  }

  .disburse-amount-big {
    font-size: 1.15rem;
    color: var(--surface-teal);
  }

  .disburse-bank-val {
    display: flex;
    flex-direction: column;
    align-items: flex-end;
    text-align: right;
  }

  .disburse-actions {
    justify-content: flex-end;
  }

  @media (max-width: 960px) {
    .courses-workspace,
    .bank-workspace,
    .payout-metrics-grid,
    .payout-metrics-grid--two,
    .form-grid-2,
    .form-grid-3 {
      grid-template-columns: minmax(0, 1fr);
    }

    .inline-module-form {
      flex-direction: column;
    }

    .url-probe-row {
      grid-template-columns: minmax(0, 1fr);
    }
  }

  @media (max-width: 640px) {
    .course-list-col,
    .curriculum-editor-col,
    .lesson-builder-form,
    .source-panel {
      padding: 0.85rem;
    }

    .source-tab {
      padding: 0.4rem 0.55rem;
      font-size: var(--text-xs);
      gap: 0.3rem;
    }

    .existing-lesson-list li {
      flex-direction: column;
      align-items: flex-start;
    }
  }
</style>
