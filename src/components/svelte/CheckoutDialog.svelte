<script lang="ts">
  import { onMount } from 'svelte';
  import Icon from '@/components/icons/Icon.svelte';
  import {
    PLATFORM_FEE_PERCENT,
    PLATFORM_SUPPORT_EMAIL,
    PRICING_TYPES,
    type PricingType,
  } from '@/shared/constants/platform';
  import {
    calculatePaymentBreakdown,
    formatDateTimeIndonesia,
    formatRupiah,
  } from '@/shared/utils/formatters';
  import type { BankAccountConfig } from '@/modules/course/domain/Course';

  interface OrderSnapshot {
    id: number;
    orderCode: string;
    basePriceIdr: number;
    platformFeeIdr: number;
    amountIdr: number;
    bankName: string;
    bankAccountNumber: string;
    bankAccountHolder: string;
    buyerEmail: string;
    paymentProofSubmitted: boolean;
    paymentProofNote: string | null;
    paymentConfirmedAt: string | null;
  }

  interface Props {
    courseId: number;
    courseSlug: string;
    courseTitle: string;
    creatorName: string;
    pricingType: PricingType;
    priceIdr: number;
    bankAccounts: BankAccountConfig[];
    isLoggedIn: boolean;
    buyerEmail: string | null;
    isEnrolled: boolean;
    pendingOrder: OrderSnapshot | null;
  }

  let {
    courseId,
    courseSlug,
    courseTitle,
    creatorName,
    pricingType,
    priceIdr,
    bankAccounts,
    isLoggedIn,
    buyerEmail,
    isEnrolled,
    pendingOrder,
  }: Props = $props();

  const pricing = $derived(calculatePaymentBreakdown(priceIdr));

  let selectedBankNumber = $state<string>(bankAccounts[0]?.accountNumber || '');
  const activeBankAccount = $derived(
    bankAccounts.find((b) => b.accountNumber === selectedBankNumber) ??
      bankAccounts[0] ??
      null
  );

  let dialogEl: HTMLDialogElement | null = null;
  let submitting = $state(false);
  let errorMessage = $state('');
  let copied = $state(false);

  let activeOrder = $state<OrderSnapshot | null>(pendingOrder);
  let invoiceHtml = $state<string>('');
  let emailDeliveryStatus = $state<string>('');
  let showEmailPreview = $state(false);

  // Payment confirmation proof upload state
  let proofFile = $state<File | null>(null);
  let proofNote = $state(pendingOrder?.paymentProofNote || '');
  let uploadingProof = $state(false);
  let proofFeedback = $state('');
  let proofError = $state('');
  let proofInputEl = $state<HTMLInputElement | null>(null);

  onMount(() => {
    if (typeof window !== 'undefined' && window.location.hash === '#konfirmasi' && activeOrder) {
      openOrderConfirmationDialog(false);
    }
  });

  function openCheckoutModal() {
    if (!isLoggedIn) {
      window.location.href = `/masuk?redirect=${encodeURIComponent(`/pelatihan/${courseSlug}`)}`;
      return;
    }
    errorMessage = '';
    proofError = '';
    proofFeedback = '';
    dialogEl?.showModal();
  }

  function closeModal() {
    dialogEl?.close();
  }

  async function handleFreeEnroll() {
    if (!isLoggedIn) {
      window.location.href = `/masuk?redirect=${encodeURIComponent(`/pelatihan/${courseSlug}`)}`;
      return;
    }
    submitting = true;
    errorMessage = '';
    try {
      const res = await fetch('/api/orders', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          courseId,
          selectedBankAccountNumber: activeBankAccount?.accountNumber,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Gagal mendaftar kelas gratis.');
      }
      window.location.href = `/belajar/${courseSlug}`;
    } catch (err) {
      errorMessage = err instanceof Error ? err.message : 'Terjadi kesalahan saat mendaftar.';
    } finally {
      submitting = false;
    }
  }

  async function handlePaidCheckout() {
    submitting = true;
    errorMessage = '';
    proofError = '';
    proofFeedback = '';
    try {
      const res = await fetch('/api/orders', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          courseId,
          selectedBankAccountNumber: activeBankAccount?.accountNumber,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Gagal membuat pesanan pembayaran.');
      }

      if (data.mode === 'ALREADY_ENROLLED' || data.mode === 'ENROLLED_FREE') {
        window.location.href = `/belajar/${courseSlug}`;
        return;
      }

      activeOrder = {
        id: data.order.id,
        orderCode: data.order.orderCode,
        basePriceIdr: data.order.basePriceIdr,
        platformFeeIdr: data.order.platformFeeIdr,
        amountIdr: data.order.amountIdr,
        bankName: data.order.bankName,
        bankAccountNumber: data.order.bankAccountNumber,
        bankAccountHolder: data.order.bankAccountHolder,
        buyerEmail: data.order.buyerEmail,
        paymentProofSubmitted: Boolean(data.order.paymentProofUrl),
        paymentProofNote: data.order.paymentProofNote ?? null,
        paymentConfirmedAt: data.order.paymentConfirmedAt ?? null,
      };
      invoiceHtml = data.emailLog?.htmlBody || '';
      emailDeliveryStatus = data.emailLog?.deliveryStatus || 'PREVIEW_ONLY';
      showEmailPreview = false;
    } catch (err) {
      errorMessage = err instanceof Error ? err.message : 'Gagal memproses pembayaran.';
    } finally {
      submitting = false;
    }
  }

  async function openOrderConfirmationDialog(openPreviewByDefault: boolean) {
    if (!activeOrder) return;
    errorMessage = '';
    proofError = '';
    proofFeedback = '';
    showEmailPreview = openPreviewByDefault;
    dialogEl?.showModal();

    if (!invoiceHtml) {
      submitting = true;
      try {
        const res = await fetch(`/api/orders/${activeOrder.id}/email`);
        const data = await res.json();
        if (res.ok && data.emailLog) {
          invoiceHtml = data.emailLog.htmlBody;
          emailDeliveryStatus = data.emailLog.deliveryStatus;
        }
      } finally {
        submitting = false;
      }
    }
  }

  function handleProofFileChange(event: Event) {
    const input = event.currentTarget as HTMLInputElement;
    proofFile = input.files?.[0] ?? null;
    proofError = '';
  }

  async function handleProofUpload(event: SubmitEvent) {
    event.preventDefault();
    if (!activeOrder) return;
    if (!proofFile) {
      proofError = 'Pilih file bukti transfer (JPG, PNG, WebP, atau PDF) terlebih dahulu.';
      return;
    }

    uploadingProof = true;
    proofError = '';
    proofFeedback = '';

    try {
      const formData = new FormData();
      formData.append('proof', proofFile);
      if (proofNote.trim()) {
        formData.append('note', proofNote.trim());
      }

      const res = await fetch(`/api/orders/${activeOrder.id}/confirm-proof`, {
        method: 'POST',
        body: formData,
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Gagal mengunggah bukti transfer.');
      }

      const wasUpdated = activeOrder.paymentProofSubmitted;
      activeOrder = {
        ...activeOrder,
        paymentProofSubmitted: true,
        paymentProofNote: data.order.paymentProofNote ?? null,
        paymentConfirmedAt: data.order.paymentConfirmedAt ?? new Date().toISOString(),
      };
      proofFile = null;
      if (proofInputEl) {
        proofInputEl.value = '';
      }
      proofFeedback = wasUpdated
        ? `Bukti transfer berhasil diperbarui dan email pemberitahuan telah dikirim ke ${PLATFORM_SUPPORT_EMAIL}. Admin akan memeriksa mutasi rekening Anda.`
        : `Bukti transfer berhasil dikirim dan email pemberitahuan telah dikirim ke ${PLATFORM_SUPPORT_EMAIL}. Admin akan memeriksa mutasi rekening dan mengaktifkan akses kelas Anda.`;
    } catch (err) {
      proofError = err instanceof Error ? err.message : 'Gagal mengirim bukti transfer.';
    } finally {
      uploadingProof = false;
    }
  }

  async function copyAccountNumber(accountNumber: string) {
    try {
      await navigator.clipboard.writeText(accountNumber);
      copied = true;
      setTimeout(() => {
        copied = false;
      }, 2000);
    } catch {
      copied = false;
    }
  }
</script>

<div id="konfirmasi" class="checkout-card">
  <div class="checkout-price-row">
    <span class="price-kicker">Biaya Pelatihan</span>
    <span class="price-amount mono" class:price-amount--free={pricingType === PRICING_TYPES.FREE}>
      {pricingType === PRICING_TYPES.FREE
        ? 'Gratis'
        : formatRupiah(pricing.totalPayableIdr)}
    </span>

    {#if pricingType === PRICING_TYPES.PAID}
      <dl class="fee-breakdown">
        <div>
          <dt>Harga Pelatihan</dt>
          <dd class="mono">{formatRupiah(pricing.basePriceIdr)}</dd>
        </div>
        <div>
          <dt>Biaya Aplikasi ({PLATFORM_FEE_PERCENT}%)</dt>
          <dd class="mono">{formatRupiah(pricing.platformFeeIdr)}</dd>
        </div>
        <div class="fee-breakdown-total">
          <dt>Total Dibayar Peserta</dt>
          <dd class="mono">{formatRupiah(pricing.totalPayableIdr)}</dd>
        </div>
      </dl>
    {/if}
  </div>

  {#if isEnrolled}
    <div class="alert alert-success">
      Akses penuh Anda untuk pelatihan ini sudah aktif.
    </div>
    <a href={`/belajar/${courseSlug}`} class="btn btn-primary full-btn">
      <Icon name="play-frame" size={18} />
      Lanjutkan Belajar
    </a>
  {:else if pricingType === PRICING_TYPES.FREE}
    <p class="checkout-note">
      Seluruh materi video dapat diakses gratis dan sertifikat kelulusan otomatis diterbitkan setelah modul selesai.
    </p>
    {#if errorMessage}
      <div class="alert alert-error" role="alert">{errorMessage}</div>
    {/if}
    <button
      type="button"
      class="btn btn-primary full-btn"
      disabled={submitting}
      onclick={handleFreeEnroll}
    >
      <Icon name="unlock-preview" size={18} />
      {submitting ? 'Mengaktifkan akses...' : 'Daftar & Mulai Belajar Gratis'}
    </button>
  {:else}
    {#if activeOrder}
      <div class={`alert ${activeOrder.paymentProofSubmitted ? 'alert-success' : 'alert-info'}`}>
        <strong>Pesanan {activeOrder.orderCode}</strong>
        {#if activeOrder.paymentProofSubmitted}
          sudah dilengkapi bukti transfer ({activeOrder.paymentConfirmedAt
            ? formatDateTimeIndonesia(activeOrder.paymentConfirmedAt)
            : 'baru saja'}) dan sedang menunggu verifikasi Admin.
        {:else}
          sebesar <strong class="mono">{formatRupiah(activeOrder.amountIdr)}</strong> menunggu transfer ke rekening resmi Admin. Unggah bukti transfer agar Admin segera memverifikasi.
        {/if}
      </div>

      <div class="pending-actions">
        <button
          type="button"
          class="btn btn-accent full-btn"
          onclick={() => openOrderConfirmationDialog(false)}
        >
          <Icon name="upload-video" size={18} />
          {activeOrder.paymentProofSubmitted
            ? 'Lihat / Ganti Bukti Transfer'
            : 'Konfirmasi & Unggah Bukti Transfer'}
        </button>

        <button
          type="button"
          class="btn btn-secondary full-btn"
          onclick={() => openOrderConfirmationDialog(true)}
        >
          <Icon name="invoice-mail" size={18} />
          Lihat Instruksi Transfer &amp; Email
        </button>

        <p class="admin-contact-hint">
          Butuh bantuan verifikasi? Hubungi email
          <a
            href={`mailto:${PLATFORM_SUPPORT_EMAIL}?subject=${encodeURIComponent(`Konfirmasi Pembayaran ${activeOrder.orderCode}`)}`}
            class="contact-mail-link mono"
          >
            {PLATFORM_SUPPORT_EMAIL}
          </a>
        </p>
      </div>
    {:else}
      {#if bankAccounts.length > 0}
        <div class="bank-summary">
          <div class="bank-summary-head">
            <Icon name="bank-ledger" size={17} />
            <span>
              {bankAccounts.length > 1
                ? `${bankAccounts.length} Pilihan Rekening Resmi Admin`
                : 'Transfer ke Rekening Resmi Admin'}
            </span>
          </div>
          {#if bankAccounts.length > 1}
            <p class="bank-meta">
              <strong>{bankAccounts.map((b) => b.bankName).join(' · ')}</strong>
            </p>
          {:else if activeBankAccount}
            <p class="bank-meta">
              <strong>{activeBankAccount.bankName}</strong> · a.n. {activeBankAccount.accountHolderName}
            </p>
          {/if}
          <p class="bank-caption">
            Transfer masuk ke rekening resmi Admin dan diverifikasi langsung oleh Admin. Setelah bayar, Anda dapat langsung mengunggah bukti transfer di halaman ini.
          </p>
        </div>
      {:else}
        <div class="alert alert-error" role="alert">
          Rekening resmi Admin belum dikonfigurasi. Silakan hubungi Admin platform.
        </div>
      {/if}

      <button
        type="button"
        class="btn btn-accent full-btn"
        disabled={bankAccounts.length === 0}
        onclick={openCheckoutModal}
      >
        <Icon name="invoice-mail" size={18} />
        Beli Pelatihan
      </button>
    {/if}
  {/if}

  <ul class="guarantee-list">
    <li>
      <Icon name="play-frame" size={16} />
      <span>
        {pricingType === PRICING_TYPES.FREE
          ? 'Akses langsung seluruh video modul tanpa biaya'
          : 'Akses seluruh video modul setelah pembayaran diverifikasi Admin'}
      </span>
    </li>
    <li>
      <Icon name="seal-certificate" size={16} />
      <span>Sertifikat resmi dapat diunduh setelah menuntaskan akhir modul</span>
    </li>
    <li>
      <Icon name="verify-check" size={16} />
      <span>Pembayaran terpusat melalui rekening resmi Admin dengan konfirmasi bukti transfer</span>
    </li>
  </ul>
</div>

<dialog
  bind:this={dialogEl}
  class="cendekia-dialog cendekia-dialog--wide"
  aria-labelledby="checkout-dialog-title"
>
  <div class="dialog-header">
    <div>
      <h1 id="checkout-dialog-title" class="dialog-title">
        {activeOrder ? 'Instruksi Transfer & Konfirmasi Pembayaran' : 'Konfirmasi Pembayaran Pelatihan'}
      </h1>
      <p class="dialog-sub">{courseTitle}</p>
    </div>
    <button
      type="button"
      class="btn btn-secondary btn-sm"
      onclick={closeModal}
      aria-label="Tutup jendela pembayaran"
    >
      <Icon name="close-mark" size={16} />
      Tutup
    </button>
  </div>

  <div class="dialog-body">
    {#if errorMessage}
      <div class="alert alert-error" role="alert">{errorMessage}</div>
    {/if}

    {#if !activeOrder}
      <div class="confirm-grid">
        <div class="confirm-box">
          <h2>Ringkasan Pembayaran</h2>
          <dl class="detail-list">
            <div>
              <dt>Pelatihan</dt>
              <dd>{courseTitle}</dd>
            </div>
            <div>
              <dt>Pengajar / Creator</dt>
              <dd>{creatorName}</dd>
            </div>
            <div>
              <dt>Email Penerima Tagihan</dt>
              <dd class="mono">{buyerEmail}</dd>
            </div>
            <div>
              <dt>Harga Pelatihan</dt>
              <dd class="mono">{formatRupiah(pricing.basePriceIdr)}</dd>
            </div>
            <div>
              <dt>Biaya Aplikasi ({PLATFORM_FEE_PERCENT}%)</dt>
              <dd class="mono">{formatRupiah(pricing.platformFeeIdr)}</dd>
            </div>
            <div>
              <dt>Total Pembayaran</dt>
              <dd class="mono total-figure">{formatRupiah(pricing.totalPayableIdr)}</dd>
            </div>
          </dl>
        </div>

        {#if activeBankAccount}
          <div class="confirm-box confirm-box--dark">
            <h2>
              {bankAccounts.length > 1
                ? 'Pilih Rekening Resmi Admin'
                : 'Rekening Transfer Resmi Admin'}
            </h2>
            {#if bankAccounts.length > 1}
              <fieldset class="bank-choice-fieldset">
                <legend class="visually-hidden">Pilih rekening resmi Admin</legend>
                {#each bankAccounts as bank (bank.accountNumber)}
                  <label
                    class="bank-choice-option"
                    class:bank-choice-option--active={activeBankAccount.accountNumber === bank.accountNumber}
                  >
                    <input
                      type="radio"
                      name="checkout_bank_choice"
                      value={bank.accountNumber}
                      checked={activeBankAccount.accountNumber === bank.accountNumber}
                      onchange={() => (selectedBankNumber = bank.accountNumber)}
                    />
                    <div>
                      <strong class="bank-choice-name">{bank.bankName}</strong>
                      <div class="mono bank-choice-num">{bank.accountNumber}</div>
                      <div class="bank-choice-holder">a.n. {bank.accountHolderName}</div>
                    </div>
                  </label>
                {/each}
              </fieldset>
            {:else}
              <dl class="detail-list detail-list--dark">
                <div>
                  <dt>Nama Bank</dt>
                  <dd>{activeBankAccount.bankName}</dd>
                </div>
                <div>
                  <dt>Nomor Rekening</dt>
                  <dd class="mono account-num">{activeBankAccount.accountNumber}</dd>
                </div>
                <div>
                  <dt>Atas Nama</dt>
                  <dd>{activeBankAccount.accountHolderName}</dd>
                </div>
              </dl>
            {/if}
          </div>
        {/if}
      </div>

      <p class="checkout-disclaimer">
        Dengan menekan tombol bayar di bawah, pesanan dibuat dengan rincian harga pelatihan ditambah biaya aplikasi {PLATFORM_FEE_PERCENT}%. Sistem mengirim email tagihan resmi ke <strong>{buyerEmail}</strong>. Setelah transfer ke rekening Admin, unggah bukti transfer langsung di jendela ini agar Admin segera memverifikasi dan membuka akses kelas Anda.
      </p>
    {:else}
      <div class="alert alert-success">
        <strong>Pesanan {activeOrder.orderCode} aktif.</strong>
        {#if emailDeliveryStatus === 'SENT'}
          Email tagihan resmi telah dikirim ke <strong>{activeOrder.buyerEmail}</strong>.
        {:else}
          Instruksi transfer resmi telah dicatat untuk <strong>{activeOrder.buyerEmail}</strong>.
        {/if}
      </div>

      <div class="transfer-panel">
        <div>
          <span class="transfer-label">Bank Tujuan Resmi Admin</span>
          <strong>{activeOrder.bankName}</strong>
        </div>
        <div>
          <span class="transfer-label">Nomor Rekening Admin</span>
          <div class="account-copy-row">
            <strong class="mono transfer-account">{activeOrder.bankAccountNumber}</strong>
            <button
              type="button"
              class="btn btn-on-dark btn-sm"
              onclick={() => copyAccountNumber(activeOrder!.bankAccountNumber)}
            >
              <Icon name="copy-clip" size={15} />
              {copied ? 'Tersalin' : 'Salin'}
            </button>
          </div>
        </div>
        <div>
          <span class="transfer-label">Atas Nama</span>
          <strong>{activeOrder.bankAccountHolder}</strong>
        </div>
        <div>
          <span class="transfer-label">Total Transfer (termasuk biaya aplikasi {PLATFORM_FEE_PERCENT}%)</span>
          <strong class="mono transfer-amount">{formatRupiah(activeOrder.amountIdr)}</strong>
          {#if activeOrder.platformFeeIdr > 0}
            <div class="transfer-breakdown mono">
              Harga {formatRupiah(activeOrder.basePriceIdr)} + Fee {formatRupiah(activeOrder.platformFeeIdr)}
            </div>
          {/if}
        </div>
      </div>

      <!-- Konfirmasi Pembayaran & Upload Bukti Transfer -->
      <section class="proof-panel" aria-labelledby="proof-upload-heading">
        <div class="proof-panel-head">
          <div>
            <h2 id="proof-upload-heading">Konfirmasi Pembayaran ke Admin</h2>
            <p>
              Sudah transfer? Unggah foto/screenshot bukti transfer bank atau PDF resi agar Admin langsung memverifikasi pesanan Anda.
            </p>
          </div>
          {#if activeOrder.paymentProofSubmitted}
            <a
              href={`/api/orders/${activeOrder.id}/proof`}
              target="_blank"
              rel="noopener noreferrer"
              class="btn btn-secondary btn-sm"
            >
              <Icon name="eye-open" size={15} />
              Lihat Bukti Terkirim
            </a>
          {/if}
        </div>

        {#if proofFeedback}
          <div class="alert alert-success" role="status" aria-live="polite">{proofFeedback}</div>
        {/if}
        {#if proofError}
          <div class="alert alert-error" role="alert">{proofError}</div>
        {/if}

        {#if activeOrder.paymentProofSubmitted && !proofFeedback}
          <div class="proof-existing-status">
            <Icon name="verify-check" size={16} />
            <span>
              Bukti transfer sudah diterima pada{' '}
              <strong>
                {activeOrder.paymentConfirmedAt
                  ? formatDateTimeIndonesia(activeOrder.paymentConfirmedAt)
                  : 'baru saja'}
              </strong>.
              {#if activeOrder.paymentProofNote}
                Catatan: "{activeOrder.paymentProofNote}".
              {/if}
              Anda dapat mengunggah file baru jika ingin memperbarui bukti transfer.
            </span>
          </div>
        {/if}

        <form class="proof-form" onsubmit={handleProofUpload}>
          <div class="proof-form-grid">
            <div class="field">
              <label for="payment-proof-file">
                File Bukti Transfer Bank <span class="req-mark" aria-hidden="true">*</span>
              </label>
              <input
                bind:this={proofInputEl}
                id="payment-proof-file"
                name="proof"
                type="file"
                accept="image/jpeg,image/png,image/webp,application/pdf"
                class="input proof-file-input"
                aria-describedby="payment-proof-file-hint"
                required
                onchange={handleProofFileChange}
              />
              <span id="payment-proof-file-hint" class="field-hint">
                JPG, PNG, WebP, atau PDF · Maks. 5 MB
              </span>
            </div>

            <div class="field">
              <label for="payment-proof-note">Catatan Pengirim (opsional)</label>
              <input
                id="payment-proof-note"
                name="note"
                type="text"
                maxlength="300"
                class="input"
                placeholder="Misal: BCA a.n. Budi, pukul 14.20"
                bind:value={proofNote}
              />
            </div>
          </div>

          <div class="proof-actions">
            <button type="submit" class="btn btn-primary" disabled={uploadingProof}>
              <Icon name="upload-video" size={16} />
              {uploadingProof
                ? 'Mengunggah Bukti Transfer...'
                : activeOrder.paymentProofSubmitted
                  ? 'Perbarui Bukti Transfer'
                  : 'Kirim Bukti Transfer ke Admin'}
            </button>
          </div>
        </form>

        <p class="admin-contact-footer">
          Butuh bantuan terkait pembayaran? Hubungi Admin melalui email
          <a
            href={`mailto:${PLATFORM_SUPPORT_EMAIL}?subject=${encodeURIComponent(`Konfirmasi Pembayaran ${activeOrder.orderCode}`)}`}
            class="contact-mail-link mono"
          >
            {PLATFORM_SUPPORT_EMAIL}
          </a>.
        </p>
      </section>

      {#if invoiceHtml}
        <div class="email-preview-toggle">
          <button
            type="button"
            class="btn btn-secondary btn-sm"
            onclick={() => (showEmailPreview = !showEmailPreview)}
          >
            <Icon name="invoice-mail" size={16} />
            {showEmailPreview
              ? 'Sembunyikan Pratinjau Email Tagihan'
              : 'Lihat Pratinjau Email Tagihan Profesional'}
          </button>
        </div>

        {#if showEmailPreview}
          <div class="email-frame-wrap">
            <iframe
              title="Pratinjau Email Instruksi Pembayaran"
              srcdoc={invoiceHtml}
              class="email-preview-iframe"
              sandbox=""
            ></iframe>
          </div>
        {/if}
      {/if}
    {/if}
  </div>

  <div class="dialog-footer">
    {#if !activeOrder}
      <button type="button" class="btn btn-secondary" onclick={closeModal}>Batal</button>
      <button
        type="button"
        class="btn btn-accent"
        disabled={submitting || !activeBankAccount}
        onclick={handlePaidCheckout}
      >
        <Icon name="invoice-mail" size={17} />
        {submitting
          ? 'Mengirim Email Tagihan...'
          : `Beli Sekarang`}
      </button>
    {:else}
      <button type="button" class="btn btn-secondary" onclick={closeModal}>Tutup</button>
      <a href="/belajar" class="btn btn-primary">Pantau Status di Pelatihan Saya</a>
    {/if}
  </div>
</dialog>

<style>
  .checkout-card {
    background-color: var(--surface-paper);
    border: 1px solid var(--border-hairline);
    border-radius: var(--radius-lg);
    padding: 1.5rem;
    box-shadow: var(--shadow-card);
    display: flex;
    flex-direction: column;
    gap: 1.1rem;
  }

  .checkout-price-row {
    display: flex;
    flex-direction: column;
    gap: 0.35rem;
    padding-block-end: 1rem;
    border-block-end: 1px solid var(--border-hairline);
  }

  .price-kicker {
    font-size: var(--text-xs);
    text-transform: uppercase;
    letter-spacing: 0.06em;
    color: var(--ink-secondary);
    font-weight: 700;
  }

  .price-amount {
    font-size: 1.95rem;
    font-weight: 700;
    color: var(--ink-primary);
    line-height: 1.15;
  }

  .price-amount--free {
    color: var(--status-verified);
  }

  .fee-breakdown {
    margin: 0.55rem 0 0;
    padding: 0.7rem 0.85rem;
    border-radius: var(--radius-md);
    background-color: var(--surface-canvas);
    border: 1px solid var(--border-hairline);
    display: flex;
    flex-direction: column;
    gap: 0.35rem;
  }

  .fee-breakdown > div {
    display: flex;
    align-items: baseline;
    justify-content: space-between;
    gap: 0.75rem;
    font-size: var(--text-xs);
  }

  .fee-breakdown dt {
    color: var(--ink-secondary);
  }

  .fee-breakdown dd {
    margin: 0;
    font-weight: 600;
    color: var(--ink-primary);
  }

  .fee-breakdown-total {
    padding-block-start: 0.4rem;
    margin-block-start: 0.15rem;
    border-block-start: 1px dashed var(--border-strong);
  }

  .fee-breakdown-total dt {
    font-weight: 700;
    color: var(--ink-primary);
  }

  .fee-breakdown-total dd {
    font-weight: 700;
    color: var(--accent-terracotta);
  }

  .checkout-note {
    font-size: var(--text-sm);
    color: var(--ink-secondary);
  }

  .full-btn {
    width: 100%;
  }

  .pending-actions {
    display: flex;
    flex-direction: column;
    gap: 0.6rem;
  }

  .admin-contact-hint {
    margin: 0.25rem 0 0;
    font-size: var(--text-xs);
    color: var(--ink-secondary);
    line-height: 1.5;
  }

  .contact-mail-link {
    color: var(--accent-terracotta);
    font-weight: 600;
    text-decoration: underline;
    text-underline-offset: 2px;
  }

  .contact-mail-link:hover {
    color: var(--accent-terracotta-hover);
  }

  .req-mark {
    color: var(--accent-terracotta);
    font-weight: 700;
  }

  .bank-summary {
    padding: 0.9rem 1rem;
    background-color: var(--surface-parchment);
    border: 1px solid var(--border-hairline);
    border-radius: var(--radius-md);
    display: flex;
    flex-direction: column;
    gap: 0.3rem;
  }

  .bank-summary-head {
    display: flex;
    align-items: center;
    gap: 0.45rem;
    font-size: var(--text-xs);
    font-weight: 700;
    text-transform: uppercase;
    letter-spacing: 0.04em;
    color: var(--surface-teal);
  }

  .bank-meta {
    font-size: var(--text-sm);
    color: var(--ink-primary);
  }

  .bank-caption {
    font-size: var(--text-xs);
    color: var(--ink-secondary);
  }

  .guarantee-list {
    list-style: none;
    margin: 0;
    padding: 1rem 0 0;
    border-block-start: 1px solid var(--border-hairline);
    display: flex;
    flex-direction: column;
    gap: 0.65rem;
    font-size: var(--text-xs);
    color: var(--ink-secondary);
  }

  .guarantee-list li {
    display: flex;
    align-items: flex-start;
    gap: 0.5rem;
  }

  .dialog-title {
    font-size: 1.35rem;
    line-height: 1.25;
  }

  .dialog-sub {
    font-size: var(--text-sm);
    color: var(--ink-secondary);
    margin-block-start: 0.2rem;
  }

  .confirm-grid {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 1rem;
    margin-block-end: 1.15rem;
  }

  .confirm-box {
    min-width: 0;
    overflow-wrap: anywhere;
    padding: 1.1rem;
    border-radius: var(--radius-md);
    background-color: var(--surface-canvas);
    border: 1px solid var(--border-hairline);
  }

  .confirm-box h2 {
    font-family: var(--font-body);
    font-size: var(--text-xs);
    text-transform: uppercase;
    letter-spacing: 0.06em;
    color: var(--ink-secondary);
    margin-block-end: 0.85rem;
  }

  .confirm-box--dark {
    background-color: var(--surface-teal);
    border-color: var(--surface-teal);
    color: var(--ink-on-teal);
  }

  .confirm-box--dark h2 {
    color: var(--accent-gold-dark);
  }

  .detail-list {
    margin: 0;
    display: flex;
    flex-direction: column;
    gap: 0.65rem;
  }

  .detail-list dt {
    font-size: var(--text-xs);
    color: var(--ink-secondary);
  }

  .detail-list dd {
    margin: 0.1rem 0 0;
    font-size: var(--text-sm);
    font-weight: 600;
  }

  .detail-list--dark dt {
    color: var(--ink-muted-on-teal);
  }

  .detail-list--dark dd {
    color: var(--ink-on-teal);
  }

  .total-figure {
    font-size: 1.2rem !important;
    color: var(--accent-terracotta);
  }

  .account-num {
    font-size: 1.1rem !important;
    color: var(--accent-gold-dark) !important;
  }

  .bank-choice-fieldset {
    border: 0;
    padding: 0;
    margin: 0;
    display: flex;
    flex-direction: column;
    gap: 0.55rem;
  }

  .bank-choice-option {
    display: flex;
    align-items: flex-start;
    gap: 0.6rem;
    padding: 0.65rem 0.75rem;
    border-radius: var(--radius-sm);
    border: 1px solid var(--border-on-teal);
    background-color: var(--surface-teal-deep);
    cursor: pointer;
  }

  .bank-choice-option--active {
    border-color: var(--accent-gold-dark);
  }

  .bank-choice-option input {
    margin-block-start: 0.2rem;
    accent-color: var(--accent-gold-dark);
  }

  .bank-choice-name {
    display: block;
    font-size: var(--text-sm);
    color: var(--ink-on-teal);
  }

  .bank-choice-num {
    font-size: 0.92rem;
    font-weight: 700;
    color: var(--accent-gold-dark);
  }

  .bank-choice-holder {
    font-size: var(--text-xs);
    color: var(--ink-muted-on-teal);
  }

  .checkout-disclaimer {
    font-size: var(--text-sm);
    color: var(--ink-secondary);
  }

  .transfer-panel {
    margin-block: 1.1rem;
    padding: 1.2rem;
    border-radius: var(--radius-md);
    background-color: var(--surface-teal);
    color: var(--ink-on-teal);
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 1rem;
  }

  .transfer-panel > div {
    min-width: 0;
    overflow-wrap: anywhere;
  }

  .transfer-label {
    display: block;
    font-size: var(--text-xs);
    color: var(--ink-muted-on-teal);
    margin-block-end: 0.2rem;
  }

  .account-copy-row {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 0.6rem;
  }

  .transfer-account,
  .transfer-amount {
    font-size: 1.15rem;
    color: var(--accent-gold-dark);
  }

  .transfer-breakdown {
    font-size: 0.74rem;
    color: var(--ink-muted-on-teal);
    margin-block-start: 0.2rem;
  }

  .proof-panel {
    container-type: inline-size;
    padding: 1.15rem;
    border-radius: var(--radius-md);
    background-color: var(--surface-canvas);
    border: 1px solid var(--border-strong);
    margin-block-end: 1.1rem;
    display: flex;
    flex-direction: column;
    gap: 0.85rem;
  }

  .proof-panel-head {
    display: flex;
    flex-wrap: wrap;
    align-items: flex-start;
    justify-content: space-between;
    gap: 0.75rem;
  }

  .proof-panel-head h2 {
    font-family: var(--font-body);
    font-size: 0.98rem;
    font-weight: 700;
    color: var(--ink-primary);
    margin: 0 0 0.2rem;
  }

  .proof-panel-head p {
    margin: 0;
    font-size: var(--text-xs);
    color: var(--ink-secondary);
    max-width: 56ch;
  }

  .proof-existing-status {
    display: flex;
    align-items: flex-start;
    gap: 0.5rem;
    padding: 0.75rem 0.9rem;
    border-radius: var(--radius-sm);
    background-color: var(--status-verified-bg);
    border: 1px solid #b5decb;
    color: var(--status-verified);
    font-size: var(--text-xs);
    line-height: 1.5;
  }

  .proof-form {
    display: flex;
    flex-direction: column;
    gap: 0.85rem;
  }

  .proof-form-grid {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 0.85rem 1rem;
    align-items: start;
  }

  .proof-form-grid .field {
    margin-block-end: 0;
    min-width: 0;
  }

  .proof-form-grid .field label {
    line-height: 1.35;
  }

  .proof-file-input {
    display: block;
    width: 100%;
    max-width: 100%;
    min-width: 0;
    height: 48px;
    padding: 0.42rem 0.65rem;
    font-size: var(--text-sm);
    line-height: 1.4;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .proof-file-input::file-selector-button {
    font: inherit;
    font-size: var(--text-xs);
    font-weight: 600;
    color: var(--ink-primary);
    background-color: var(--surface-parchment);
    border: 1px solid var(--border-strong);
    border-radius: var(--radius-sm);
    padding: 0.36rem 0.7rem;
    margin-inline-end: 0.6rem;
    cursor: pointer;
  }

  .proof-file-input::file-selector-button:hover {
    background-color: var(--border-hairline);
  }

  @container (max-width: 580px) {
    .proof-form-grid {
      grid-template-columns: 1fr;
    }
  }

  .proof-actions {
    display: flex;
    flex-wrap: wrap;
    gap: 0.65rem;
    align-items: center;
  }

  .admin-contact-footer {
    margin: 0;
    padding-block-start: 0.65rem;
    border-block-start: 1px solid var(--border-hairline);
    font-size: var(--text-xs);
    color: var(--ink-secondary);
  }

  .email-preview-toggle {
    margin-block-end: 0.9rem;
  }

  .email-frame-wrap {
    border: 1px solid var(--border-strong);
    border-radius: var(--radius-md);
    overflow: hidden;
    background-color: var(--surface-canvas);
  }

  .email-preview-iframe {
    width: 100%;
    height: 460px;
    border: 0;
    display: block;
  }

  @media (max-width: 680px) {
    .confirm-grid,
    .transfer-panel,
    .proof-form-grid {
      grid-template-columns: 1fr;
    }

    .proof-panel,
    .transfer-panel {
      padding: 0.95rem;
    }
  }

  @media (max-width: 520px) {
    .proof-actions .btn {
      width: 100%;
    }
  }
</style>
