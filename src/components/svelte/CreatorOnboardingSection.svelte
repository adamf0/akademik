<script lang="ts">
  import Icon from '@/components/icons/Icon.svelte';
  import { INDONESIAN_BANKS } from '@/shared/constants/platform';
  import {
    isCreatorPersonalInfoComplete,
    type PublicUser,
  } from '@/modules/auth/domain/User';
  import type { CreatorBankAccountEntity } from '@/modules/course/domain/Course';

  interface Props {
    profile: PublicUser;
    bankAccounts: CreatorBankAccountEntity[];
    onProfileUpdated: (user: PublicUser) => void;
    onBankAccountsUpdated: (accounts: CreatorBankAccountEntity[]) => void;
    onOnboardingCompleted: () => void;
  }

  let {
    profile,
    bankAccounts,
    onProfileUpdated,
    onBankAccountsUpdated,
    onOnboardingCompleted,
  }: Props = $props();

  const initialStep1Done =
    profile.profileCompleted && isCreatorPersonalInfoComplete(profile);

  let activeStep = $state<1 | 2>(initialStep1Done && bankAccounts.length === 0 ? 2 : 1);

  // Step 1: Info Pribadi
  let fullName = $state(profile.fullName);
  let phoneNumber = $state(profile.phoneNumber ?? '');
  let professionLabel = $state(profile.professionLabel ?? '');
  let institutionName = $state(profile.institutionName ?? '');
  let city = $state(profile.city ?? '');
  let bio = $state(profile.bio ?? '');
  let savingProfile = $state(false);

  // Step 2: Rekening Tujuan Transfer
  let bankName = $state<string>('');
  let accountNumber = $state('');
  let accountHolderName = $state(profile.fullName);
  let savingBank = $state(false);

  let feedbackMessage = $state('');
  let errorMessage = $state('');

  let step1HeadingEl = $state<HTMLHeadingElement | null>(null);
  let step2HeadingEl = $state<HTMLHeadingElement | null>(null);

  const step1Complete = $derived(
    profile.profileCompleted && isCreatorPersonalInfoComplete(profile)
  );
  const step2Complete = $derived(bankAccounts.length > 0);
  const completedStepsCount = $derived(
    (step1Complete ? 1 : 0) + (step2Complete ? 1 : 0)
  );

  function goToStep(step: 1 | 2) {
    activeStep = step;
    errorMessage = '';
    feedbackMessage = '';
    queueMicrotask(() => {
      if (step === 1) {
        step1HeadingEl?.focus();
      } else {
        step2HeadingEl?.focus();
      }
    });
  }

  async function submitStep1(event: SubmitEvent) {
    event.preventDefault();
    savingProfile = true;
    errorMessage = '';
    feedbackMessage = '';

    try {
      const res = await fetch('/api/auth/profile', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          fullName,
          phoneNumber,
          professionLabel,
          institutionName,
          city,
          bio,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Gagal menyimpan info pribadi Creator.');
      }

      onProfileUpdated(data.user);
      if (!accountHolderName.trim()) {
        accountHolderName = data.user.fullName;
      }

      if (bankAccounts.length === 0) {
        feedbackMessage = 'Info pribadi tersimpan. Lanjutkan mengatur rekening pencairan dana Creator.';
        activeStep = 2;
        queueMicrotask(() => {
          step2HeadingEl?.focus();
        });
      } else {
        onOnboardingCompleted();
      }
    } catch (err) {
      errorMessage =
        err instanceof Error ? err.message : 'Gagal menyimpan info pribadi.';
    } finally {
      savingProfile = false;
    }
  }

  async function submitStep2(event: SubmitEvent) {
    event.preventDefault();
    savingBank = true;
    errorMessage = '';
    feedbackMessage = '';

    try {
      const res = await fetch('/api/creator/bank-account', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          bankName,
          accountNumber,
          accountHolderName,
          isPrimary: true,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Gagal menyimpan rekening tujuan transfer.');
      }

      onBankAccountsUpdated(data.bankAccounts);
      if (step1Complete) {
        onOnboardingCompleted();
      } else {
        feedbackMessage =
          'Rekening pencairan berhasil disimpan. Lengkapi Langkah 1 (Info Pribadi) untuk menuntaskan persiapan akun Creator.';
        activeStep = 1;
        queueMicrotask(() => {
          step1HeadingEl?.focus();
        });
      }
    } catch (err) {
      errorMessage =
        err instanceof Error ? err.message : 'Gagal menyimpan rekening tujuan.';
    } finally {
      savingBank = false;
    }
  }
