<script lang="ts">
  import Icon from '@/components/icons/Icon.svelte';
  import { USER_ROLES } from '@/shared/constants/platform';
  import type { PublicUser } from '@/modules/auth/domain/User';

  interface Props {
    initialProfile: PublicUser;
  }

  let { initialProfile }: Props = $props();

  const isCreator = initialProfile.role === USER_ROLES.CREATOR;
  const isLearner = initialProfile.role === USER_ROLES.LEARNER;

  let fullName = $state(initialProfile.fullName);
  let phoneNumber = $state(initialProfile.phoneNumber ?? '');
  let professionLabel = $state(initialProfile.professionLabel ?? '');
  let institutionName = $state(initialProfile.institutionName ?? '');
  let city = $state(initialProfile.city ?? '');
  let bio = $state(initialProfile.bio ?? '');
  let saving = $state(false);
  let feedbackMessage = $state('');
  let errorMessage = $state('');

  async function handleSubmit(event: SubmitEvent) {
    event.preventDefault();
    saving = true;
    feedbackMessage = '';
    errorMessage = '';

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
        throw new Error(data.error || 'Gagal menyimpan data pribadi.');
      }

      fullName = data.user.fullName;
      phoneNumber = data.user.phoneNumber ?? '';
      professionLabel = data.user.professionLabel ?? '';
      institutionName = data.user.institutionName ?? '';
      city = data.user.city ?? '';
      bio = data.user.bio ?? '';
      feedbackMessage = 'Data pribadi Anda berhasil diperbarui.';

      // Sync visible account name in header dropdown immediately
      document.querySelectorAll('.js-header-user-name').forEach((el) => {
        el.textContent = data.user.fullName;
      });
    } catch (err) {
      errorMessage = err instanceof Error ? err.message : 'Gagal menyimpan data pribadi.';
    } finally {
      saving = false;
    }
  }
</script>

