<script lang="ts">
  import Icon from '@/components/icons/Icon.svelte';
  import { PRICING_TYPES, type PricingType } from '@/shared/constants/platform';
  import { formatRupiah } from '@/shared/utils/formatters';
  import type { BankAccountConfig } from '@/modules/course/domain/Course';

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
    pendingOrderCode: string | null;
    pendingOrderId: number | null;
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
    pendingOrderCode,
    pendingOrderId,
  }: Props = $props();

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

  let createdOrder = $state<{
    id: number;
    orderCode: string;
    amountIdr: number;
    bankName: string;
    bankAccountNumber: string;
    bankAccountHolder: string;
    buyerEmail: string;
  } | null>(null);

  let invoiceHtml = $state<string>('');
  let emailDeliveryStatus = $state<string>('');
  let showEmailPreview = $state(false);

  function openCheckoutModal() {
    if (!isLoggedIn) {
      window.location.href = `/masuk?redirect=${encodeURIComponent(`/pelatihan/${courseSlug}`)}`;
      return;
    }
    errorMessage = '';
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

      createdOrder = data.order;
      invoiceHtml = data.emailLog?.htmlBody || '';
      emailDeliveryStatus = data.emailLog?.deliveryStatus || 'PREVIEW_ONLY';
      showEmailPreview = false;
    } catch (err) {
      errorMessage = err instanceof Error ? err.message : 'Gagal memproses pembayaran.';
    } finally {
      submitting = false;
    }
  }

  async function openExistingPendingEmail() {
    if (!pendingOrderId) return;
    errorMessage = '';
    dialogEl?.showModal();
    submitting = true;
    try {
      const res = await fetch(`/api/orders/${pendingOrderId}/email`);
      const data = await res.json();
      if (res.ok && data.emailLog) {
        invoiceHtml = data.emailLog.htmlBody;
        emailDeliveryStatus = data.emailLog.deliveryStatus;
        if (activeBankAccount) {
          createdOrder = {
            id: pendingOrderId,
            orderCode: pendingOrderCode || '',
            amountIdr: priceIdr,
            bankName: activeBankAccount.bankName,
            bankAccountNumber: activeBankAccount.accountNumber,
            bankAccountHolder: activeBankAccount.accountHolderName,
            buyerEmail: buyerEmail || '',
          };
        }
        showEmailPreview = true;
      }
    } finally {
      submitting = false;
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

<div class="checkout-card">
  <div class="checkout-price-row">
    <span class="price-kicker">Biaya Pelatihan</span>
    <span class="price-amount mono" class:price-amount--free={pricingType === PRICING_TYPES.FREE}>
      {formatRupiah(priceIdr)}
    </span>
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
    {#if pendingOrderCode}
      <div class="alert alert-info">
        <strong>Pesanan {pendingOrderCode}</strong> sedang menunggu verifikasi manual dari pemilik kelas.
      </div>
      <div class="pending-actions">
        <button type="button" class="btn btn-accent full-btn" onclick={openExistingPendingEmail}>
          <Icon name="invoice-mail" size={18} />
          Lihat Instruksi Transfer & Email
        </button>
        <a href="/belajar" class="btn btn-secondary full-btn">Cek Status di Pelatihan Saya</a>
      </div>
    {:else}
      {#if bankAccounts.length > 0}
        <div class="bank-summary">
          <div class="bank-summary-head">
            <Icon name="bank-ledger" size={17} />
            <span>
              {bankAccounts.length > 1
                ? `${bankAccounts.length} Pilihan Rekening Transfer`
                : 'Transfer Bank Terkonfigurasi'}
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
            Saat klik bayar, sistem mengirim email tagihan resmi berisi detail produk dan nomor rekening tujuan transfer pilihan Anda.
          </p>
        </div>
      {/if}

      <button
        type="button"
        class="btn btn-accent full-btn"
        onclick={openCheckoutModal}
      >
        <Icon name="invoice-mail" size={18} />
        Bayar {formatRupiah(priceIdr)} & Terima Email Tagihan
      </button>
    {/if}
  {/if}

  <ul class="guarantee-list">
    <li>
      <Icon name="play-frame" size={16} />
      <span>
        {pricingType === PRICING_TYPES.FREE
          ? 'Akses langsung seluruh video modul tanpa biaya'
          : 'Akses seluruh video modul setelah verifikasi pembayaran'}
      </span>
    </li>
    <li>
      <Icon name="seal-certificate" size={16} />
      <span>Sertifikat resmi dapat diunduh setelah menuntaskan akhir modul</span>
    </li>
    <li>
      <Icon name="verify-check" size={16} />
      <span>Belajar mandiri terstruktur, tanpa distraksi forum atau chat</span>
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
        {createdOrder ? 'Instruksi Transfer & Email Tagihan' : 'Konfirmasi Pembayaran Pelatihan'}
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

    {#if !createdOrder}
      <div class="confirm-grid">
        <div class="confirm-box">
          <h2>Ringkasan Produk</h2>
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
              <dt>Total Pembayaran</dt>
              <dd class="mono total-figure">{formatRupiah(priceIdr)}</dd>
            </div>
          </dl>
        </div>

        {#if activeBankAccount}
          <div class="confirm-box confirm-box--dark">
            <h2>{bankAccounts.length > 1 ? 'Pilih Tujuan Transfer Bank' : 'Tujuan Transfer Bank'}</h2>
            {#if bankAccounts.length > 1}
              <fieldset class="bank-choice-fieldset">
                <legend class="visually-hidden">Pilih rekening tujuan transfer</legend>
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
        Dengan menekan tombol konfirmasi di bawah, pesanan akan dibuat, sistem mengirimkan email tagihan berisi rincian produk serta rekening tujuan transfer ke <strong>{buyerEmail}</strong>, serta mengirim notifikasi pesanan baru ke email pemilik pelatihan. Setelah Anda mentransfer dana, pemilik pelatihan akan memverifikasi pembayaran secara manual untuk membuka akses kelas.
      </p>
    {:else}
      <div class="alert alert-success">
        <strong>Pesanan {createdOrder.orderCode} berhasil dibuat.</strong>
        {#if emailDeliveryStatus === 'SENT'}
          Email tagihan resmi telah dikirim ke <strong>{createdOrder.buyerEmail}</strong>.
        {:else}
          Email tagihan profesional telah dibuat untuk <strong>{createdOrder.buyerEmail}</strong> (mode preview SMTP lokal aktif; klik tombol di bawah untuk melihat tampilan email).
        {/if}
      </div>

      <div class="transfer-panel">
        <div>
          <span class="transfer-label">Bank Tujuan</span>
          <strong>{createdOrder.bankName}</strong>
        </div>
        <div>
          <span class="transfer-label">Nomor Rekening</span>
          <div class="account-copy-row">
            <strong class="mono transfer-account">{createdOrder.bankAccountNumber}</strong>
            <button
              type="button"
              class="btn btn-on-dark btn-sm"
              onclick={() => copyAccountNumber(createdOrder!.bankAccountNumber)}
            >
              <Icon name="copy-clip" size={15} />
              {copied ? 'Tersalin' : 'Salin'}
            </button>
          </div>
        </div>
        <div>
          <span class="transfer-label">Atas Nama</span>
          <strong>{createdOrder.bankAccountHolder}</strong>
        </div>
        <div>
          <span class="transfer-label">Nominal Transfer</span>
          <strong class="mono transfer-amount">{formatRupiah(createdOrder.amountIdr)}</strong>
        </div>
      </div>

      {#if invoiceHtml}
        <div class="email-preview-toggle">
          <button
            type="button"
            class="btn btn-secondary btn-sm"
            onclick={() => (showEmailPreview = !showEmailPreview)}
          >
            <Icon name="invoice-mail" size={16} />
            {showEmailPreview ? 'Sembunyikan Pratinjau Email Tagihan' : 'Lihat Pratinjau Email Tagihan Profesional'}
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
    {#if !createdOrder}
      <button type="button" class="btn btn-secondary" onclick={closeModal}>Batal</button>
      <button
        type="button"
        class="btn btn-accent"
        disabled={submitting || !activeBankAccount}
        onclick={handlePaidCheckout}
      >
        <Icon name="invoice-mail" size={17} />
        {submitting ? 'Mengirim Email Tagihan...' : `Bayar ${formatRupiah(priceIdr)} & Kirim Email`}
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
    gap: 0.25rem;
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
    grid-template-columns: 1fr 1fr;
    gap: 1rem;
    margin-block-end: 1.15rem;
  }

  .confirm-box {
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
    margin-block: 1.15rem;
    padding: 1.25rem;
    border-radius: var(--radius-md);
    background-color: var(--surface-teal);
    color: var(--ink-on-teal);
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 1rem;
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

  @media (max-width: 640px) {
    .confirm-grid,
    .transfer-panel {
      grid-template-columns: 1fr;
    }
  }
</style>
