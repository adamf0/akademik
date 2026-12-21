<script lang="ts">
  import Icon from '@/components/icons/Icon.svelte';
  import {
    PLATFORM_FEE_PERCENT,
    PRICING_TYPES,
    type PricingType,
  } from '@/shared/constants/platform';
  import {
    formatDurationSeconds,
    formatRupiah,
  } from '@/shared/utils/formatters';
  import type { CourseSummary } from '@/modules/course/domain/Course';

  interface Props {
    initialCourses: CourseSummary[];
    initialPricing?: string;
    initialSearch?: string;
    compact?: boolean;
  }

  let {
    initialCourses,
    initialPricing = 'ALL',
    initialSearch = '',
    compact = false,
  }: Props = $props();

  let courses = $state<CourseSummary[]>(initialCourses);
  let selectedPricing = $state<string>(initialPricing || 'ALL');
  let searchQuery = $state<string>(initialSearch || '');
  let loading = $state(false);
  let errorMessage = $state('');

  const pricingTabs: Array<{ value: string; label: string }> = [
    { value: 'ALL', label: 'Semua' },
    { value: PRICING_TYPES.FREE, label: 'Gratis' },
    { value: PRICING_TYPES.PAID, label: 'Berbayar' },
  ];

  function isTabActive(tabValue: string): boolean {
    return selectedPricing === tabValue;
  }

  async function fetchFilteredCourses() {
    loading = true;
    errorMessage = '';
    try {
      const params = new URLSearchParams();
      if (searchQuery.trim()) params.set('q', searchQuery.trim());
      if (selectedPricing !== 'ALL') params.set('pricing', selectedPricing);

      const response = await fetch(`/api/courses?${params.toString()}`);
      const data = await response.json();
      if (!response.ok) {
        throw new Error(data.error || 'Gagal memuat katalog pelatihan.');
      }
      courses = data.courses;
    } catch (err) {
      errorMessage =
        err instanceof Error ? err.message : 'Gagal memuat katalog pelatihan.';
    } finally {
      loading = false;
    }
  }

  function handlePricingSelect(value: string) {
    selectedPricing = value;
    fetchFilteredCourses();
  }

  function handleResetFilters() {
    searchQuery = '';
    selectedPricing = 'ALL';
    fetchFilteredCourses();
  }
</script>