<div class="profile-editor-shell">
  {#if feedbackMessage}
    <div class="alert alert-success" role="status" aria-live="polite">{feedbackMessage}</div>
  {/if}
  {#if errorMessage}
    <div class="alert alert-error" role="alert">{errorMessage}</div>
  {/if}

  <form class="profile-form-card" onsubmit={handleSubmit}>
    <div class="profile-card-meta">
      <div>
        <h2>Informasi Pribadi Akun</h2>
        <p>
          {#if isCreator}
            Data ini ditampilkan pada halaman pelatihan serta sertifikat resmi yang diterima peserta.
          {:else if isLearner}
            Pengisian data tambahan bersifat opsional. Nama lengkap akan digunakan pada sertifikat kelulusan Anda.
          {:else}
            Kelola identitas akun kurator yang tampil pada katalog dan sertifikat pelatihan.
          {/if}
        </p>
      </div>
      <span class="status-tag status-tag--paid mono">{initialProfile.role}</span>
    </div>

    <div class="profile-grid-2">
      <div class="field">
        <label for="pf-fullname">Nama Lengkap <span aria-hidden="true">*</span></label>
        <input
          id="pf-fullname"
          name="fullName"
          type="text"
          autocomplete="name"
          class="input"
          required
          minlength="2"
          bind:value={fullName}
        />
      </div>

      <div class="field">
        <label for="pf-email">Alamat Email</label>
        <div class="readonly-input-wrap">
          <input
            id="pf-email"
            type="email"
            class="input mono input-readonly"
            value={initialProfile.email}
            readonly
            disabled
            aria-describedby="pf-email-hint"
          />
          <span class="readonly-lock-icon" aria-hidden="true">
            <Icon name="lock-closed" size={15} />
          </span>
        </div>
        <span id="pf-email-hint" class="readonly-hint">
          Terkunci sebagai identitas masuk akun.
        </span>
      </div>
    </div>

    <div class="profile-section-sep">
      <span class="mono">
        {isCreator ? 'Profil Publik Pengajar' : 'Informasi Tambahan (Opsional)'}
      </span>
    </div>

    <div class="profile-grid-2">
      <div class="field">
        <label for="pf-phone">
          Nomor WhatsApp / Telepon {isCreator ? '*' : '(opsional)'}
        </label>
        <input
          id="pf-phone"
          name="phoneNumber"
          type="tel"
          inputmode="tel"
          autocomplete="tel"
          class="input mono"
          required={isCreator}
          minlength={isCreator ? 8 : undefined}
          placeholder="Contoh: 081234567890"
          bind:value={phoneNumber}
        />
      </div>

      <div class="field">
        <label for="pf-profession">
          Profesi / Keahlian {isCreator ? '*' : '(opsional)'}
        </label>
        <input
          id="pf-profession"
          name="professionLabel"
          type="text"
          class="input"
          required={isCreator}
          placeholder="Contoh: Mahasiswa, Dosen, Analis Data"
          bind:value={professionLabel}
        />
      </div>
    </div>

    <div class="profile-grid-2">
      <div class="field">
        <label for="pf-institution">Instansi / Kampus / Perusahaan (opsional)</label>
        <input
          id="pf-institution"
          name="institutionName"
          type="text"
          autocomplete="organization"
          class="input"
          placeholder="Nama institusi atau perusahaan"
          bind:value={institutionName}
        />
      </div>

      <div class="field">
        <label for="pf-city">
          Kota Domisili {isCreator ? '*' : '(opsional)'}
        </label>
        <input
          id="pf-city"
          name="city"
          type="text"
          autocomplete="address-level2"
          class="input"
          required={isCreator}
          placeholder="Contoh: Bandung"
          bind:value={city}
        />
      </div>
    </div>

    <div class="field">
      <label for="pf-bio">
        {isCreator ? 'Bio Singkat Pengajar *' : 'Minat Belajar / Bio Singkat (opsional)'}
      </label>
      <textarea
        id="pf-bio"
        name="bio"
        class="textarea"
        required={isCreator}
        minlength={isCreator ? 15 : undefined}
        placeholder={isCreator
          ? 'Ceritakan latar belakang dan pengalaman mengajar Anda (minimal 15 karakter).'
          : 'Ceritakan topik atau keterampilan yang ingin Anda pelajari.'}
        bind:value={bio}
      ></textarea>
    </div>

    <div class="profile-form-actions">
      <button type="submit" class="btn btn-primary" disabled={saving}>
        <Icon name="user-badge" size={17} />
        {saving ? 'Menyimpan...' : 'Simpan Data Pribadi'}
      </button>
    </div>
  </form>
</div>

<style>
  .profile-editor-shell {
    display: flex;
    flex-direction: column;
    gap: 1rem;
    max-width: 820px;
  }

  .profile-form-card {
    background-color: var(--surface-paper);
    border: 1px solid var(--border-hairline);
    border-radius: var(--radius-lg);
    padding: 1.65rem;
  }

  .profile-card-meta {
    display: flex;
    flex-wrap: wrap;
    align-items: flex-start;
    justify-content: space-between;
    gap: 1rem;
    padding-block-end: 1.15rem;
    margin-block-end: 1.25rem;
    border-block-end: 1px solid var(--border-hairline);
  }

  .profile-card-meta h2 {
    font-size: 1.35rem;
    margin-block-end: 0.3rem;
  }

  .profile-card-meta p {
    font-size: var(--text-sm);
    color: var(--ink-secondary);
    max-width: 58ch;
    margin: 0;
  }

  .profile-grid-2 {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 1rem;
  }

  .readonly-input-wrap {
    position: relative;
  }

  .input-readonly {
    background-color: var(--surface-parchment);
    color: var(--ink-secondary);
    padding-inline-end: 2.4rem;
    cursor: not-allowed;
    opacity: 0.85;
  }

  .readonly-lock-icon {
    position: absolute;
    inset-inline-end: 0.8rem;
    inset-block-start: 50%;
    transform: translateY(-50%);
    color: var(--ink-secondary);
    pointer-events: none;
    display: inline-flex;
  }

  .readonly-hint {
    display: block;
    margin-block-start: 0.3rem;
    font-size: 0.72rem;
    color: var(--ink-secondary);
  }

  .profile-section-sep {
    display: flex;
    align-items: center;
    gap: 0.75rem;
    margin-block: 0.65rem 1.15rem;
    color: var(--ink-secondary);
    font-size: 0.72rem;
    letter-spacing: 0.06em;
    text-transform: uppercase;
  }

  .profile-section-sep::after {
    content: '';
    flex: 1;
    height: 1px;
    background-color: var(--border-hairline);
  }

  .profile-form-actions {
    display: flex;
    justify-content: flex-start;
    margin-block-start: 0.5rem;
  }

  @media (max-width: 720px) {
    .profile-form-card {
      padding: 1.15rem;
    }

    .profile-grid-2 {
      grid-template-columns: minmax(0, 1fr);
    }

    .profile-form-actions button {
      width: 100%;
    }
  }
</style>
