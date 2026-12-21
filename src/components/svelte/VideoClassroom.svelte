<script lang="ts">
  import Icon from '@/components/icons/Icon.svelte';
  import { PRICING_TYPES } from '@/shared/constants/platform';
  import {
    formatDurationSeconds,
    resolvePlayableVideo,
  } from '@/shared/utils/formatters';
  import { safeSetLessonHtml } from '@/shared/utils/safeHtmlDom';
  import { canWatchLesson, type CertificateEntity } from '@/modules/enrollment/domain/Enrollment';
  import type { CourseDetail, CourseLessonEntity } from '@/modules/course/domain/Course';

  interface Props {
    course: CourseDetail;
    isEnrolled: boolean;
    isOwnerOrAdmin: boolean;
    initialCompletedIds: number[];
    initialCertificate: CertificateEntity | null;
    initialLessonId: number | null;
  }

  let {
    course,
    isEnrolled,
    isOwnerOrAdmin,
    initialCompletedIds,
    initialCertificate,
    initialLessonId,
  }: Props = $props();

  const allLessons = $derived(course.modules.flatMap((m) => m.lessons));

  let completedIds = $state<number[]>(initialCompletedIds);
  let certificate = $state<CertificateEntity | null>(initialCertificate);
  let savingProgress = $state(false);
  let feedbackMessage = $state('');
  let errorMessage = $state('');
  let summaryContentEl = $state<HTMLDivElement | null>(null);

  function pickInitialLesson(): CourseLessonEntity | null {
    if (allLessons.length === 0) return null;
    if (initialLessonId) {
      const requested = allLessons.find((l) => l.id === initialLessonId);
      if (requested) return requested;
    }
    const firstPlayable = allLessons.find((l) =>
      canWatchLesson({
        pricingType: course.pricingType,
        isFreePreview: l.isFreePreview,
        isEnrolled,
        isOwnerOrAdmin,
      })
    );
    return firstPlayable ?? allLessons[0];
  }

  let activeLessonId = $state<number | null>(pickInitialLesson()?.id ?? null);

  const activeLesson = $derived(
    allLessons.find((l) => l.id === activeLessonId) ?? allLessons[0] ?? null
  );

  const canPlayActive = $derived(
    activeLesson
      ? canWatchLesson({
          pricingType: course.pricingType,
          isFreePreview: activeLesson.isFreePreview,
          isEnrolled,
          isOwnerOrAdmin,
        })
      : false
  );

  const progressPercent = $derived(
    allLessons.length === 0
      ? 0
      : Math.min(100, Math.round((completedIds.length / allLessons.length) * 100))
  );

  const isActiveCompleted = $derived(
    activeLesson ? completedIds.includes(activeLesson.id) : false
  );

  const activeIndex = $derived(
    activeLesson ? allLessons.findIndex((l) => l.id === activeLesson.id) : -1
  );

  const nextLesson = $derived(
    activeIndex >= 0 && activeIndex + 1 < allLessons.length
      ? allLessons[activeIndex + 1]
      : null
  );

  const activePlayable = $derived(
    activeLesson ? resolvePlayableVideo(activeLesson.videoUrl) : null
  );

  $effect(() => {
    const el = summaryContentEl;
    const html = activeLesson?.summary ?? '';
    if (!el) return;
    void safeSetLessonHtml(el, html);
  });

  function selectLesson(lesson: CourseLessonEntity) {
    activeLessonId = lesson.id;
    feedbackMessage = '';
    errorMessage = '';
  }

  async function markActiveLessonComplete() {
    if (!activeLesson) return;
    savingProgress = true;
    errorMessage = '';
    feedbackMessage = '';
    try {
      const res = await fetch('/api/classroom/progress', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          courseId: course.id,
          lessonId: activeLesson.id,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Gagal menyimpan progres belajar.');
      }

      completedIds = data.completedLessonIds;
      if (data.certificate) {
        certificate = data.certificate;
        feedbackMessage =
          'Selamat, seluruh modul telah selesai. Sertifikat kelulusan Anda sudah terbit dan siap diunduh.';
      } else {
        feedbackMessage = 'Materi ditandai selesai.';
      }
    } catch (err) {
      errorMessage = err instanceof Error ? err.message : 'Gagal menyimpan progres.';
    } finally {
      savingProgress = false;
    }
  }
  const canTrackProgress = $derived(
    isEnrolled || course.pricingType === PRICING_TYPES.FREE
  );
  const isStaffPreviewOnly = $derived(isOwnerOrAdmin && !canTrackProgress);

  function handleVideoEnded() {
    if (canTrackProgress && activeLesson && !isActiveCompleted && !savingProgress) {
      markActiveLessonComplete();
    }
  }
