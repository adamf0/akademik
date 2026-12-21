<script lang="ts">
  import { TERMS_LAST_UPDATED, TERMS_SECTIONS } from '@/shared/constants/termsContent';

  interface Props {
    mode: 'login' | 'register';
    defaultRoleCreator?: boolean;
    redirectTo?: string;
  }

  type FocusField = 'none' | 'fullName' | 'profession' | 'email' | 'password';

  let {
    mode,
    defaultRoleCreator = false,
    redirectTo = '',
  }: Props = $props();

  let fullName = $state('');
  let email = $state('');
  let password = $state('');
  let professionLabel = $state('');
  let registerAsCreator = $state(defaultRoleCreator);
  let acceptedTerms = $state(false);
  let showPassword = $state(false);
  let submitting = $state(false);
  let errorMessage = $state('');
  let errorShakeKey = $state(0);

  let activeField = $state<FocusField>('none');
  let hoverSubmit = $state(false);
  let hasPointer = $state(false);
  let pointerOffset = $state({ x: 0, y: 0 });
  let stageEl: HTMLElement | undefined = $state();
  let mascotBoxEl: SVGSVGElement | undefined = $state();
  let termsDialogEl: HTMLDialogElement | undefined = $state();
  let termsPressedOutside = false;

  const loginHref = $derived(
    redirectTo ? `/masuk?redirect=${encodeURIComponent(redirectTo)}` : '/masuk'
  );
  const registerHref = $derived(
    redirectTo ? `/daftar?redirect=${encodeURIComponent(redirectTo)}` : '/daftar'
  );

  // Compute unified gaze vector (-1..1 range) reacting to pointer, active field, and password privacy
  const gaze = $derived.by(() => {
    if (showPassword) {
      // Politely look away to the upper-right so characters never peek at the visible password
      return { x: 1.05, y: -0.45, shy: true };
    }

    if (hoverSubmit) {
      return { x: -0.2, y: 0.25, shy: false };
    }

    if (activeField === 'password') {
      const progress = Math.min(password.length / 18, 1);
      return { x: -0.95 + progress * 0.22, y: 0.28, shy: false };
    }

    if (activeField === 'email') {
      const progress = Math.min(email.length / 26, 1);
      return { x: -0.95 + progress * 0.28, y: -0.05, shy: false };
    }

    if (activeField === 'fullName' || activeField === 'profession') {
      const activeText = activeField === 'fullName' ? fullName : professionLabel;
      const progress = Math.min(activeText.length / 24, 1);
      return {
        x: -0.92 + progress * 0.28,
        y: activeField === 'fullName' ? -0.32 : -0.18,
        shy: false,
      };
    }

    if (hasPointer) {
      return { x: pointerOffset.x, y: pointerOffset.y, shy: false };
    }

    return { x: -0.25, y: 0, shy: false };
  });

  const mascotStatusText = $derived.by(() => {
    if (errorMessage) {
      return 'Periksa kembali email atau kata sandi Anda.';
    }
    if (submitting) {
      return 'Memverifikasi akun Cendekia Anda...';
    }
    if (showPassword) {
      return 'Mode privasi aktif: karakter memalingkan pandangan saat sandi ditampilkan.';
    }
    if (activeField === 'password') {
      return 'Kata sandi Anda terlindungi dan terenkripsi.';
    }
    if (mode === 'register' && registerAsCreator) {
      return 'Lengkapi profil & rekening pencairan dalam 2 langkah mudah di Studio Creator.';
    }
    return 'Satu akun untuk video pelatihan terverifikasi, progres modul, dan sertifikat resmi.';
  });

  function openTermsModal() {
    termsDialogEl?.showModal();
  }

  function closeTermsModal() {
    termsDialogEl?.close();
  }

  function acceptTermsAndClose() {
    acceptedTerms = true;
    errorMessage = '';
    termsDialogEl?.close();
  }

  function isPointerOutsideDialog(event: PointerEvent, dialog: HTMLDialogElement): boolean {
    const rect = dialog.getBoundingClientRect();
    return (
      event.clientX < rect.left ||
      event.clientX > rect.right ||
      event.clientY < rect.top ||
      event.clientY > rect.bottom
    );
  }

  function handleTermsPointerDown(event: PointerEvent) {
    if (!termsDialogEl || 'closedBy' in HTMLDialogElement.prototype) return;
    termsPressedOutside = isPointerOutsideDialog(event, termsDialogEl);
  }

  function handleTermsPointerUp(event: PointerEvent) {
    if (!termsDialogEl || 'closedBy' in HTMLDialogElement.prototype) return;
    if (termsPressedOutside && isPointerOutsideDialog(event, termsDialogEl)) {
      termsDialogEl.close();
    }
    termsPressedOutside = false;
  }

  function handlePointerMove(event: PointerEvent) {
    if (!mascotBoxEl) return;
    const rect = mascotBoxEl.getBoundingClientRect();
    const centerX = rect.left + rect.width * 0.5;
    const centerY = rect.top + rect.height * 0.52;
    const dx = event.clientX - centerX;
    const dy = event.clientY - centerY;
    const normX = Math.max(-1, Math.min(1, dx / 360));
    const normY = Math.max(-1, Math.min(1, dy / 280));
    pointerOffset = { x: normX, y: normY };
    hasPointer = true;
  }

  function handlePointerLeave() {
    hasPointer = false;
  }

  async function handleSubmit(event: SubmitEvent) {
    event.preventDefault();
    submitting = true;
    errorMessage = '';

    if (mode === 'register' && !acceptedTerms) {
      errorMessage = 'Centang persetujuan ketentuan berlaku terlebih dahulu sebelum mendaftar.';
      errorShakeKey += 1;
      submitting = false;
      return;
    }

    try {
      const endpoint = mode === 'login' ? '/api/auth/login' : '/api/auth/register';
      const payload =
        mode === 'login'
          ? { email, password }
          : {
              fullName,
              email,
              password,
              registerAsCreator,
              acceptedCreatorFeeTerms: registerAsCreator ? acceptedTerms : false,
              professionLabel,
            };

      const res = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Autentikasi gagal. Periksa kembali data Anda.');
      }

      if (redirectTo && redirectTo.startsWith('/') && !redirectTo.startsWith('//')) {
        window.location.href = redirectTo;
        return;
      }

      if (data.user?.role === 'ADMIN' || data.user?.role === 'CREATOR') {
        window.location.href = '/studio';
      } else {
        window.location.href = '/belajar';
      }
    } catch (err) {
      errorMessage = err instanceof Error ? err.message : 'Terjadi kesalahan.';
      errorShakeKey += 1;
    } finally {
      submitting = false;
    }
  }

  function fillSampleAccount(sampleEmail: string) {
    email = sampleEmail;
    password = 'password123';
    errorMessage = '';
    activeField = 'email';
  }
