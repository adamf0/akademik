<script lang="ts">
  import { onMount } from 'svelte';
  import Icon from '@/components/icons/Icon.svelte';
  import type { CourseSummary } from '@/modules/course/domain/Course';
  import { PRICING_TYPES } from '@/shared/constants/platform';
  import {
    formatDurationSeconds,
    formatRupiah,
  } from '@/shared/utils/formatters';

  interface Props {
    courses: CourseSummary[];
  }

  let { courses }: Props = $props();

  type FilterMode = 'ALL' | 'FREE' | 'PAID';
  let filterMode = $state<FilterMode>('ALL');
  let selectedId = $state<number>(0);
  let hoveredId = $state<number | null>(null);
  let sectionEl = $state<HTMLElement | null>(null);

  onMount(() => {
    if (!sectionEl) return;
    const supportsScrollDriven =
      typeof CSS !== 'undefined' &&
      CSS.supports('(animation-timeline: view()) and (animation-range: entry)');
    const allowsMotion = window.matchMedia(
      '(prefers-reduced-motion: no-preference)'
    ).matches;

    if (supportsScrollDriven || !allowsMotion || !('IntersectionObserver' in window)) {
      return;
    }

    const targets = Array.from(
      sectionEl.querySelectorAll<HTMLElement>('[data-spotlight-reveal]')
    );
    for (const el of targets) {
      el.dataset.revealFallback = 'pending';
    }

    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (!entry.isIntersecting) continue;
          (entry.target as HTMLElement).dataset.revealFallback = 'visible';
          observer.unobserve(entry.target);
        }
      },
      { threshold: 0.25, rootMargin: '0px 0px -24% 0px' }
    );

    for (const el of targets) {
      observer.observe(el);
    }

    return () => observer.disconnect();
  });

  const filteredCourses = $derived.by(() => {
    if (filterMode === 'FREE') {
      return courses.filter((c) => c.pricingType === PRICING_TYPES.FREE);
    }
    if (filterMode === 'PAID') {
      return courses.filter((c) => c.pricingType === PRICING_TYPES.PAID);
    }
    return courses;
  });

  const activeIndex = $derived.by(() => {
    if (filteredCourses.length === 0) return -1;
    const idx = filteredCourses.findIndex((c) => c.id === selectedId);
    return idx >= 0 ? idx : 0;
  });

  const activeCourse = $derived(
    activeIndex >= 0 ? filteredCourses[activeIndex] : null
  );

  function selectFilter(next: FilterMode) {
    filterMode = next;
    const list =
      next === 'FREE'
        ? courses.filter((c) => c.pricingType === PRICING_TYPES.FREE)
        : next === 'PAID'
          ? courses.filter((c) => c.pricingType === PRICING_TYPES.PAID)
          : courses;
    if (list.length > 0 && !list.some((c) => c.id === selectedId)) {
      selectedId = list[0].id;
    }
  }

  function stepCourse(delta: number) {
    if (filteredCourses.length <= 1) return;
    const nextIdx =
      (activeIndex + delta + filteredCourses.length) % filteredCourses.length;
    selectedId = filteredCourses[nextIdx].id;
  }

  function pricingDescriptor(course: CourseSummary): string {
    if (course.pricingType === PRICING_TYPES.FREE) {
      return 'Gratis penuh · Sertifikat resmi';
    }
    if (course.freePreviewCount > 0) {
      return `Berbayar · ${course.freePreviewCount} materi preview gratis`;
    }
    return 'Berbayar penuh · Transfer rekening Creator';
  }
</script>