</script>

<div class="classroom-layout">
  <div class="player-column">
    {#if !isEnrolled && !isOwnerOrAdmin && course.pricingType === PRICING_TYPES.PAID && course.freePreviewCount > 0}
      <div class="preview-banner">
        <div>
          <strong>Mode Preview Gratis</strong>
          <span>Anda sedang mencoba materi gratis. Selesaikan pembayaran untuk membuka seluruh modul video dan mendapatkan sertifikat.</span>
        </div>
        <a href={`/pelatihan/${course.slug}`} class="btn btn-accent btn-sm">Beli Akses Penuh</a>
      </div>
    {/if}

    {#if certificate}
      <div class="certificate-banner">
        <div class="cert-banner-copy">
          <Icon name="seal-certificate" size={26} />
          <div>
            <strong>Pelatihan Tuntas 100% · Sertifikat Resmi Tersedia</strong>
            <span class="mono">Kode Sertifikat: {certificate.certificateCode}</span>
          </div>
        </div>
        <a href={`/sertifikat/${certificate.certificateCode}`} class="btn btn-on-dark btn-sm">
          <Icon name="download-doc" size={16} />
          Buka & Unduh Sertifikat
        </a>
      </div>
    {/if}

    {#if activeLesson}
      <div class="video-stage">
        {#if canPlayActive && activePlayable}
          {#if activePlayable.kind === 'embed'}
            {#key activeLesson.id}
              <iframe
                src={activePlayable.url}
                title={activeLesson.title}
                class="video-embed"
                allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
                allowfullscreen
              ></iframe>
            {/key}
          {:else}
            {#key activeLesson.id}
              <video
                class="video-player"
                controls
                playsinline
                preload="metadata"
                poster={course.thumbnailUrl}
                src={activePlayable.url}
                onended={handleVideoEnded}
              >
                <track kind="captions" />
                Browser Anda tidak mendukung pemutaran video HTML5.
              </video>
            {/key}
          {/if}
        {:else}
          <div class="locked-stage">
            <span class="locked-emblem">
              <Icon name="lock-closed" size={28} />
            </span>
            <h2>Materi Ini Terkunci untuk Peserta Terverifikasi</h2>
            <p>
              Lakukan pembayaran transfer bank sesuai instruksi pada halaman pelatihan dan tunggu verifikasi manual pemilik kelas untuk membuka seluruh modul video.
            </p>
            <a href={`/pelatihan/${course.slug}`} class="btn btn-accent">
              Buka Halaman Pembayaran
            </a>
          </div>
        {/if}
      </div>

      <div class="lesson-meta-panel">
        <div class="lesson-meta-top">
          <div>
            <p class="mono lesson-kicker">
              Materi {activeIndex + 1} dari {allLessons.length} · {formatDurationSeconds(activeLesson.durationSeconds)}
            </p>
            <h1 class="lesson-heading">{activeLesson.title}</h1>
          </div>

          <div class="lesson-controls">
            {#if canTrackProgress}
              <button
                type="button"
                class={`btn ${isActiveCompleted ? 'btn-secondary' : 'btn-primary'}`}
                disabled={savingProgress || isActiveCompleted}
                onclick={markActiveLessonComplete}
              >
                <Icon name="verify-check" size={17} />
                {#if savingProgress}
                  Menyimpan...
                {:else if isActiveCompleted}
                  Sudah Selesai
                {:else}
                  Tandai Materi Selesai
                {/if}
              </button>
            {/if}

            {#if nextLesson}
              <button
                type="button"
                class={`btn ${!canTrackProgress || isActiveCompleted ? 'btn-primary' : 'btn-secondary'}`}
                onclick={() => selectLesson(nextLesson)}
              >
                Materi Berikutnya
                <Icon name="arrow-right" size={16} />
              </button>
            {/if}
          </div>
        </div>

        {#if feedbackMessage}
          <div class="alert alert-success" role="status" aria-live="polite">{feedbackMessage}</div>
        {/if}
        {#if errorMessage}
          <div class="alert alert-error" role="alert">{errorMessage}</div>
        {/if}

        {#if activeLesson.summary}
          <div class="lesson-summary-box">
            <h2>Ringkasan Materi</h2>
            <div class="lesson-summary-rich" bind:this={summaryContentEl}></div>
          </div>
        {/if}
      </div>
    {:else}
      <div class="alert alert-info">Pelatihan ini belum memiliki materi video.</div>
    {/if}
  </div>

  <aside class="curriculum-sidebar" aria-label="Daftar modul pelatihan">
    <div class="progress-panel">
      {#if isStaffPreviewOnly}
        <div class="progress-top">
          <span class="progress-label">Mode Pratinjau Pengajar</span>
          <span class="status-tag status-tag--free mono">Akses Penuh</span>
        </div>
        <p class="progress-sub">
          Seluruh {allLessons.length} materi dapat ditinjau. Progres kelulusan dicatat khusus untuk akun peserta terdaftar.
        </p>
      {:else}
        <div class="progress-top">
          <span class="progress-label">Progres Belajar</span>
          <strong class="mono">{progressPercent}%</strong>
        </div>
        <div class="progress-track" role="progressbar" aria-valuenow={progressPercent} aria-valuemin={0} aria-valuemax={100}>
          <div class="progress-fill" style={`width: ${progressPercent}%`}></div>
        </div>
        <p class="progress-sub mono">
          {completedIds.length} / {allLessons.length} materi tuntas
        </p>
      {/if}
    </div>

    <div class="modules-scroll">
      {#each course.modules as mod, mIdx (mod.id)}
        <div class="sidebar-module">
          <div class="sidebar-module-title">
            <span class="mono">0{mIdx + 1}</span>
            <h3>{mod.title}</h3>
          </div>
          <ul class="sidebar-lesson-list">
            {#each mod.lessons as lesson (lesson.id)}
              {@const playable = canWatchLesson({
                pricingType: course.pricingType,
                isFreePreview: lesson.isFreePreview,
                isEnrolled,
                isOwnerOrAdmin,
              })}
              {@const done = completedIds.includes(lesson.id)}
              {@const active = activeLesson?.id === lesson.id}
              <li>
                <button
                  type="button"
                  class="sidebar-lesson-btn"
                  class:sidebar-lesson-btn--active={active}
                  onclick={() => selectLesson(lesson)}
                >
                  <span class="sidebar-lesson-icon" class:is-done={done}>
                    {#if done}
                      <Icon name="verify-check" size={16} />
                    {:else if playable}
                      <Icon name="play-frame" size={16} />
                    {:else}
                      <Icon name="lock-closed" size={16} />
                    {/if}
                  </span>
                  <span class="sidebar-lesson-text">
                    <span class="sidebar-lesson-name">{lesson.title}</span>
                    <span class="sidebar-lesson-meta mono">
                      {formatDurationSeconds(lesson.durationSeconds)}
                      {#if lesson.isFreePreview && course.pricingType === PRICING_TYPES.PAID}
                        · Preview Gratis
                      {/if}
                    </span>
                  </span>
                </button>
              </li>
            {/each}
          </ul>
        </div>
      {/each}
    </div>
  </aside>
</div>

<style>
  .classroom-layout {
    display: grid;
    grid-template-columns: minmax(0, 1.55fr) minmax(300px, 0.75fr);
    gap: 1.75rem;
    align-items: start;
  }

  .player-column {
    display: flex;
    flex-direction: column;
    gap: 1.25rem;
  }

  .preview-banner {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    gap: 1rem;
    padding: 0.95rem 1.2rem;
    background-color: var(--status-pending-bg);
    border: 1px solid #ebd0ac;
    border-radius: var(--radius-md);
    font-size: var(--text-sm);
  }

  .preview-banner strong {
    display: block;
    color: var(--status-pending);
  }

  .preview-banner span {
    color: var(--ink-primary);
    font-size: var(--text-xs);
  }

  .certificate-banner {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    gap: 1rem;
    padding: 1.1rem 1.25rem;
    background-color: var(--surface-teal);
    color: var(--ink-on-teal);
    border-radius: var(--radius-md);
    border: 1px solid var(--border-on-teal);
  }

  .cert-banner-copy {
    display: flex;
    align-items: center;
    gap: 0.85rem;
    color: var(--accent-gold-dark);
  }

  .cert-banner-copy strong {
    display: block;
    color: var(--ink-on-teal);
    font-size: var(--text-sm);
  }

  .cert-banner-copy span {
    display: block;
    font-size: var(--text-xs);
    color: var(--ink-muted-on-teal);
  }

  .video-stage {
    border-radius: var(--radius-lg);
    overflow: hidden;
    border: 1px solid var(--border-hairline);
    background-color: var(--surface-teal-deep);
    aspect-ratio: 16 / 9;
  }

  .video-player,
  .video-embed {
    width: 100%;
    height: 100%;
    border: 0;
    background-color: #091d1e;
  }

  .locked-stage {
    width: 100%;
    height: 100%;
    padding: 2rem;
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    text-align: center;
    gap: 0.9rem;
    color: var(--ink-on-teal);
  }

  .locked-stage h2 {
    color: var(--ink-on-teal);
    font-size: 1.35rem;
  }

  .locked-stage p {
    color: var(--ink-muted-on-teal);
    max-width: 48ch;
    font-size: var(--text-sm);
  }

  .locked-emblem {
    width: 56px;
    height: 56px;
    border-radius: var(--radius-md);
    background-color: var(--surface-teal);
    color: var(--accent-gold-dark);
    border: 1px solid var(--border-on-teal);
    display: inline-flex;
    align-items: center;
    justify-content: center;
  }

  .lesson-meta-panel {
    background-color: var(--surface-paper);
    border: 1px solid var(--border-hairline);
    border-radius: var(--radius-lg);
    padding: 1.5rem;
    display: flex;
    flex-direction: column;
    gap: 1.15rem;
  }

  .lesson-meta-top {
    display: flex;
    flex-wrap: wrap;
    align-items: flex-start;
    justify-content: space-between;
    gap: 1rem;
  }

  .lesson-kicker {
    font-size: var(--text-xs);
    color: var(--accent-terracotta);
    font-weight: 600;
    margin-block-end: 0.35rem;
  }

  .lesson-heading {
    font-size: clamp(1.35rem, 2.2vw, 1.75rem);
    line-height: 1.25;
  }

  .lesson-controls {
    display: flex;
    flex-wrap: wrap;
    gap: 0.6rem;
  }

  .lesson-summary-box {
    padding-block-start: 1rem;
    border-block-start: 1px solid var(--border-hairline);
  }

  .lesson-summary-box h2 {
    font-family: var(--font-body);
    font-size: var(--text-xs);
    text-transform: uppercase;
    letter-spacing: 0.06em;
    color: var(--ink-secondary);
    margin-block-end: 0.65rem;
  }

  .lesson-summary-rich {
    font-size: var(--text-sm);
    color: var(--ink-primary);
    line-height: 1.7;
    overflow-wrap: anywhere;
  }

  .lesson-summary-rich :global(> :first-child) {
    margin-block-start: 0;
  }

  .lesson-summary-rich :global(> :last-child) {
    margin-block-end: 0;
  }

  .lesson-summary-rich :global(p) {
    margin-block: 0.55rem;
    color: var(--ink-secondary);
  }

  .lesson-summary-rich :global(h3) {
    font-family: var(--font-display);
    font-size: 1.15rem;
    line-height: 1.3;
    color: var(--ink-primary);
    margin-block: 1rem 0.45rem;
  }

  .lesson-summary-rich :global(h4) {
    font-family: var(--font-body);
    font-size: 0.98rem;
    font-weight: 700;
    color: var(--ink-primary);
    margin-block: 0.85rem 0.35rem;
  }

  .lesson-summary-rich :global(ul),
  .lesson-summary-rich :global(ol) {
    margin-block: 0.55rem;
    padding-inline-start: 1.35rem;
    color: var(--ink-secondary);
  }

  .lesson-summary-rich :global(li) {
    margin-block: 0.25rem;
  }

  .lesson-summary-rich :global(blockquote) {
    margin-block: 0.85rem;
    margin-inline: 0;
    padding: 0.7rem 1rem;
    border-inline-start: 3px solid var(--surface-teal);
    background-color: var(--surface-canvas);
    border-radius: 0 var(--radius-sm) var(--radius-sm) 0;
    color: var(--ink-secondary);
  }

  .lesson-summary-rich :global(code) {
    font-family: var(--font-mono);
    font-size: 0.85em;
    background-color: var(--surface-parchment);
    color: var(--surface-teal);
    padding: 0.12rem 0.38rem;
    border-radius: var(--radius-sm);
  }

  .lesson-summary-rich :global(pre) {
    margin-block: 0.85rem;
    padding: 0.9rem 1rem;
    border-radius: var(--radius-md);
    background-color: var(--surface-teal-deep);
    color: var(--ink-on-teal);
    font-family: var(--font-mono);
    font-size: 0.82rem;
    line-height: 1.6;
    overflow-x: auto;
  }

  .lesson-summary-rich :global(pre code) {
    background: transparent;
    color: inherit;
    padding: 0;
  }

  .lesson-summary-rich :global(a) {
    color: var(--accent-terracotta);
    font-weight: 600;
    text-decoration: underline;
    text-underline-offset: 3px;
  }

  .lesson-summary-rich :global(a:hover) {
    color: var(--accent-terracotta-hover);
  }

  .lesson-summary-rich :global(hr) {
    border: 0;
    border-block-start: 1px solid var(--border-hairline);
    margin-block: 1rem;
  }

  .lesson-summary-rich :global(figure) {
    margin: 0.85rem 0;
    overflow-x: auto;
  }

  .lesson-summary-rich :global(table) {
    width: 100%;
    border-collapse: collapse;
    font-size: var(--text-xs);
    margin-block: 0.75rem;
  }

  .lesson-summary-rich :global(th),
  .lesson-summary-rich :global(td) {
    border: 1px solid var(--border-strong);
    padding: 0.5rem 0.65rem;
    text-align: left;
    vertical-align: top;
  }

  .lesson-summary-rich :global(th) {
    background-color: var(--surface-parchment);
    color: var(--ink-primary);
    font-weight: 700;
  }

  .curriculum-sidebar {
    background-color: var(--surface-paper);
    border: 1px solid var(--border-hairline);
    border-radius: var(--radius-lg);
    overflow: hidden;
    position: sticky;
    inset-block-start: calc(var(--header-height) + 1.25rem);
  }

  .progress-panel {
    padding: 1.15rem 1.25rem;
    background-color: var(--surface-parchment);
    border-block-end: 1px solid var(--border-hairline);
  }

  .progress-top {
    display: flex;
    align-items: center;
    justify-content: space-between;
    font-size: var(--text-sm);
    margin-block-end: 0.5rem;
  }

  .progress-label {
    font-weight: 700;
  }

  .progress-track {
    height: 8px;
    border-radius: 99px;
    background-color: var(--border-hairline);
    overflow: hidden;
  }

  .progress-fill {
    height: 100%;
    background-color: var(--status-verified);
    transition: width var(--dur-med) var(--ease-editorial);
  }

  .progress-sub {
    font-size: var(--text-xs);
    color: var(--ink-secondary);
    margin-block-start: 0.45rem;
  }

  .modules-scroll {
    max-height: 68dvh;
    overflow-y: auto;
  }

  .sidebar-module {
    border-block-end: 1px solid var(--border-hairline);
  }

  .sidebar-module:last-child {
    border-block-end: 0;
  }

  .sidebar-module-title {
    display: flex;
    align-items: center;
    gap: 0.55rem;
    padding: 0.8rem 1.1rem;
    background-color: var(--surface-canvas);
    border-block-end: 1px solid var(--border-hairline);
    font-size: var(--text-xs);
    color: var(--accent-terracotta);
    font-weight: 700;
  }

  .sidebar-module-title h3 {
    font-family: var(--font-body);
    font-size: var(--text-xs);
    font-weight: 700;
    color: var(--ink-primary);
  }

  .sidebar-lesson-list {
    list-style: none;
    margin: 0;
    padding: 0;
  }

  .sidebar-lesson-btn {
    width: 100%;
    text-align: left;
    display: flex;
    align-items: flex-start;
    gap: 0.65rem;
    padding: 0.85rem 1.1rem;
    border: 0;
    border-block-end: 1px solid var(--border-hairline);
    background-color: transparent;
    color: var(--ink-primary);
    font: inherit;
    cursor: pointer;
    transition: background-color var(--dur-fast) var(--ease-editorial);
  }

  .sidebar-lesson-list li:last-child .sidebar-lesson-btn {
    border-block-end: 0;
  }

  .sidebar-lesson-btn:hover {
    background-color: var(--surface-canvas);
  }

  .sidebar-lesson-btn--active {
    background-color: var(--surface-teal-soft);
    box-shadow: inset 3px 0 0 var(--surface-teal);
  }

  .sidebar-lesson-icon {
    color: var(--ink-secondary);
    margin-block-start: 0.1rem;
    flex-shrink: 0;
  }

  .sidebar-lesson-icon.is-done {
    color: var(--status-verified);
  }

  .sidebar-lesson-text {
    display: flex;
    flex-direction: column;
    gap: 0.2rem;
  }

  .sidebar-lesson-name {
    font-size: var(--text-sm);
    font-weight: 600;
    line-height: 1.35;
  }

  .sidebar-lesson-meta {
    font-size: 0.72rem;
    color: var(--ink-secondary);
  }

  @media (max-width: 1024px) {
    .classroom-layout {
      grid-template-columns: 1fr;
    }

    .curriculum-sidebar {
      position: static;
    }

    .modules-scroll {
      max-height: none;
    }
  }
</style>