</script>

<section
  class="auth-split-stage"
  bind:this={stageEl}
  onpointermove={handlePointerMove}
  onpointerleave={handlePointerLeave}
>
  <!-- Left Panel: Deep Forest Teal Architectural Form Stage -->
  <div class="auth-form-column">
    <div class="auth-form-shell">
      <header class="auth-heading-block">
        {#if mode === 'login'}
          <h1>
            Lanjutkan <span class="heading-accent">Belajar</span> &amp; Kelola Pelatihan.
          </h1>
        {:else}
          <h1>
            Mulai Belajar atau Jadi <span class="heading-accent">Creator</span>.
          </h1>
        {/if}
      </header>

      {#if mode === 'login' && redirectTo}
        <div class="stage-notice" role="status">
          Silakan masuk terlebih dahulu untuk membuka halaman yang Anda tuju.
        </div>
      {/if}

      <form class="auth-form" onsubmit={handleSubmit}>
        {#if errorMessage}
          <div class="stage-error" role="alert" aria-live="assertive">
            {errorMessage}
          </div>
        {/if}

        {#if mode === 'register'}
          <fieldset class="role-fieldset">
            <legend>Pilih Peran Akun Anda</legend>
            <div class="role-options">
              <label class="role-option" class:role-option--selected={!registerAsCreator}>
                <input
                  type="radio"
                  name="account_type"
                  checked={!registerAsCreator}
                  onchange={() => (registerAsCreator = false)}
                />
                <div>
                  <strong>Peserta Pelatihan</strong>
                  <span>Ikuti kelas gratis &amp; berbayar, kumpulkan progres, dan unduh sertifikat resmi.</span>
                </div>
              </label>

              <label class="role-option" class:role-option--selected={registerAsCreator}>
                <input
                  type="radio"
                  name="account_type"
                  checked={registerAsCreator}
                  onchange={() => (registerAsCreator = true)}
                />
                <div>
                  <strong>Creator Pelatihan</strong>
                  <span>Lengkapi profil &amp; rekening pencairan dalam 2 langkah, lalu terbitkan kelas video Anda.</span>
                </div>
              </label>
            </div>
          </fieldset>

          <div class="stage-field">
            <label for="auth-fullname">Nama Lengkap (tercetak pada sertifikat)</label>
            <input
              id="auth-fullname"
              name="fullName"
              type="text"
              class="stage-input"
              autocomplete="name"
              placeholder="Masukkan nama lengkap Anda"
              required
              minlength="2"
              bind:value={fullName}
              onfocus={() => (activeField = 'fullName')}
              onblur={() => (activeField = 'none')}
            />
          </div>

          <div class="stage-field">
            <label for="auth-profession">Profesi / Latar Belakang (opsional)</label>
            <input
              id="auth-profession"
              name="professionLabel"
              type="text"
              class="stage-input"
              placeholder="Contoh: Mahasiswa, Dosen, Analis Data, Wiraswasta"
              bind:value={professionLabel}
              onfocus={() => (activeField = 'profession')}
              onblur={() => (activeField = 'none')}
            />
          </div>
        {/if}

        <div class="stage-field">
          <label for="auth-email">Alamat Email</label>
          <input
            id="auth-email"
            name="email"
            type="email"
            class="stage-input"
            autocomplete="username"
            autocorrect="off"
            autocapitalize="none"
            spellcheck="false"
            placeholder="nama@email.com"
            required
            bind:value={email}
            onfocus={() => (activeField = 'email')}
            onblur={() => (activeField = 'none')}
          />
        </div>

        <div class="stage-field">
          <label for="auth-password">Kata Sandi</label>
          <div class="password-input-wrap">
            <input
              id="auth-password"
              name="password"
              type={showPassword ? 'text' : 'password'}
              class="stage-input stage-input--password"
              autocomplete={mode === 'login' ? 'current-password' : 'new-password'}
              minlength={mode === 'register' ? 8 : 1}
              placeholder={mode === 'register' ? 'Minimal 8 karakter' : 'Masukkan kata sandi'}
              required
              bind:value={password}
              onfocus={() => (activeField = 'password')}
              onblur={() => (activeField = 'none')}
            />
            <button
              type="button"
              class="eye-toggle-btn"
              class:eye-toggle-btn--shy={showPassword}
              aria-label={showPassword ? 'Sembunyikan kata sandi' : 'Tampilkan kata sandi'}
              aria-pressed={showPassword}
              title={showPassword ? 'Sembunyikan kata sandi' : 'Tampilkan kata sandi'}
              onclick={() => (showPassword = !showPassword)}
            >
              <svg
                width="26"
                height="16"
                viewBox="0 0 26 16"
                fill="none"
                aria-hidden="true"
                class="mini-eyes-svg"
              >
                <ellipse cx="7.5" cy="8" rx="5.2" ry="6.2" fill="#F7F4EE" />
                <ellipse cx="18.5" cy="8" rx="5.2" ry="6.2" fill="#F7F4EE" />
                <circle
                  cx={showPassword ? 9.8 : 5.8}
                  cy={showPassword ? 6.6 : 8.2}
                  r="2.4"
                  fill="#0B2627"
                  class="mini-pupil"
                />
                <circle
                  cx={showPassword ? 20.8 : 16.8}
                  cy={showPassword ? 6.6 : 8.2}
                  r="2.4"
                  fill="#0B2627"
                  class="mini-pupil"
                />
              </svg>
            </button>
          </div>
        </div>

        {#if mode === 'register'}
          <div class="terms-consent-row">
            <input
              id="auth-terms-consent"
              name="acceptedCreatorFeeTerms"
              type="checkbox"
              required
              bind:checked={acceptedTerms}
            />
            <span class="terms-consent-text">
              <label for="auth-terms-consent">Saya memahami dan menyetujui</label>
              {' '}
              <button
                type="button"
                class="terms-trigger-btn"
                onclick={openTermsModal}
              >ketentuan berlaku</button>
            </span>
          </div>
        {/if}

        <button
          type="submit"
          class="stage-submit-btn"
          disabled={submitting || (mode === 'register' && !acceptedTerms)}
          onpointerenter={() => {
            if (!submitting && (mode !== 'register' || acceptedTerms)) {
              hoverSubmit = true;
            }
          }}
          onpointerleave={() => (hoverSubmit = false)}
        >
          {#if submitting}
            Memproses...
          {:else if mode === 'login'}
            Masuk ke Cendekia
          {:else if registerAsCreator}
            Daftar &amp; Buka Studio Creator
          {:else}
            Buat Akun Peserta
          {/if}
        </button>

        <p class="auth-switch-hint">
          {#if mode === 'login'}
            Belum punya akun?
            <a href="/daftar">Daftar sebagai Peserta atau Creator</a>
          {:else}
            Sudah punya akun Cendekia?
            <a href="/masuk">Masuk ke akun Anda</a>
          {/if}
        </p>

        {#if mode === 'login' && import.meta.env.DEV}
          <details class="demo-accordion">
            <summary class="demo-summary mono">Akun Uji Coba Lokal (Dev)</summary>
            <div class="demo-panel">
              <p class="demo-title">
                Isi cepat kredensial demo (Password: <code class="mono">password123</code>)
              </p>
              <div class="demo-buttons">
                <button
                  type="button"
                  class="demo-chip-btn"
                  onclick={() => fillSampleAccount('admin@cendekia.id')}
                >
                  Isi Admin
                </button>
                <button
                  type="button"
                  class="demo-chip-btn"
                  onclick={() => fillSampleAccount('creator@cendekia.id')}
                >
                  Isi Creator
                </button>
                <button
                  type="button"
                  class="demo-chip-btn"
                  onclick={() => fillSampleAccount('peserta@cendekia.id')}
                >
                  Isi Peserta
                </button>
              </div>
            </div>
          </details>
        {/if}
      </form>
    </div>
  </div>

  <!-- Right Panel: Full-Bleed Warm Cream Interactive Mascot Stage -->
  <div class="auth-visual-column">
    <div
      class="mascot-stage-inner"
      class:mascot-stage--excited={hoverSubmit || submitting}
      class:mascot-stage--shy={gaze.shy}
      data-shake={errorShakeKey}
    >
      {#key errorShakeKey}
        <svg
          bind:this={mascotBoxEl}
          class="mascot-svg"
          class:mascot-svg--error={errorShakeKey > 0 && Boolean(errorMessage)}
          viewBox="56 86 396 308"
          aria-hidden="true"
        >
          <!-- Ground Horizon Shadow -->
          <polygon points="94,376 438,376 418,367 126,367" fill="#102424" />

          <!-- Character 1: Back-Left Emerald Organic Burst & Golden Wedge -->
          <g
            class="char-group char-emerald"
            style={`transform: translate(${gaze.x * 3.5}px, ${gaze.y * 2.5}px);`}
          >
            <!-- Emerald Scalloped Academic Silhouette -->
            <path
              d="M 88,376
                 L 78,334
                 Q 98,318 82,296
                 Q 116,276 96,244
                 Q 142,226 126,182
                 Q 174,174 178,128
                 Q 212,146 244,122
                 Q 264,158 288,164
                 L 288,376 Z"
              fill="#1E7B58"
            />

            <!-- Warm Gold Diagonal Anchor Ramp -->
            <polygon points="74,376 218,224 218,376" fill="#EBB94B" />

            <!-- Architectural Sparkle Accents -->
            <path
              d="M 122,232 Q 128,248 144,254 Q 128,260 122,276 Q 116,260 100,254 Q 116,248 122,232 Z"
              fill="#F5EEDC"
            />
            <path
              d="M 244,98 Q 248,110 260,114 Q 248,118 244,130 Q 240,118 228,114 Q 240,110 244,98 Z"
              fill="#FDFBF7"
            />

            <!-- Character 1 Eyes -->
            <g class="char-face">
              <ellipse cx="182" cy="172" rx="9.5" ry="13.2" fill="#FDFBF7" />
              <ellipse cx="207" cy="172" rx="9.5" ry="13.2" fill="#FDFBF7" />
              <circle
                class="pupil"
                cx={182 + gaze.x * 4.4}
                cy={172 + gaze.y * 4.2}
                r="4.5"
                fill="#102424"
              />
              <circle
                class="pupil"
                cx={207 + gaze.x * 4.4}
                cy={172 + gaze.y * 4.2}
                r="4.5"
                fill="#102424"
              />
              <circle
                class="pupil"
                cx={180.5 + gaze.x * 4.4}
                cy={170.2 + gaze.y * 4.2}
                r="1.3"
                fill="#FDFBF7"
              />
              <circle
                class="pupil"
                cx={205.5 + gaze.x * 4.4}
                cy={170.2 + gaze.y * 4.2}
                r="1.3"
                fill="#FDFBF7"
              />

              <!-- Character 1 Mouth -->
              {#if errorMessage}
                <path
                  d="M 178,205 Q 195,194 212,205"
                  fill="none"
                  stroke="#102424"
                  stroke-width="3.2"
                  stroke-linecap="round"
                />
              {:else if gaze.shy}
                <ellipse cx="199" cy="198" rx="5" ry="4.2" fill="#102424" />
              {:else}
                <path
                  d="M 169,192 Q 194,215 218,191"
                  fill="none"
                  stroke="#102424"
                  stroke-width="3.2"
                  stroke-linecap="round"
                />
              {/if}
            </g>
          </g>

          <!-- Character 4: Perched Tilted Crimson-Terracotta Academic Book Block -->
          <g
            class="char-group char-book"
            style={`transform: translate(${268 + gaze.x * 2.5}px, ${100 + (hoverSubmit ? -7 : 0)}px) rotate(${gaze.shy ? 26 : hoverSubmit ? 42 : 34}deg);`}
          >
            <rect x="0" y="0" width="54" height="58" rx="3" fill="#C8422B" />
            <rect x="44" y="0" width="10" height="58" rx="2" fill="#102424" />
            <line
              x1="12"
              y1="18"
              x2="34"
              y2="18"
              stroke="#F5EEDC"
              stroke-width="2.5"
              stroke-linecap="round"
              opacity="0.7"
            />
            <line
              x1="12"
              y1="28"
              x2="28"
              y2="28"
              stroke="#F5EEDC"
              stroke-width="2.5"
              stroke-linecap="round"
              opacity="0.45"
            />
          </g>

          <!-- Character 2: Hero Deep Forest Teal Stepped Monolith -->
          <g
            class="char-group char-teal"
            style={`transform: translate(${gaze.x * 5}px, ${gaze.y * 3 + (hoverSubmit ? -6 : 0)}px);`}
          >
            <!-- Stepped Architectural Body -->
            <path
              d="M 206,376
                 L 206,206
                 L 318,206
                 L 318,162
                 L 402,162
                 L 402,376 Z"
              fill="#125D65"
            />
            <!-- Right Facet Depth -->
            <rect x="378" y="162" width="24" height="214" fill="#0E4A51" />

            <!-- Crisp Floating Cream Horizon Cloud Ribbons -->
            <path
              d="M 340,256
                 L 432,256
                 C 432,243 421,236 410,238
                 C 406,224 388,220 378,232
                 C 366,227 348,236 346,248
                 C 342,249 340,252 340,256 Z"
              fill="#FDFBF7"
            />
            <path
              d="M 284,300
                 L 426,300
                 C 426,283 411,274 396,277
                 C 389,261 364,256 351,271
                 C 334,264 312,276 309,291
                 C 295,289 284,293 284,300 Z"
              fill="#FDFBF7"
            />

            <!-- Character 2 Eyes -->
            <g class="char-face">
              <ellipse cx="277" cy="224" rx="10.8" ry="13.8" fill="#FDFBF7" />
              <ellipse cx="305" cy="224" rx="10.8" ry="13.8" fill="#FDFBF7" />
              <circle
                class="pupil"
                cx={277 + gaze.x * 5.2}
                cy={224 + gaze.y * 4.6}
                r="5.1"
                fill="#102424"
              />
              <circle
                class="pupil"
                cx={305 + gaze.x * 5.2}
                cy={224 + gaze.y * 4.6}
                r="5.1"
                fill="#102424"
              />
              <circle
                class="pupil"
                cx={275.3 + gaze.x * 5.2}
                cy={222 + gaze.y * 4.6}
                r="1.5"
                fill="#FDFBF7"
              />
              <circle
                class="pupil"
                cx={303.3 + gaze.x * 5.2}
                cy={222 + gaze.y * 4.6}
                r="1.5"
                fill="#FDFBF7"
              />

              <!-- Character 2 Mouth -->
              {#if errorMessage}
                <path
                  d="M 272,262 Q 291,248 312,262"
                  fill="none"
                  stroke="#102424"
                  stroke-width="3.4"
                  stroke-linecap="round"
                />
              {:else if gaze.shy}
                <path
                  d="M 284,256 Q 295,259 306,254"
                  fill="none"
                  stroke="#102424"
                  stroke-width="3.2"
                  stroke-linecap="round"
                />
              {:else}
                <path
                  d="M 263,245 Q 292,272 322,243"
                  fill="none"
                  stroke="#102424"
                  stroke-width="3.4"
                  stroke-linecap="round"
                />
              {/if}
            </g>
          </g>

          <!-- Character 3: Foreground Terracotta Knowledge Sphere / Seal Mascot -->
          <g
            class="char-group char-terracotta"
            style={`transform: translate(${gaze.x * 6.5}px, ${gaze.y * 3.5 + (hoverSubmit ? -4 : 0)}px);`}
          >
            <!-- Ground Cast Shadow -->
            <ellipse cx="222" cy="374" rx="44" ry="7" fill="#102424" opacity="0.22" />

            <!-- Sphere Body -->
            <circle cx="212" cy="332" r="44" fill="#D95A26" />
            <!-- Subtle Architectural Meridian Arcs -->
            <path
              d="M 171,334 Q 212,354 252,332"
              fill="none"
              stroke="#102424"
              stroke-width="2"
              opacity="0.52"
            />
            <path
              d="M 189,294 Q 182,334 203,375"
              fill="none"
              stroke="#102424"
              stroke-width="2"
              opacity="0.52"
            />
            <!-- Deep Ink Lower-Right Crescent -->
            <path
              d="M 250,310 A 44,44 0 0 1 206,375 A 36,36 0 0 0 250,310 Z"
              fill="#102424"
            />
            <!-- Tilted Cream Seal Emblem Tag -->
            <g transform="translate(232, 351) rotate(-42)">
              <rect x="-18" y="-9" width="36" height="18" rx="9" fill="#FDFBF7" />
              <polygon points="0,-5 6,0 0,5 -6,0" fill="#A54E17" />
            </g>

            <!-- Character 3 Eyes -->
            <g class="char-face">
              <ellipse
                cx="202"
                cy="302"
                rx="7.6"
                ry="10.4"
                fill="#FDFBF7"
                stroke="#102424"
                stroke-width="1.6"
              />
              <ellipse
                cx="220"
                cy="302"
                rx="7.6"
                ry="10.4"
                fill="#FDFBF7"
                stroke="#102424"
                stroke-width="1.6"
              />
              <circle
                class="pupil"
                cx={202 + gaze.x * 3.4}
                cy={302 + gaze.y * 3.4}
                r="3.6"
                fill="#102424"
              />
              <circle
                class="pupil"
                cx={220 + gaze.x * 3.4}
                cy={302 + gaze.y * 3.4}
                r="3.6"
                fill="#102424"
              />
              <circle
                class="pupil"
                cx={200.8 + gaze.x * 3.4}
                cy={300.6 + gaze.y * 3.4}
                r="1.1"
                fill="#FDFBF7"
              />
              <circle
                class="pupil"
                cx={218.8 + gaze.x * 3.4}
                cy={300.6 + gaze.y * 3.4}
                r="1.1"
                fill="#FDFBF7"
              />

              <!-- Character 3 Mouth -->
              {#if errorMessage}
                <path
                  d="M 205,321 Q 211,316 217,321"
                  fill="none"
                  stroke="#102424"
                  stroke-width="2.4"
                  stroke-linecap="round"
                />
              {:else if gaze.shy}
                <line
                  x1="207"
                  y1="319"
                  x2="215"
                  y2="319"
                  stroke="#102424"
                  stroke-width="2.4"
                  stroke-linecap="round"
                />
              {:else}
                <path
                  d="M 204,317 Q 211,324 218,317"
                  fill="none"
                  stroke="#102424"
                  stroke-width="2.4"
                  stroke-linecap="round"
                />
              {/if}
            </g>
          </g>
        </svg>
      {/key}

      <p class="mascot-caption">{mascotStatusText}</p>
    </div>
  </div>
</section>

{#if mode === 'register'}
  <dialog
    bind:this={termsDialogEl}
    class="terms-dialog"
    aria-labelledby="terms-modal-title"
    {...({ closedby: 'any' } as Record<string, string>)}
    onpointerdown={handleTermsPointerDown}
    onpointerup={handleTermsPointerUp}
  >
    <div class="terms-dialog-header">
      <div>
        <p class="mono terms-dialog-kicker">Ketentuan Layanan</p>
        <h1 id="terms-modal-title" class="terms-dialog-title">Syarat &amp; Ketentuan Cendekia</h1>
        <p class="terms-dialog-meta">Terakhir diperbarui {TERMS_LAST_UPDATED}</p>
      </div>
      <button
        type="button"
        class="terms-close-btn"
        aria-label="Tutup jendela syarat dan ketentuan"
        autofocus
        onclick={closeTermsModal}
      >
        Tutup
      </button>
    </div>

    <div class="terms-dialog-body">
      {#each TERMS_SECTIONS as section (section.id)}
        <article
          class="terms-article"
          class:terms-article--highlight={registerAsCreator && Boolean(section.highlightForCreator)}
        >
          <h2>{section.heading}</h2>
          {#each section.paragraphs as paragraph}
            <p>{paragraph}</p>
          {/each}
        </article>
      {/each}
    </div>

    <div class="terms-dialog-footer">
      <a
        href="/syarat-ketentuan"
        target="_blank"
        rel="noopener noreferrer"
        class="terms-fullpage-link"
      >
        Buka halaman lengkap
      </a>
      <div class="terms-footer-actions">
        <button type="button" class="btn btn-secondary btn-sm" onclick={closeTermsModal}>
          Tutup
        </button>
        <button type="button" class="btn btn-primary btn-sm" onclick={acceptTermsAndClose}>
          Saya Setuju &amp; Tutup
        </button>
      </div>
    </div>
  </dialog>
{/if}

<style>
  .auth-split-stage {
    display: grid;
    grid-template-columns: minmax(0, 1fr) minmax(0, 1fr);
    min-height: calc(100svh - var(--header-height));
    border-block-end: 1px solid rgba(247, 244, 238, 0.08);
  }

  /* Left Panel: Deep Forest Teal Editorial Auth Stage */
  .auth-form-column {
    background-color: #0b2627;
    color: #f7f4ee;
    display: flex;
    align-items: center;
    justify-content: center;
    padding: clamp(2rem, 4.5vw, 3.5rem) clamp(1.25rem, 4vw, 3.25rem);
    min-width: 0;
  }

  .auth-form-shell {
    width: 100%;
    max-width: 470px;
  }

  .auth-mode-tabs {
    display: grid;
    grid-template-columns: 1fr 1fr;
    border: 1px solid #234c4d;
    border-radius: var(--radius-md);
    background-color: #091f20;
    padding: 0.25rem;
    margin-block-end: 2rem;
  }

  .auth-mode-tab {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    min-height: 44px;
    border-radius: calc(var(--radius-md) - 2px);
    font-size: var(--text-sm);
    font-weight: 600;
    color: #c5ddd9;
    transition:
      background-color var(--dur-fast) var(--ease-editorial),
      color var(--dur-fast) var(--ease-editorial);
  }

  .auth-mode-tab:hover {
    color: #f7f4ee;
    background-color: rgba(247, 244, 238, 0.06);
  }

  .auth-mode-tab--active {
    background-color: #123637;
    color: #f0c36d;
    box-shadow: inset 0 -2px 0 #f0c36d;
  }

  .auth-heading-block {
    margin-block-end: 1.75rem;
  }

  .auth-heading-block h1 {
    font-family: var(--font-display);
    font-size: clamp(1.75rem, 2.7vw, 2.35rem);
    line-height: 1.15;
    letter-spacing: -0.02em;
    color: #f7f4ee;
  }

  .heading-accent {
    color: #f0c36d;
  }

  .stage-notice {
    padding: 0.85rem 1rem;
    border-radius: var(--radius-md);
    border: 1px solid #3b7678;
    border-inline-start: 3px solid #f0c36d;
    background-color: #123637;
    color: #f7f4ee;
    font-size: var(--text-sm);
    margin-block-end: 1.25rem;
  }

  .stage-error {
    padding: 0.85rem 1rem;
    border-radius: var(--radius-md);
    border: 1px solid #d96b62;
    background-color: #3e1714;
    color: #ffdad6;
    font-size: var(--text-sm);
    margin-block-end: 1rem;
  }

  .auth-form {
    display: flex;
    flex-direction: column;
    gap: 0.95rem;
  }

  .role-fieldset {
    border: 0;
    padding: 0;
    margin: 0 0 0.25rem;
  }

  .role-fieldset legend {
    font-size: var(--text-sm);
    font-weight: 600;
    color: #c5ddd9;
    margin-block-end: 0.55rem;
  }

  .role-options {
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: 0.7rem;
  }

  .role-option {
    display: flex;
    align-items: flex-start;
    gap: 0.55rem;
    padding: 0.8rem;
    border-radius: var(--radius-md);
    border: 1px solid #3b7678;
    background-color: #123637;
    cursor: pointer;
    transition:
      border-color var(--dur-fast) var(--ease-editorial),
      background-color var(--dur-fast) var(--ease-editorial);
  }

  .role-option:hover {
    border-color: #82b5b0;
  }

  .role-option--selected {
    border-color: #f0c36d;
    background-color: #174446;
  }

  .role-option input {
    margin-block-start: 0.2rem;
    accent-color: #f0c36d;
  }

  .role-option strong {
    display: block;
    font-size: var(--text-sm);
    color: #f7f4ee;
  }

  .role-option span {
    display: block;
    font-size: var(--text-xs);
    color: #c5ddd9;
    margin-block-start: 0.2rem;
    line-height: 1.4;
  }

  .stage-field {
    display: flex;
    flex-direction: column;
    gap: 0.42rem;
  }

  .stage-field label {
    font-size: var(--text-xs);
    font-weight: 600;
    color: #c5ddd9;
    letter-spacing: 0.01em;
  }

  .stage-input {
    width: 100%;
    min-height: 48px;
    padding: 0.7rem 0.95rem;
    font: inherit;
    font-size: 0.96rem;
    color: #f7f4ee;
    background-color: #123637;
    border: 1.5px solid #3b7678;
    border-radius: var(--radius-md);
    transition:
      border-color var(--dur-fast) var(--ease-editorial),
      background-color var(--dur-fast) var(--ease-editorial);
  }

  .stage-input::placeholder {
    color: #9fc2bc;
  }

  .stage-input:focus {
    outline: none;
    border-color: #f0c36d;
    background-color: #154042;
    box-shadow: 0 0 0 3px rgba(240, 195, 109, 0.22);
  }

  .password-input-wrap {
    position: relative;
    display: flex;
    align-items: center;
  }

  .stage-input--password {
    padding-inline-end: 3.4rem;
  }

  .eye-toggle-btn {
    position: absolute;
    inset-inline-end: 0.25rem;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    min-width: 44px;
    min-height: 44px;
    border: 0;
    border-radius: var(--radius-sm);
    background: transparent;
    cursor: pointer;
    transition: background-color var(--dur-fast) var(--ease-editorial);
  }

  .eye-toggle-btn:hover {
    background-color: rgba(247, 244, 238, 0.1);
  }

  .eye-toggle-btn--shy {
    background-color: rgba(240, 195, 109, 0.14);
  }

  .mini-pupil {
    transition:
      cx 180ms var(--ease-editorial),
      cy 180ms var(--ease-editorial);
  }

  .stage-submit-btn {
    width: 100%;
    min-height: 50px;
    margin-block-start: 0.4rem;
    padding: 0.8rem 1.25rem;
    border: 0;
    border-radius: var(--radius-md);
    background-color: #f0c36d;
    color: #0b2627;
    font: inherit;
    font-size: 0.98rem;
    font-weight: 700;
    cursor: pointer;
    transition:
      background-color var(--dur-fast) var(--ease-editorial),
      transform var(--dur-fast) var(--ease-editorial);
  }

  .stage-submit-btn:hover:not(:disabled) {
    background-color: #f5d085;
    transform: translateY(-1px);
  }

  .stage-submit-btn:active:not(:disabled) {
    transform: translateY(0);
  }

  .stage-submit-btn:disabled {
    background-color: #1f3938;
    color: #9ab2ae;
    border: 1px solid #355453;
    cursor: not-allowed;
  }

  .auth-switch-hint {
    margin: 0.35rem 0 0;
    text-align: center;
    font-size: var(--text-xs);
    color: #b9cfcb;
  }

  .auth-switch-hint a {
    color: #f0c36d;
    font-weight: 700;
    margin-inline-start: 0.3rem;
    text-decoration: underline;
    text-underline-offset: 3px;
  }

  .auth-switch-hint a:hover {
    color: #f7f4ee;
  }

  .demo-accordion {
    margin-block-start: 0.5rem;
    border: 1px dashed rgba(159, 194, 188, 0.25);
    border-radius: var(--radius-md);
    background-color: rgba(9, 31, 32, 0.55);
  }

  .demo-summary {
    cursor: pointer;
    list-style: none;
    padding: 0.65rem 0.9rem;
    font-size: 0.72rem;
    letter-spacing: 0.06em;
    text-transform: uppercase;
    color: #9fc2bc;
    display: flex;
    align-items: center;
    justify-content: space-between;
  }

  .demo-summary::-webkit-details-marker {
    display: none;
  }

  .demo-summary::after {
    content: '+';
    font-size: 0.9rem;
    color: #f0c36d;
  }

  .demo-accordion[open] .demo-summary::after {
    content: '−';
  }

  .demo-panel {
    padding: 0 0.9rem 0.9rem;
  }

  .demo-title {
    font-size: var(--text-xs);
    color: #c5ddd9;
    margin-block-end: 0.65rem;
  }

  .demo-title code {
    color: #f0c36d;
  }

  .demo-buttons {
    display: grid;
    grid-template-columns: repeat(3, minmax(0, 1fr));
    gap: 0.5rem;
  }

  .demo-chip-btn {
    min-height: 44px;
    padding: 0.45rem 0.65rem;
    border-radius: var(--radius-sm);
    border: 1px solid #3b7678;
    background-color: #123637;
    color: #f7f4ee;
    font: inherit;
    font-size: var(--text-xs);
    font-weight: 600;
    cursor: pointer;
    transition:
      background-color var(--dur-fast) var(--ease-editorial),
      border-color var(--dur-fast) var(--ease-editorial);
  }

  .demo-chip-btn:hover {
    background-color: #19484a;
    border-color: #f0c36d;
    color: #f0c36d;
  }

  /* Right Panel: Warm Cream Full-Bleed Interactive Character Stage */
  .auth-visual-column {
    background-color: #f5eedc;
    border-inline-start: 1px solid var(--border-hairline);
    display: flex;
    align-items: center;
    justify-content: center;
    padding: clamp(2rem, 4vw, 3.5rem);
    min-width: 0;
    overflow: hidden;
  }

  .mascot-stage-inner {
    width: 100%;
    max-width: 540px;
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 1.5rem;
  }

  .mascot-svg {
    width: 100%;
    height: auto;
    display: block;
    overflow: visible;
  }

  .char-group {
    transition: transform 240ms cubic-bezier(0.22, 1, 0.36, 1);
    transform-box: fill-box;
    transform-origin: center bottom;
  }

  .char-book {
    transform-box: view-box;
    transform-origin: 0 0;
  }

  .pupil {
    transition:
      cx 150ms cubic-bezier(0.22, 1, 0.36, 1),
      cy 150ms cubic-bezier(0.22, 1, 0.36, 1);
  }

  .mascot-caption {
    font-size: var(--text-xs);
    font-weight: 500;
    color: #455450;
    text-align: center;
    max-width: 42ch;
    min-height: 2.8em;
    line-height: 1.5;
  }

  @keyframes mascot-enter {
    from {
      opacity: 0;
      transform: translateY(22px) scale(0.96);
    }
    to {
      opacity: 1;
      transform: translateY(0) scale(1);
    }
  }

  @keyframes mascot-shake {
    0%,
    100% {
      transform: translateX(0);
    }
    20% {
      transform: translateX(-8px);
    }
    40% {
      transform: translateX(7px);
    }
    60% {
      transform: translateX(-5px);
    }
    80% {
      transform: translateX(4px);
    }
  }

  @media (prefers-reduced-motion: no-preference) {
    .mascot-svg {
      animation: mascot-enter 420ms cubic-bezier(0.22, 1, 0.36, 1) both;
    }

    .mascot-svg--error {
      animation: mascot-shake 360ms ease-in-out;
    }
  }

  @media (prefers-reduced-motion: reduce) {
    .char-group,
    .pupil,
    .mini-pupil {
      transition: none;
    }
  }

  @media (max-width: 960px) {
    .auth-split-stage {
      grid-template-columns: 1fr;
      min-height: auto;
    }

    .auth-visual-column {
      order: -1;
      border-inline-start: 0;
      border-block-end: 1px solid var(--border-hairline);
      padding: 1.25rem 1.25rem 1rem;
    }

    .mascot-stage-inner {
      max-width: 300px;
      gap: 0.45rem;
    }

    .mascot-svg {
      max-height: 205px;
    }

    .mascot-caption {
      min-height: auto;
    }

    .auth-form-column {
      padding: 1.75rem 1.25rem 2.75rem;
    }
  }

  @media (max-width: 560px) {
    .role-options {
      grid-template-columns: 1fr;
    }

    .demo-buttons {
      grid-template-columns: 1fr;
    }
  }

  .terms-consent-row {
    display: flex;
    align-items: flex-start;
    gap: 0.6rem;
    margin-block-start: 0.15rem;
    font-size: 0.84rem;
    line-height: 1.5;
    color: #e4efec;
  }

  .terms-consent-row input[type='checkbox'] {
    width: 1.15rem;
    height: 1.15rem;
    margin-block-start: 0.16rem;
    flex-shrink: 0;
    accent-color: #f0c36d;
    cursor: pointer;
  }

  .terms-consent-text {
    color: #e4efec;
  }

  .terms-consent-text label {
    cursor: pointer;
  }

  .terms-trigger-btn {
    padding: 0;
    border: 0;
    background: transparent;
    color: #f0c36d;
    font: inherit;
    font-weight: 700;
    text-decoration: underline;
    text-underline-offset: 3px;
    cursor: pointer;
    transition: color var(--dur-fast) var(--ease-editorial);
  }

  .terms-trigger-btn:hover {
    color: #f7f4ee;
  }

  .terms-trigger-btn:focus-visible {
    outline: 2px solid #f0c36d;
    outline-offset: 2px;
    border-radius: 2px;
  }

  .terms-dialog {
    width: min(680px, calc(100vw - 2rem));
    max-height: min(86svh, 760px);
    padding: 0;
    border: 1px solid var(--border-strong);
    border-radius: var(--radius-lg);
    background-color: var(--surface-paper);
    color: var(--ink-primary);
    box-shadow: 0 28px 64px -24px rgba(7, 26, 27, 0.55);
    margin: auto;
  }

  .terms-dialog[open] {
    display: flex;
    flex-direction: column;
  }

  .terms-dialog:modal {
    overscroll-behavior: contain;
  }

  .terms-dialog::backdrop {
    background-color: rgba(7, 26, 27, 0.62);
    backdrop-filter: blur(2px);
    overflow: hidden;
    overscroll-behavior: contain;
  }

  .terms-dialog-header {
    display: flex;
    align-items: flex-start;
    justify-content: space-between;
    gap: 1rem;
    padding: 1.25rem 1.4rem;
    background-color: var(--surface-parchment);
    border-block-end: 1px solid var(--border-hairline);
  }

  .terms-dialog-kicker {
    font-size: 0.72rem;
    letter-spacing: 0.08em;
    text-transform: uppercase;
    color: var(--accent-terracotta);
    font-weight: 600;
    margin: 0 0 0.25rem;
  }

  .terms-dialog-title {
    font-family: var(--font-display);
    font-size: 1.35rem;
    line-height: 1.2;
    color: var(--ink-primary);
    margin: 0;
  }

  .terms-dialog-meta {
    margin: 0.25rem 0 0;
    font-size: var(--text-xs);
    color: var(--ink-secondary);
  }

  .terms-close-btn {
    min-height: 44px;
    padding: 0.45rem 0.9rem;
    border-radius: var(--radius-sm);
    border: 1px solid var(--border-strong);
    background-color: var(--surface-white);
    color: var(--ink-primary);
    font: inherit;
    font-size: var(--text-xs);
    font-weight: 600;
    cursor: pointer;
    flex-shrink: 0;
  }

  .terms-close-btn:hover {
    border-color: var(--surface-teal);
    color: var(--surface-teal);
  }

  .terms-dialog-body {
    padding: 1.25rem 1.4rem;
    overflow-y: auto;
    display: flex;
    flex-direction: column;
    gap: 1.15rem;
  }

  .terms-article {
    padding: 0.9rem 1rem;
    border-radius: var(--radius-md);
    background-color: var(--surface-white);
    border: 1px solid var(--border-hairline);
  }

  .terms-article--highlight {
    border-color: var(--surface-teal);
    border-inline-start-width: 4px;
    background-color: var(--surface-canvas);
  }

  .terms-article h2 {
    font-family: var(--font-display);
    font-size: 1.05rem;
    line-height: 1.3;
    color: var(--ink-primary);
    margin: 0 0 0.45rem;
  }

  .terms-article p {
    margin: 0;
    font-size: var(--text-sm);
    line-height: 1.65;
    color: var(--ink-secondary);
  }

  .terms-article p + p {
    margin-block-start: 0.6rem;
  }

  .terms-dialog-footer {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    gap: 0.75rem;
    padding: 1rem 1.4rem;
    background-color: var(--surface-parchment);
    border-block-start: 1px solid var(--border-hairline);
  }

  .terms-fullpage-link {
    font-size: var(--text-xs);
    font-weight: 700;
    color: var(--surface-teal);
    text-decoration: underline;
    text-underline-offset: 3px;
  }

  .terms-footer-actions {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 0.5rem;
  }
</style>