<section class="spotlight-band surface-dark" id="katalog" bind:this={sectionEl}>
  <div class="spotlight-head-wrap">
    <div class="container-wide spotlight-head">
      <div class="spotlight-title-col" data-spotlight-reveal="slide-right">
        <p class="mono band-kicker">01 / KATALOG TERKURASI</p>
        <h2>
          Kurikulum <span class="gold-accent">video terkurasi</span> untuk semua
          <span class="gold-accent">kalangan</span>
        </h2>
      </div>

      <div class="spotlight-meta-col">
        <p class="spotlight-lead" data-spotlight-reveal="slide-down">
          Pilih pelatihan gratis penuh, coba materi pratinjau gratis lebih dulu, atau ikuti kurikulum mendalam dengan transfer langsung ke rekening resmi Creator.
        </p>

        <div class="spotlight-controls-row" data-spotlight-reveal="fade-in">
          <div class="dark-filter-group" role="tablist" aria-label="Filter tipe pelatihan">
            <button
              type="button"
              role="tab"
              aria-selected={filterMode === 'ALL'}
              class="dark-filter-tab"
              class:dark-filter-tab--active={filterMode === 'ALL'}
              onclick={() => selectFilter('ALL')}
            >
              Semua ({courses.length})
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={filterMode === 'FREE'}
              class="dark-filter-tab"
              class:dark-filter-tab--active={filterMode === 'FREE'}
              onclick={() => selectFilter('FREE')}
            >
              Gratis
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={filterMode === 'PAID'}
              class="dark-filter-tab"
              class:dark-filter-tab--active={filterMode === 'PAID'}
              onclick={() => selectFilter('PAID')}
            >
              Berbayar
            </button>
          </div>

          <!-- <a href="/pelatihan" class="ivory-pill-cta">
            <span>Lihat semua ({courses.length})</span>
            <span class="pill-arrow-circle" aria-hidden="true">
              <Icon name="arrow-right" size={14} />
            </span>
          </a> -->
        </div>
      </div>
    </div>
  </div>

  {#if activeCourse}
    <div class="spotlight-split" data-spotlight-reveal="fade-in">
      <!-- Left 50%: Active Course Cinematic Spotlight -->
      <div class="spotlight-stage">
        <img
          src={activeCourse.thumbnailUrl}
          alt={`Sampul pelatihan ${activeCourse.title}`}
          class="spotlight-stage-img"
          width="1200"
          height="675"
          loading="lazy"
          decoding="async"
        />
        <div class="spotlight-scrim" aria-hidden="true"></div>

        <div class="spotlight-stage-top">
          <span class="stage-counter mono">
            {activeIndex + 1}/{filteredCourses.length}
          </span>
          <span class="stage-level-tag mono">{activeCourse.levelLabel}</span>
        </div>

        {#if filteredCourses.length > 1}
          <div class="stage-nav-arrows">
            <button
              type="button"
              class="stage-circle-btn"
              aria-label="Pelatihan sebelumnya"
              onclick={() => stepCourse(-1)}
            >
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="square" aria-hidden="true">
                <path d="M15 6l-6 6 6 6" />
              </svg>
            </button>
            <button
              type="button"
              class="stage-circle-btn"
              aria-label="Pelatihan berikutnya"
              onclick={() => stepCourse(1)}
            >
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="square" aria-hidden="true">
                <path d="M9 6l6 6-6 6" />
              </svg>
            </button>
          </div>
        {/if}

        <div class="spotlight-stage-bottom">
          <div class="stage-title-price">
            <div>
              <p class="stage-creator">{activeCourse.creatorName}</p>
              <h3 class="stage-course-title">{activeCourse.title}</h3>
            </div>
            <div class="stage-price-block">
              <span class="stage-price-kicker">
                {activeCourse.pricingType === PRICING_TYPES.FREE ? 'Akses' : 'Biaya'}
              </span>
              <strong class="mono stage-price-val">
                {activeCourse.pricingType === PRICING_TYPES.FREE
                  ? 'Gratis'
                  : formatRupiah(activeCourse.priceIdr)}
              </strong>
            </div>
          </div>

          <div class="stage-telemetry-row">
            <dl class="stage-specs">
              <div>
                <dt>Kurikulum</dt>
                <dd class="mono">{activeCourse.moduleCount} modul</dd>
              </div>
              <div>
                <dt>Materi Video</dt>
                <dd class="mono">{activeCourse.lessonCount} video</dd>
              </div>
              <div>
                <dt>Total Durasi</dt>
                <dd class="mono">{formatDurationSeconds(activeCourse.totalDurationSeconds)}</dd>
              </div>
            </dl>

            <a href={`/pelatihan/${activeCourse.slug}`} class="stage-detail-link">
              <span>Buka kurikulum</span>
              <Icon name="arrow-right" size={15} />
            </a>
          </div>
        </div>
      </div>

      <!-- Right 50%: Interactive Course Directory with Floating Tilted Preview -->
      <div class="spotlight-directory">
        <ul class="directory-list">
          {#each filteredCourses as course, index (course.id)}
            {@const isActive = course.id === activeCourse.id}
            {@const isHovered = hoveredId === course.id && !isActive}
            <li
              class="directory-item"
              class:directory-item--active={isActive}
              onpointerenter={() => (hoveredId = course.id)}
              onpointerleave={() => {
                if (hoveredId === course.id) hoveredId = null;
              }}
            >
              <button
                type="button"
                class="directory-select-btn"
                aria-pressed={isActive}
                onclick={() => (selectedId = course.id)}
              >
                <span class="directory-index mono">
                  {String(index + 1).padStart(2, '0')}
                </span>
                <span class="directory-text">
                  <strong class="directory-title">{course.title}</strong>
                  <span class="directory-sub">
                    {course.creatorName} · {pricingDescriptor(course)}
                  </span>
                </span>
              </button>

              {#if !isActive}
                <div
                  class="floating-thumb-card"
                  class:floating-thumb-card--visible={isHovered}
                  aria-hidden="true"
                >
                  <img
                    src={course.thumbnailUrl}
                    alt=""
                    width="156"
                    height="98"
                  />
                </div>
              {/if}

              <a
                href={`/pelatihan/${course.slug}`}
                class="directory-go-link"
                aria-label={`Buka halaman pelatihan ${course.title}`}
              >
                <Icon name="arrow-right" size={14} />
              </a>
            </li>
          {/each}
        </ul>

        <a href="/pelatihan" class="directory-footer-link">
          <div>
            <span class="mono directory-footer-kicker">KATALOG LENGKAP</span>
            <strong>Telusuri seluruh pelatihan, silabus, dan filter pencarian</strong>
          </div>
          <span class="directory-footer-circle" aria-hidden="true">
            <Icon name="arrow-right" size={15} />
          </span>
        </a>
      </div>
    </div>
  {:else}
    <div class="container-wide empty-dark-state">
      <p>Belum ada pelatihan yang cocok dengan filter ini.</p>
      <button type="button" class="ivory-pill-cta" onclick={() => selectFilter('ALL')}>
        Tampilkan semua pelatihan
      </button>
    </div>
  {/if}
</section>

<style>
  .spotlight-band {
    background-color: #071a1b;
    color: #f7f4ee;
    overflow-x: clip;
  }

  @keyframes spotlight-slide-right {
    from {
      opacity: 0;
      transform: translate3d(-48px, 0, 0);
    }
    to {
      opacity: 1;
      transform: translate3d(0, 0, 0);
    }
  }

  @keyframes spotlight-slide-down {
    from {
      opacity: 0;
      transform: translate3d(0, -32px, 0);
    }
    to {
      opacity: 1;
      transform: translate3d(0, 0, 0);
    }
  }

  @keyframes spotlight-fade-in {
    from {
      opacity: 0;
    }
    to {
      opacity: 1;
    }
  }

  @media (prefers-reduced-motion: no-preference) {
    @supports ((animation-timeline: view()) and (animation-range: entry)) {
      .spotlight-title-col {
        animation: spotlight-slide-right auto cubic-bezier(0.22, 1, 0.36, 1) both;
        animation-timeline: view();
        animation-range: cover 14% cover 48%;
        will-change: transform, opacity;
      }

      .spotlight-lead {
        animation: spotlight-slide-down auto cubic-bezier(0.22, 1, 0.36, 1) both;
        animation-timeline: view();
        animation-range: cover 16% cover 50%;
        will-change: transform, opacity;
      }

      .spotlight-controls-row {
        animation: spotlight-fade-in auto ease-out both;
        animation-timeline: view();
        animation-range: cover 18% cover 50%;
        will-change: opacity;
      }

      .spotlight-split {
        animation: spotlight-fade-in auto ease-out both;
        animation-timeline: view();
        animation-range: cover 10% cover 31%;
        will-change: opacity;
      }
    }

    /* Fallback transitions for browsers without native CSS scroll-driven animations */
    .spotlight-band :global([data-reveal-fallback='pending']) {
      opacity: 0;
      transition:
        opacity 850ms cubic-bezier(0.22, 1, 0.36, 1),
        transform 850ms cubic-bezier(0.22, 1, 0.36, 1);
    }

    .spotlight-band :global([data-spotlight-reveal='slide-right'][data-reveal-fallback='pending']) {
      transform: translate3d(-48px, 0, 0);
    }

    .spotlight-band :global([data-spotlight-reveal='slide-down'][data-reveal-fallback='pending']) {
      transform: translate3d(0, -32px, 0);
    }

    .spotlight-band :global([data-spotlight-reveal='fade-in'][data-reveal-fallback='pending']) {
      transition-delay: 140ms;
    }

    .spotlight-band :global([data-reveal-fallback='visible']) {
      opacity: 1;
      transform: translate3d(0, 0, 0);
      transition:
        opacity 850ms cubic-bezier(0.22, 1, 0.36, 1),
        transform 850ms cubic-bezier(0.22, 1, 0.36, 1);
    }
  }

  .container-wide {
    width: 100%;
    max-width: 1320px;
    margin-inline: auto;
    padding-inline: clamp(1.25rem, 3.5vw, 2.75rem);
  }

  .spotlight-head-wrap {
    padding-block: clamp(3.25rem, 6vw, 5.25rem) clamp(2.25rem, 4vw, 3.25rem);
  }

  .spotlight-head {
    display: grid;
    grid-template-columns: minmax(0, 1.05fr) minmax(0, 0.95fr);
    gap: clamp(1.75rem, 4vw, 3.5rem);
    align-items: end;
  }

  .band-kicker {
    font-size: var(--text-xs);
    letter-spacing: 0.1em;
    color: #e4ac4b;
    margin-block-end: 0.85rem;
  }

  .spotlight-title-col h2 {
    font-family: var(--font-display);
    font-size: clamp(2rem, 3.5vw, 3.1rem);
    line-height: 1.08;
    letter-spacing: -0.028em;
    color: #f7f4ee;
    max-width: 18ch;
  }

  .gold-accent {
    color: #e4ac4b;
  }

  .spotlight-lead {
    color: #b9cfcb;
    font-size: 0.98rem;
    line-height: 1.65;
    max-width: 52ch;
    margin-block-end: 1.4rem;
  }

  .spotlight-controls-row {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    gap: 0.9rem;
  }

  .dark-filter-group {
    display: inline-flex;
    align-items: center;
    border: 1px solid rgba(247, 244, 238, 0.16);
    border-radius: 999px;
    padding: 0.2rem;
    background-color: #0b2425;
  }

  .dark-filter-tab {
    min-height: 38px;
    padding: 0.35rem 0.95rem;
    border: 0;
    border-radius: 999px;
    background: transparent;
    color: #b9cfcb;
    font: inherit;
    font-size: var(--text-xs);
    font-weight: 600;
    cursor: pointer;
    transition:
      background-color var(--dur-fast) var(--ease-editorial),
      color var(--dur-fast) var(--ease-editorial);
  }

  .dark-filter-tab:hover {
    color: #f7f4ee;
  }

  .dark-filter-tab--active {
    background-color: #e0a43e;
    color: #071a1b;
  }

  .ivory-pill-cta {
    display: inline-flex;
    align-items: center;
    gap: 0.7rem;
    min-height: 44px;
    padding: 0.35rem 0.4rem 0.35rem 1.15rem;
    border-radius: 999px;
    border: 0;
    background-color: #f7f4ee;
    color: #071a1b;
    font: inherit;
    font-size: var(--text-sm);
    font-weight: 700;
    cursor: pointer;
    transition:
      background-color var(--dur-fast) var(--ease-editorial),
      transform var(--dur-fast) var(--ease-editorial);
  }

  .ivory-pill-cta:hover {
    background-color: #e0a43e;
    transform: translateY(-1px);
  }

  .pill-arrow-circle {
    width: 34px;
    height: 34px;
    border-radius: 999px;
    background-color: #071a1b;
    color: #f7f4ee;
    display: inline-flex;
    align-items: center;
    justify-content: center;
  }

  /* Edge-to-Edge 50/50 Interactive Split Showcase */
  .spotlight-split {
    display: grid;
    grid-template-columns: minmax(0, 1.04fr) minmax(0, 0.96fr);
    border-block-start: 1px solid rgba(247, 244, 238, 0.12);
    border-block-end: 1px solid rgba(247, 244, 238, 0.12);
    min-height: 540px;
  }

  .spotlight-stage {
    position: relative;
    overflow: hidden;
    background-color: #0b2425;
    display: flex;
    flex-direction: column;
    justify-content: space-between;
    min-height: 540px;
  }

  .spotlight-stage-img {
    position: absolute;
    inset: 0;
    width: 100%;
    height: 100%;
    object-fit: cover;
    transition: transform 420ms var(--ease-editorial);
  }

  .spotlight-stage:hover .spotlight-stage-img {
    transform: scale(1.025);
  }

  .spotlight-scrim {
    position: absolute;
    inset: 0;
    background: linear-gradient(
      180deg,
      rgba(7, 26, 27, 0.42) 0%,
      rgba(7, 26, 27, 0.12) 38%,
      rgba(7, 26, 27, 0.82) 74%,
      rgba(7, 26, 27, 0.96) 100%
    );
    pointer-events: none;
  }

  .spotlight-stage-top {
    position: relative;
    z-index: 2;
    display: flex;
    align-items: center;
    justify-content: space-between;
    padding: 1.35rem 1.65rem;
  }

  .stage-counter,
  .stage-level-tag {
    display: inline-flex;
    align-items: center;
    padding: 0.3rem 0.65rem;
    border-radius: 4px;
    background-color: rgba(7, 26, 27, 0.78);
    border: 1px solid rgba(247, 244, 238, 0.22);
    color: #f7f4ee;
    font-size: var(--text-xs);
    font-weight: 600;
  }

  .stage-nav-arrows {
    position: relative;
    z-index: 2;
    display: flex;
    align-items: center;
    justify-content: space-between;
    padding-inline: 1.25rem;
    pointer-events: none;
  }

  .stage-circle-btn {
    pointer-events: auto;
    width: 44px;
    height: 44px;
    border-radius: 999px;
    border: 1px solid rgba(247, 244, 238, 0.35);
    background-color: rgba(247, 244, 238, 0.92);
    color: #071a1b;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    cursor: pointer;
    transition:
      background-color var(--dur-fast) var(--ease-editorial),
      transform var(--dur-fast) var(--ease-editorial);
  }

  .stage-circle-btn:hover {
    background-color: #e0a43e;
    border-color: #e0a43e;
    transform: scale(1.06);
  }

  .spotlight-stage-bottom {
    position: relative;
    z-index: 2;
    padding: 1.5rem 1.75rem 1.65rem;
  }

  .stage-title-price {
    display: flex;
    align-items: flex-end;
    justify-content: space-between;
    gap: 1.25rem;
    padding-block-end: 1.15rem;
    border-block-end: 1px solid rgba(247, 244, 238, 0.2);
  }

  .stage-creator {
    font-size: var(--text-xs);
    color: #e4ac4b;
    font-weight: 600;
    margin-block-end: 0.3rem;
  }

  .stage-course-title {
    font-family: var(--font-display);
    font-size: clamp(1.35rem, 2.1vw, 1.85rem);
    line-height: 1.18;
    color: #f7f4ee;
    max-width: 28ch;
  }

  .stage-price-block {
    text-align: right;
    flex-shrink: 0;
  }

  .stage-price-kicker {
    display: block;
    font-size: 0.72rem;
    text-transform: uppercase;
    letter-spacing: 0.08em;
    color: #b9cfcb;
  }

  .stage-price-val {
    font-size: clamp(1.25rem, 1.8vw, 1.65rem);
    color: #f7f4ee;
  }

  .stage-telemetry-row {
    display: flex;
    flex-wrap: wrap;
    align-items: flex-end;
    justify-content: space-between;
    gap: 1rem;
    padding-block-start: 1rem;
  }

  .stage-specs {
    display: flex;
    flex-wrap: wrap;
    gap: 1.5rem;
    margin: 0;
  }

  .stage-specs dt {
    font-size: 0.72rem;
    color: #b9cfcb;
    margin-block-end: 0.15rem;
  }

  .stage-specs dd {
    margin: 0;
    font-size: var(--text-sm);
    font-weight: 600;
    color: #f7f4ee;
  }

  .stage-detail-link {
    display: inline-flex;
    align-items: center;
    gap: 0.5rem;
    min-height: 44px;
    padding: 0.5rem 1.15rem;
    border-radius: 999px;
    background-color: #e0a43e;
    color: #071a1b;
    font-size: var(--text-sm);
    font-weight: 700;
    transition:
      background-color var(--dur-fast) var(--ease-editorial),
      transform var(--dur-fast) var(--ease-editorial);
  }

  .stage-detail-link:hover {
    background-color: #f0c36d;
    color: #071a1b;
    transform: translateY(-1px);
  }

  /* Right 50%: Interactive Directory */
  .spotlight-directory {
    display: flex;
    flex-direction: column;
    justify-content: space-between;
    background-color: #071a1b;
    border-inline-start: 1px solid rgba(247, 244, 238, 0.12);
    min-width: 0;
  }

  .directory-list {
    list-style: none;
    margin: 0;
    padding: 0;
    display: flex;
    flex-direction: column;
    flex: 1;
  }

  .directory-item {
    position: relative;
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 1rem;
    border-block-end: 1px solid rgba(247, 244, 238, 0.1);
    transition: background-color var(--dur-fast) var(--ease-editorial);
  }

  .directory-item:hover:not(.directory-item--active) {
    background-color: #0e2c2e;
  }

  .directory-item--active {
    background-color: #e0a43e;
    color: #071a1b;
    border-block-end-color: #c88e2e;
  }

  .directory-select-btn {
    flex: 1;
    min-width: 0;
    display: flex;
    align-items: flex-start;
    gap: 1rem;
    padding: 1.45rem 1rem 1.45rem 1.75rem;
    border: 0;
    background: transparent;
    color: inherit;
    text-align: left;
    font: inherit;
    cursor: pointer;
  }

  .directory-index {
    font-size: var(--text-xs);
    font-weight: 600;
    color: #e4ac4b;
    padding-block-start: 0.2rem;
    flex-shrink: 0;
  }

  .directory-item--active .directory-index {
    color: #071a1b;
  }

  .directory-text {
    display: flex;
    flex-direction: column;
    gap: 0.25rem;
    min-width: 0;
  }

  .directory-title {
    font-family: var(--font-display);
    font-size: clamp(1.08rem, 1.35vw, 1.28rem);
    font-weight: 600;
    line-height: 1.25;
    color: #f7f4ee;
  }

  .directory-item--active .directory-title {
    color: #071a1b;
  }

  .directory-sub {
    font-size: var(--text-xs);
    color: #b9cfcb;
  }

  .directory-item--active .directory-sub {
    color: #163233;
    font-weight: 500;
  }

  /* Signature TRCR Tilted Hover Thumbnail Preview */
  .floating-thumb-card {
    position: absolute;
    inset-inline-end: 4.75rem;
    inset-block-start: 50%;
    transform: translateY(-42%) rotate(1deg) scale(0.92);
    width: 156px;
    height: 98px;
    border-radius: 4px;
    overflow: hidden;
    border: 2px solid #f7f4ee;
    box-shadow: 0 18px 36px -12px rgba(0, 0, 0, 0.65);
    pointer-events: none;
    z-index: 6;
    opacity: 0;
    visibility: hidden;
    transition:
      opacity 180ms cubic-bezier(0.22, 1, 0.36, 1),
      transform 220ms cubic-bezier(0.22, 1, 0.36, 1),
      visibility 180ms;
  }

  .directory-item:hover:not(.directory-item--active) .floating-thumb-card,
  .directory-item:focus-within:not(.directory-item--active) .floating-thumb-card,
  .floating-thumb-card--visible {
    opacity: 1;
    visibility: visible;
    transform: translateY(-50%) rotate(5deg) scale(1);
  }

  .floating-thumb-card img {
    width: 100%;
    height: 100%;
    object-fit: cover;
  }

  .directory-go-link {
    width: 44px;
    height: 44px;
    margin-inline-end: 1.4rem;
    border-radius: 999px;
    border: 1px solid rgba(247, 244, 238, 0.24);
    background-color: rgba(247, 244, 238, 0.08);
    color: #f7f4ee;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    flex-shrink: 0;
    transition:
      background-color var(--dur-fast) var(--ease-editorial),
      color var(--dur-fast) var(--ease-editorial),
      transform var(--dur-fast) var(--ease-editorial);
  }

  .directory-go-link:hover {
    background-color: #f7f4ee;
    color: #071a1b;
    transform: translateX(2px);
  }

  .directory-item--active .directory-go-link {
    background-color: #f7f4ee;
    border-color: #f7f4ee;
    color: #071a1b;
  }

  .directory-footer-link {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 1rem;
    padding: 1.35rem 1.75rem;
    background-color: #0b2425;
    color: #f7f4ee;
    transition: background-color var(--dur-fast) var(--ease-editorial);
  }

  .directory-footer-link:hover {
    background-color: #113638;
  }

  .directory-footer-kicker {
    display: block;
    font-size: 0.7rem;
    letter-spacing: 0.1em;
    color: #e4ac4b;
    margin-block-end: 0.2rem;
  }

  .directory-footer-link strong {
    font-size: var(--text-sm);
    font-weight: 600;
  }

  .directory-footer-circle {
    width: 40px;
    height: 40px;
    border-radius: 999px;
    border: 1px solid rgba(247, 244, 238, 0.28);
    display: inline-flex;
    align-items: center;
    justify-content: center;
    flex-shrink: 0;
  }

  .empty-dark-state {
    padding-block: 3rem 4.5rem;
    display: flex;
    flex-direction: column;
    align-items: flex-start;
    gap: 1rem;
    color: #b9cfcb;
  }

  @media (prefers-reduced-motion: reduce) {
    .spotlight-stage-img,
    .floating-thumb-card {
      animation: none;
      transition: none;
    }
  }

  @media (max-width: 1024px) {
    .spotlight-head {
      grid-template-columns: 1fr;
    }

    .spotlight-split {
      grid-template-columns: 1fr;
    }

    .spotlight-stage {
      min-height: 440px;
    }

    .spotlight-directory {
      border-inline-start: 0;
      border-block-start: 1px solid rgba(247, 244, 238, 0.12);
    }

    .floating-thumb-card {
      display: none;
    }
  }

  @media (max-width: 600px) {
    .stage-title-price {
      flex-direction: column;
      align-items: flex-start;
    }

    .stage-price-block {
      text-align: left;
    }

    .directory-select-btn {
      padding: 1.15rem 0.75rem 1.15rem 1.25rem;
    }

    .directory-go-link {
      margin-inline-end: 1rem;
    }

    .directory-footer-link {
      padding: 1.15rem 1.25rem;
    }
  }
</style>