<div class="catalog-shell">
  {#if !compact}
    <search class="filter-bar">
      <form
        class="filter-form"
        onsubmit={(e) => {
          e.preventDefault();
          fetchFilteredCourses();
        }}
      >
        <div class="search-wrap">
          <label for="catalog-search" class="visually-hidden">Cari judul pelatihan atau pengajar</label>
          <span class="search-icon">
            <Icon name="search-lens" size={18} />
          </span>
          <input
            id="catalog-search"
            name="q"
            type="search"
            class="input search-input"
            placeholder="Cari judul pelatihan, topik, atau nama pengajar..."
            bind:value={searchQuery}
          />
        </div>

        <button type="submit" class="btn btn-primary">Cari</button>
      </form>
    </search>
  {/if}

  <div class="pricing-tabs" role="group" aria-label="Filter model harga pelatihan">
    {#each pricingTabs as tab}
      {@const active = isTabActive(tab.value)}
      <button
        type="button"
        class="tab-btn"
        class:tab-btn--active={active}
        aria-pressed={active}
        onclick={() => handlePricingSelect(tab.value)}
      >
        {tab.label}
      </button>
    {/each}
  </div>

  {#if errorMessage}
    <div class="alert alert-error" role="alert">
      <strong>Gagal memuat data:</strong> {errorMessage}
      <button type="button" class="btn btn-secondary btn-sm retry-btn" onclick={fetchFilteredCourses}>
        Coba Lagi
      </button>
    </div>
  {:else if loading}
    <div class="state-box" role="status" aria-live="polite">
      <p>Memuat daftar pelatihan yang sesuai...</p>
    </div>
  {:else if courses.length === 0}
    <div class="state-box">
      <h3>Belum ada pelatihan yang cocok dengan filter ini</h3>
      <p>Coba ubah kata kunci pencarian atau tampilkan semua model harga pelatihan.</p>
      <button type="button" class="btn btn-primary" onclick={handleResetFilters}>
        Tampilkan Semua Pelatihan
      </button>
    </div>
  {:else}
    <div class="course-grid">
      {#each courses as course, index (course.id)}
        <article class="course-card">
          <a href={`/pelatihan/${course.slug}`} class="card-media">
            <img
              src={course.thumbnailUrl}
              alt={`Ilustrasi pelatihan ${course.title}`}
              fetchpriority={index === 0 ? 'high' : undefined}
              decoding="async"
              width="640"
              height="400"
            />
            <span
              class={`media-badge ${
                course.pricingType === PRICING_TYPES.FREE
                  ? 'media-badge--free'
                  : 'media-badge--paid'
              }`}
            >
              {#if course.pricingType === PRICING_TYPES.FREE}
                <Icon name="unlock-preview" size={14} />
                Gratis
              {:else}
                <Icon name="lock-closed" size={14} />
                Berbayar
              {/if}
            </span>
          </a>

          <div class="card-body">
            <div class="card-meta-top">
              <span class="level-label mono">{course.levelLabel}</span>
              {#if course.pricingType === PRICING_TYPES.PAID && course.freePreviewCount > 0}
                <span class="preview-chip mono">
                  {course.freePreviewCount} Preview Gratis
                </span>
              {/if}
            </div>

            <h3 class="card-title">
              <a href={`/pelatihan/${course.slug}`}>{course.title}</a>
            </h3>

            <p class="card-subtitle">{course.subtitle}</p>

            <div class="card-facts">
              <span>
                <Icon name="layers-module" size={15} />
                {course.moduleCount} modul · {course.lessonCount} video
              </span>
              <span class="mono">
                <Icon name="clock-dial" size={15} />
                {formatDurationSeconds(course.totalDurationSeconds)}
              </span>
            </div>

            <div class="card-creator">
              <span class="creator-name">{course.creatorName}</span>
            </div>

            <div class="card-footer">
              <div class="price-block">
                <span class="price-caption">Investasi</span>
                <span class="price-value mono" class:price-value--free={course.pricingType === PRICING_TYPES.FREE}>
                  {formatRupiah(course.priceIdr)}
                </span>
                {#if course.pricingType === PRICING_TYPES.PAID}
                  <span class="price-fee-note">+ biaya aplikasi {PLATFORM_FEE_PERCENT}%</span>
                {/if}
              </div>

              <a
                href={`/pelatihan/${course.slug}`}
                class={`btn btn-sm card-cta-btn ${
                  course.pricingType === PRICING_TYPES.FREE ? 'btn-accent' : 'btn-primary'
                }`}
              >
                <span>
                  {course.pricingType === PRICING_TYPES.FREE ? 'Mulai Gratis' : 'Lihat Kurikulum'}
                </span>
                <Icon name="arrow-right" size={14} />
              </a>
            </div>
          </div>
        </article>
      {/each}
    </div>
  {/if}
</div>

<style>
  .catalog-shell {
    display: flex;
    flex-direction: column;
    gap: 1.5rem;
  }

  .filter-form {
    display: grid;
    grid-template-columns: 1fr auto;
    gap: 0.75rem;
    padding: 0.85rem;
    background-color: var(--surface-paper);
    border: 1px solid var(--border-strong);
    border-radius: var(--radius-lg);
    box-shadow: 0 8px 20px -16px rgba(7, 26, 27, 0.25);
  }

  .search-wrap {
    position: relative;
  }

  .search-icon {
    position: absolute;
    inset-inline-start: 0.85rem;
    inset-block-start: 50%;
    transform: translateY(-50%);
    color: var(--ink-secondary);
    pointer-events: none;
  }

  .search-input {
    padding-inline-start: 2.65rem;
  }

  .pricing-tabs {
    display: inline-flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 0.25rem;
    width: fit-content;
    max-width: 100%;
    padding: 0.25rem;
    background-color: var(--surface-parchment);
    border: 1px solid var(--border-hairline);
    border-radius: var(--radius-md);
  }

  .tab-btn {
    min-height: 44px;
    padding: 0.45rem 1.2rem;
    border-radius: var(--radius-sm);
    border: 0;
    background-color: transparent;
    color: var(--ink-secondary);
    font: inherit;
    font-size: var(--text-sm);
    font-weight: 600;
    cursor: pointer;
    transition:
      background-color var(--dur-fast) var(--ease-editorial),
      color var(--dur-fast) var(--ease-editorial);
  }

  .tab-btn:hover {
    background-color: rgba(15, 61, 62, 0.08);
    color: var(--ink-primary);
  }

  .tab-btn--active {
    background-color: var(--surface-teal);
    color: var(--ink-on-teal);
    box-shadow: 0 2px 6px -2px rgba(9, 42, 43, 0.25);
  }

  .tab-btn--active:hover {
    background-color: var(--surface-teal-deep);
    color: var(--ink-on-teal);
  }

  .course-grid {
    display: grid;
    grid-template-columns: repeat(3, minmax(0, 1fr));
    gap: 1.5rem;
  }

  .course-card {
    display: flex;
    flex-direction: column;
    background-color: var(--surface-paper);
    border: 1px solid var(--border-hairline);
    border-radius: var(--radius-lg);
    overflow: hidden;
    transition: transform var(--dur-med) var(--ease-editorial), box-shadow var(--dur-med) var(--ease-editorial), border-color var(--dur-med) var(--ease-editorial);
  }

  .course-card:hover {
    transform: translateY(-3px);
    box-shadow: var(--shadow-card);
    border-color: var(--border-strong);
  }

  .card-media {
    position: relative;
    aspect-ratio: 16 / 10;
    overflow: hidden;
    background-color: var(--surface-parchment);
    border-block-end: 1px solid var(--border-hairline);
  }

  .card-media img {
    width: 100%;
    height: 100%;
    object-fit: cover;
  }

  .media-badge {
    position: absolute;
    inset-block-start: 0.75rem;
    inset-inline-start: 0.75rem;
    display: inline-flex;
    align-items: center;
    gap: 0.35rem;
    padding: 0.3rem 0.65rem;
    border-radius: 999px;
    font-size: 0.72rem;
    font-weight: 700;
    letter-spacing: 0.02em;
    box-shadow: 0 6px 14px -8px rgba(7, 26, 27, 0.55);
  }

  .media-badge--free {
    background-color: #145b43;
    color: #fdfbf7;
  }

  .media-badge--paid {
    background-color: #071a1b;
    color: #f0c36d;
  }

  .preview-chip {
    display: inline-flex;
    align-items: center;
    padding: 0.14rem 0.5rem;
    border-radius: var(--radius-sm);
    background-color: var(--surface-teal-soft);
    color: var(--surface-teal);
    font-size: 0.68rem;
    font-weight: 600;
  }

  .card-cta-btn {
    padding-inline: 1rem;
  }

  .card-body {
    padding: 1.25rem;
    display: flex;
    flex-direction: column;
    flex: 1;
    gap: 0.75rem;
  }

  .card-meta-top {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 0.5rem;
    font-size: var(--text-xs);
  }

  .level-label {
    color: var(--accent-terracotta);
    font-weight: 600;
  }

  .card-title {
    font-size: var(--text-h3);
    line-height: 1.28;
  }

  .card-title a:hover {
    color: var(--surface-teal);
    text-decoration: underline;
    text-underline-offset: 4px;
  }

  .card-subtitle {
    font-size: var(--text-sm);
    color: var(--ink-secondary);
    line-height: 1.55;
  }

  .card-facts {
    display: flex;
    flex-wrap: wrap;
    gap: 0.85rem;
    font-size: var(--text-xs);
    color: var(--ink-secondary);
  }

  .card-facts span {
    display: inline-flex;
    align-items: center;
    gap: 0.35rem;
  }

  .preview-note {
    display: flex;
    align-items: flex-start;
    gap: 0.45rem;
    padding: 0.55rem 0.75rem;
    background-color: var(--status-pending-bg);
    border: 1px solid #ebd0ac;
    border-radius: var(--radius-sm);
    font-size: var(--text-xs);
    font-weight: 600;
    color: var(--status-pending);
  }

  .card-creator {
    display: flex;
    flex-direction: column;
    gap: 0.15rem;
    padding-block-start: 0.65rem;
    border-block-start: 1px solid var(--border-hairline);
    font-size: var(--text-xs);
    margin-block-start: auto;
  }

  .creator-name {
    font-weight: 700;
    color: var(--ink-primary);
  }

  .card-footer {
    display: flex;
    align-items: flex-end;
    justify-content: space-between;
    gap: 0.75rem;
    padding-block-start: 0.65rem;
    border-block-start: 1px solid var(--border-hairline);
  }

  .price-block {
    display: flex;
    flex-direction: column;
  }

  .price-caption {
    font-size: 0.7rem;
    text-transform: uppercase;
    letter-spacing: 0.05em;
    color: var(--ink-secondary);
  }

  .price-value {
    font-size: 1.15rem;
    font-weight: 700;
    color: var(--ink-primary);
  }

  .price-value--free {
    color: var(--status-verified);
  }

  .price-fee-note {
    font-size: 0.7rem;
    color: var(--ink-secondary);
    line-height: 1.3;
  }

  .state-box {
    padding: 2.5rem 1.5rem;
    background-color: var(--surface-paper);
    border: 1px dashed var(--border-strong);
    border-radius: var(--radius-lg);
    text-align: center;
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 0.75rem;
  }

  .state-box p {
    color: var(--ink-secondary);
    max-width: 46ch;
  }

  .retry-btn {
    margin-inline-start: 0.75rem;
  }

  @media (max-width: 1024px) {
    .course-grid {
      grid-template-columns: repeat(2, minmax(0, 1fr));
    }
  }

  @media (max-width: 680px) {
    .filter-form {
      grid-template-columns: 1fr;
    }

    .course-grid {
      grid-template-columns: 1fr;
    }
  }
</style>