</script>

<section class="onboarding-card" aria-labelledby="creator-onboarding-title">
  <div class="onboarding-banner">
    <div class="onboarding-banner-copy">
      <p class="mono onboarding-kicker">Persiapan Akun Creator Baru</p>
      <h2 id="creator-onboarding-title">
        Lengkapi Info Pribadi & Rekening Pencairan Anda
      </h2>
      <p>
        Selesaikan 2 langkah singkat ini agar profil pengajar tampil profesional pada halaman pelatihan dan rekening pencairan siap menerima transfer hasil penjualan dari Admin.
      </p>
    </div>
    <div class="onboarding-progress-meta">
      <span class="mono progress-count">{completedStepsCount} / 2 tahap selesai</span>
      <progress
        class="onboarding-progress"
        value={completedStepsCount}
        max="2"
        aria-label="Progres kelengkapan akun Creator"
      ></progress>
    </div>
  </div>

  <nav aria-label="Tahap persiapan akun Creator" class="stepper-nav">
    <ol class="step-tracker">
      <li
        class="step-item"
        class:step-item--active={activeStep === 1}
        class:step-item--done={step1Complete}
        aria-current={activeStep === 1 ? 'step' : undefined}
      >
        <button type="button" class="step-btn" onclick={() => goToStep(1)}>
          <span class="step-badge mono">
            {#if step1Complete}
              <Icon name="verify-check" size={16} />
            {:else}
              1
            {/if}
          </span>
          <span class="step-copy">
            <strong>Info Pribadi</strong>
            <span>Identitas, kontak, profesi, dan bio pengajar</span>
          </span>
        </button>
      </li>

      <li
        class="step-item"
        class:step-item--active={activeStep === 2}
        class:step-item--done={step2Complete}
        aria-current={activeStep === 2 ? 'step' : undefined}
      >
        <button type="button" class="step-btn" onclick={() => goToStep(2)}>
          <span class="step-badge mono">
            {#if step2Complete}
              <Icon name="verify-check" size={16} />
            {:else}
              2
            {/if}
          </span>
          <span class="step-copy">
            <strong>Rekening Pencairan</strong>
            <span>Bank penerima pencairan dana kelas dari Admin</span>
          </span>
        </button>
      </li>
    </ol>
  </nav>

  <div class="onboarding-body">
    {#if feedbackMessage}
      <div class="alert alert-success" role="status" aria-live="polite">
        {feedbackMessage}
      </div>
    {/if}
    {#if errorMessage}
      <div class="alert alert-error" role="alert">
        {errorMessage}
      </div>
    {/if}

    {#if activeStep === 1}
      <form class="step-form" onsubmit={submitStep1} aria-labelledby="onboarding-step-1-heading">
        <div class="step-form-head">
          <h3 id="onboarding-step-1-heading" tabindex="-1" bind:this={step1HeadingEl}>
            Langkah 1: Info Pribadi Creator
          </h3>
          <p>
            Nama dan profesi Anda ditampilkan pada katalog pelatihan serta sertifikat kelulusan peserta.
          </p>
        </div>

        <div class="step-grid-2">
          <div class="field">
            <label for="ob-fullname">Nama Lengkap <span aria-hidden="true">*</span></label>
            <input
              id="ob-fullname"
              name="fullName"
              type="text"
              autocomplete="name"
              enterkeyhint="next"
              class="input"
              required
              minlength="2"
              placeholder="Nama lengkap beserta gelar bila ada"
              bind:value={fullName}
            />
          </div>

          <div class="field">
            <label for="ob-phone">Nomor WhatsApp / Telepon <span aria-hidden="true">*</span></label>
            <input
              id="ob-phone"
              name="phoneNumber"
              type="tel"
              inputmode="tel"
              autocomplete="tel"
              enterkeyhint="next"
              class="input mono"
              required
              minlength="8"
              placeholder="Contoh: 081234567890"
              bind:value={phoneNumber}
            />
          </div>
        </div>

        <div class="step-grid-3">
          <div class="field">
            <label for="ob-profession">Profesi / Keahlian <span aria-hidden="true">*</span></label>
            <input
              id="ob-profession"
              name="professionLabel"
              type="text"
              enterkeyhint="next"
              class="input"
              required
              minlength="2"
              placeholder="Contoh: Dosen, Praktisi Data"
              bind:value={professionLabel}
            />
          </div>

          <div class="field">
            <label for="ob-institution">Instansi / Kampus (opsional)</label>
            <input
              id="ob-institution"
              name="institutionName"
              type="text"
              autocomplete="organization"
              enterkeyhint="next"
              class="input"
              placeholder="Nama kampus atau perusahaan"
              bind:value={institutionName}
            />
          </div>

          <div class="field">
            <label for="ob-city">Kota Domisili <span aria-hidden="true">*</span></label>
            <input
              id="ob-city"
              name="city"
              type="text"
              autocomplete="address-level2"
              enterkeyhint="next"
              class="input"
              required
              minlength="2"
              placeholder="Contoh: Bandung"
              bind:value={city}
            />
          </div>
        </div>

        <div class="field">
          <label for="ob-bio">Bio Singkat Pengajar <span aria-hidden="true">*</span></label>
          <textarea
            id="ob-bio"
            name="bio"
            class="textarea"
            required
            minlength="15"
            placeholder="Uraikan latar belakang, pengalaman praktis, dan topik utama yang Anda ajarkan (minimal 15 karakter)."
            bind:value={bio}
          ></textarea>
        </div>

        <div class="step-actions">
          <button type="submit" class="btn btn-primary" disabled={savingProfile}>
            {#if savingProfile}
              Menyimpan Info Pribadi...
            {:else if step2Complete}
              Simpan & Selesaikan Persiapan
            {:else}
              Simpan & Lanjut ke Rekening Pencairan
              <Icon name="arrow-right" size={16} />
            {/if}
          </button>
        </div>
      </form>
    {:else}
      <form class="step-form" onsubmit={submitStep2} aria-labelledby="onboarding-step-2-heading">
        <div class="step-form-head">
          <h3 id="onboarding-step-2-heading" tabindex="-1" bind:this={step2HeadingEl}>
            Langkah 2: Rekening Pencairan Dana Creator
          </h3>
          <p>
            Pembayaran peserta (harga kelas + biaya aplikasi 10% yang dibayar peserta) masuk ke rekening resmi Admin dan diverifikasi terpusat. Setelah diverifikasi, Admin mencairkan 100% harga kelas ke rekening utama Anda di sini.
          </p>
        </div>

        {#if bankAccounts.length > 0}
          <div class="existing-bank-summary">
            <Icon name="verify-check" size={18} />
            <div>
              <strong>{bankAccounts[0].bankName}</strong> · <span class="mono">{bankAccounts[0].accountNumber}</span> (a.n. {bankAccounts[0].accountHolderName})
            </div>
          </div>

          <div class="step-actions">
            <button type="button" class="btn btn-secondary" onclick={() => goToStep(1)}>
              Kembali ke Info Pribadi
            </button>
            {#if step1Complete}
              <button type="button" class="btn btn-primary" onclick={onOnboardingCompleted}>
                Selesai & Masuk ke Studio
              </button>
            {:else}
              <button type="button" class="btn btn-primary" onclick={() => goToStep(1)}>
                Lengkapi Info Pribadi
              </button>
            {/if}
          </div>
        {:else}
          <div class="step-grid-3">
            <div class="field">
              <label for="ob-bank-name">Nama Bank <span aria-hidden="true">*</span></label>
              <input
                id="ob-bank-name"
                name="bankName"
                list="onboarding-banks-list"
                type="text"
                enterkeyhint="next"
                class="input"
                required
                placeholder="Ketik atau pilih bank (mis. BCA, Mandiri, Jago, bjb)"
                bind:value={bankName}
              />
              <datalist id="onboarding-banks-list">
                {#each INDONESIAN_BANKS as bank}
                  <option value={bank}></option>
                {/each}
              </datalist>
            </div>

            <div class="field">
              <label for="ob-bank-num">Nomor Rekening <span aria-hidden="true">*</span></label>
              <input
                id="ob-bank-num"
                name="accountNumber"
                type="text"
                inputmode="numeric"
                enterkeyhint="next"
                class="input mono"
                required
                minlength="6"
                placeholder="Contoh: 7420981145"
                bind:value={accountNumber}
              />
            </div>

            <div class="field">
              <label for="ob-bank-holder">Nama Pemilik Rekening <span aria-hidden="true">*</span></label>
              <input
                id="ob-bank-holder"
                name="accountHolderName"
                type="text"
                autocomplete="name"
                enterkeyhint="done"
                class="input"
                required
                minlength="2"
                placeholder="Sesuai buku tabungan"
                bind:value={accountHolderName}
              />
            </div>
          </div>

          <div class="step-actions">
            <button type="button" class="btn btn-secondary" onclick={() => goToStep(1)}>
              Kembali ke Info Pribadi
            </button>
            <button type="submit" class="btn btn-accent" disabled={savingBank}>
              <Icon name="bank-ledger" size={17} />
              {savingBank ? 'Menyimpan Rekening...' : 'Simpan Rekening & Selesai'}
            </button>
          </div>
        {/if}
      </form>
    {/if}
  </div>
</section>

<style>
  .onboarding-card {
    background-color: var(--surface-paper);
    border: 1.5px solid var(--surface-teal);
    border-radius: var(--radius-lg);
    overflow: hidden;
  }

  .onboarding-banner {
    display: flex;
    flex-wrap: wrap;
    align-items: flex-end;
    justify-content: space-between;
    gap: 1rem;
    padding: 1.35rem 1.5rem;
    background-color: var(--surface-teal);
    color: var(--ink-on-teal);
  }

  .onboarding-banner-copy {
    max-width: 62ch;
  }

  .onboarding-kicker {
    font-size: var(--text-xs);
    text-transform: uppercase;
    letter-spacing: 0.08em;
    color: var(--accent-gold-dark);
    font-weight: 600;
    margin-block-end: 0.3rem;
  }

  .onboarding-banner h2 {
    color: var(--ink-on-teal);
    font-size: clamp(1.2rem, 2.2vw, 1.5rem);
    margin-block-end: 0.35rem;
  }

  .onboarding-banner p {
    color: var(--ink-muted-on-teal);
    font-size: var(--text-sm);
    margin: 0;
  }

  .onboarding-progress-meta {
    display: flex;
    flex-direction: column;
    align-items: flex-end;
    gap: 0.4rem;
    min-width: 170px;
  }

  .progress-count {
    font-size: var(--text-xs);
    color: var(--accent-gold-dark);
    font-weight: 600;
  }

  .onboarding-progress {
    appearance: none;
    border: 0 solid;
    overflow: clip;
    width: 170px;
    height: 8px;
    border-radius: 99px;
    background: rgba(247, 244, 238, 0.2);
  }

  .onboarding-progress::-webkit-progress-bar {
    background: transparent;
  }

  .onboarding-progress::-webkit-progress-value {
    background: var(--accent-gold-dark);
    border-radius: 99px;
    transition: inline-size 0.25s ease;
  }

  .onboarding-progress::-moz-progress-bar {
    background: var(--accent-gold-dark);
    border-radius: 99px;
    transition: inline-size 0.25s ease;
  }

  .stepper-nav {
    padding: 1rem 1.5rem;
    background-color: var(--surface-parchment);
    border-block-end: 1px solid var(--border-hairline);
  }

  .step-tracker {
    list-style: none;
    margin: 0;
    padding: 0;
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 0.85rem;
  }

  .step-btn {
    width: 100%;
    text-align: left;
    display: flex;
    align-items: center;
    gap: 0.8rem;
    min-height: 54px;
    padding: 0.75rem 0.95rem;
    border-radius: var(--radius-md);
    border: 1px solid var(--border-strong);
    background-color: var(--surface-paper);
    color: var(--ink-primary);
    font: inherit;
    cursor: pointer;
    transition:
      border-color var(--dur-fast) var(--ease-editorial),
      background-color var(--dur-fast) var(--ease-editorial);
  }

  .step-item--active .step-btn {
    border-color: var(--surface-teal);
    background-color: var(--surface-teal-soft);
    box-shadow: inset 0 -3px 0 var(--surface-teal);
  }

  .step-badge {
    width: 32px;
    height: 32px;
    border-radius: 50%;
    border: 1.5px solid var(--border-strong);
    background-color: var(--surface-canvas);
    color: var(--ink-secondary);
    display: inline-flex;
    align-items: center;
    justify-content: center;
    font-size: var(--text-xs);
    font-weight: 700;
    flex-shrink: 0;
  }

  .step-item--active .step-badge {
    border-color: var(--surface-teal);
    background-color: var(--surface-teal);
    color: var(--ink-on-teal);
  }

  .step-item--done .step-badge {
    border-color: var(--status-verified);
    background-color: var(--status-verified-bg);
    color: var(--status-verified);
  }

  .step-copy {
    display: flex;
    flex-direction: column;
    gap: 0.1rem;
    min-width: 0;
  }

  .step-copy strong {
    font-size: var(--text-sm);
    color: var(--ink-primary);
  }

  .step-copy span {
    font-size: var(--text-xs);
    color: var(--ink-secondary);
  }

  .onboarding-body {
    padding: 1.4rem 1.5rem;
    display: flex;
    flex-direction: column;
    gap: 1rem;
  }

  .step-form {
    display: flex;
    flex-direction: column;
    gap: 0.2rem;
  }

  .step-form-head {
    margin-block-end: 1rem;
  }

  .step-form-head h3 {
    font-size: 1.15rem;
    margin-block-end: 0.25rem;
  }

  .step-form-head h3:focus {
    outline: 2px solid var(--surface-teal);
    outline-offset: 4px;
    border-radius: var(--radius-sm);
  }

  .step-form-head p {
    font-size: var(--text-sm);
    color: var(--ink-secondary);
    margin: 0;
  }

  .step-grid-2 {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 1rem;
  }

  .step-grid-3 {
    display: grid;
    grid-template-columns: repeat(3, minmax(0, 1fr));
    gap: 1rem;
  }

  .existing-bank-summary {
    display: flex;
    align-items: center;
    gap: 0.65rem;
    padding: 0.9rem 1rem;
    background-color: var(--status-verified-bg);
    color: var(--status-verified);
    border: 1px solid #b5decb;
    border-radius: var(--radius-md);
    font-size: var(--text-sm);
    margin-block-end: 1rem;
  }

  .step-actions {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: flex-end;
    gap: 0.65rem;
    margin-block-start: 0.35rem;
  }

  @media (max-width: 820px) {
    .step-tracker,
    .step-grid-2,
    .step-grid-3 {
      grid-template-columns: minmax(0, 1fr);
    }

    .onboarding-progress-meta {
      align-items: flex-start;
      width: 100%;
    }

    .onboarding-progress {
      width: 100%;
    }
  }

  @media (max-width: 600px) {
    .onboarding-banner,
    .stepper-nav,
    .onboarding-body {
      padding: 1rem;
    }

    .step-actions {
      justify-content: stretch;
    }

    .step-actions button {
      width: 100%;
    }
  }
</style>
