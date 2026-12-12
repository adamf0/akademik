<script lang="ts">
  import Icon from '@/components/icons/Icon.svelte';
  import { formatDateIndonesia } from '@/shared/utils/formatters';
  import type { CertificateEntity } from '@/modules/enrollment/domain/Enrollment';

  interface Props {
    certificate: CertificateEntity;
  }

  let { certificate }: Props = $props();
  let downloadingPng = $state(false);

  function wrapCanvasText(
    ctx: CanvasRenderingContext2D,
    text: string,
    maxWidth: number
  ): string[] {
    const words = text.split(/\s+/);
    const lines: string[] = [];
    let current = '';
    for (const word of words) {
      const candidate = current ? `${current} ${word}` : word;
      if (ctx.measureText(candidate).width <= maxWidth) {
        current = candidate;
      } else {
        if (current) lines.push(current);
        current = word;
      }
    }
    if (current) lines.push(current);
    return lines;
  }

  async function downloadPngCertificate() {
    downloadingPng = true;
    try {
      const width = 1600;
      const height = 1131;
      const canvas = document.createElement('canvas');
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      // Warm Ivory canvas background
      ctx.fillStyle = '#F7F4EE';
      ctx.fillRect(0, 0, width, height);

      // Left architectural Deep Forest Teal band
      ctx.fillStyle = '#0F3D3E';
      ctx.fillRect(0, 0, 128, height);
      ctx.fillStyle = '#C86D2D';
      ctx.fillRect(128, 0, 8, height);

      // Outer & inner editorial frame
      ctx.strokeStyle = '#0F3D3E';
      ctx.lineWidth = 4;
      ctx.strokeRect(184, 58, width - 242, height - 116);
      ctx.strokeStyle = '#C86D2D';
      ctx.lineWidth = 1.5;
      ctx.strokeRect(200, 74, width - 274, height - 148);

      // Corner ornaments
      const centerX = 184 + (width - 242) / 2;

      // Brand header
      ctx.fillStyle = '#0F3D3E';
      ctx.font = '700 34px Georgia, serif';
      ctx.textAlign = 'center';
      ctx.fillText('CENDEKIA', centerX, 175);

      ctx.fillStyle = '#A54E17';
      ctx.font = '600 18px "IBM Plex Mono", monospace';
      ctx.fillText('SERTIFIKAT KELULUSAN PELATIHAN RESMI', centerX, 218);

      // Divider rule
      ctx.strokeStyle = '#D7CFC0';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(centerX - 180, 250);
      ctx.lineTo(centerX + 180, 250);
      ctx.stroke();

      // Recipient Intro
      ctx.fillStyle = '#455450';
      ctx.font = '500 22px "Plus Jakarta Sans", sans-serif';
      ctx.fillText('Diberikan dengan hormat kepada', centerX, 326);

      // Recipient Name
      ctx.fillStyle = '#142220';
      ctx.font = '700 64px Georgia, serif';
      ctx.fillText(certificate.recipientName, centerX, 418);

      // Course description
      ctx.fillStyle = '#455450';
      ctx.font = '500 22px "Plus Jakarta Sans", sans-serif';
      ctx.fillText('Atas keberhasilannya menuntaskan seluruh modul pelatihan video:', centerX, 495);

      // Course Title (wrapped)
      ctx.fillStyle = '#0F3D3E';
      ctx.font = '700 38px Georgia, serif';
      const titleLines = wrapCanvasText(ctx, certificate.courseTitle, 1020);
      let cursorY = 562;
      for (const line of titleLines) {
        ctx.fillText(line, centerX, cursorY);
        cursorY += 52;
      }

      // Geometric Gold-Terracotta Seal
      const sealY = 740;
      ctx.beginPath();
      ctx.arc(centerX, sealY, 54, 0, Math.PI * 2);
      ctx.fillStyle = '#0F3D3E';
      ctx.fill();
      ctx.lineWidth = 4;
      ctx.strokeStyle = '#F0C36D';
      ctx.stroke();

      ctx.fillStyle = '#F0C36D';
      ctx.font = '700 20px "IBM Plex Mono", monospace';
      ctx.fillText('LULUS', centerX, sealY + 7);

      // Signature & Verification columns
      const leftColX = 390;
      const rightColX = width - 250;
      const footerY = 920;

      ctx.strokeStyle = '#9F9584';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(leftColX - 150, footerY - 34);
      ctx.lineTo(leftColX + 150, footerY - 34);
      ctx.moveTo(rightColX - 150, footerY - 34);
      ctx.lineTo(rightColX + 150, footerY - 34);
      ctx.stroke();

      ctx.fillStyle = '#142220';
      ctx.font = '700 22px "Plus Jakarta Sans", sans-serif';
      ctx.fillText(certificate.creatorName, leftColX, footerY);
      ctx.fillStyle = '#455450';
      ctx.font = '500 17px "Plus Jakarta Sans", sans-serif';
      ctx.fillText('Pengajar / Creator Pelatihan', leftColX, footerY + 28);

      ctx.fillStyle = '#142220';
      ctx.font = '700 22px "Plus Jakarta Sans", sans-serif';
      ctx.fillText(formatDateIndonesia(certificate.issuedAt), rightColX, footerY);
      ctx.fillStyle = '#455450';
      ctx.font = '500 17px "IBM Plex Mono", monospace';
      ctx.fillText(certificate.certificateCode, rightColX, footerY + 28);

      const url = canvas.toDataURL('image/png');
      const link = document.createElement('a');
      link.href = url;
      link.download = `Sertifikat-Cendekia-${certificate.certificateCode}.png`;
      document.body.appendChild(link);
      link.click();
      link.remove();
    } finally {
      downloadingPng = false;
    }
  }

  function printPdfCertificate() {
    window.print();
  }
</script>

<div class="cert-page-shell">
  <div class="cert-actions-bar no-print">
    <div>
      <p class="mono cert-kicker">Sertifikat Terverifikasi</p>
      <h1>Sertifikat Kelulusan Resmi</h1>
    </div>

    <div class="cert-buttons">
      <button
        type="button"
        class="btn btn-primary"
        disabled={downloadingPng}
        onclick={downloadPngCertificate}
      >
        <Icon name="download-doc" size={18} />
        {downloadingPng ? 'Menyiapkan PNG...' : 'Unduh Sertifikat (PNG)'}
      </button>
      <button type="button" class="btn btn-secondary" onclick={printPdfCertificate}>
        Cetak / Simpan PDF
      </button>
      <a href="/belajar" class="btn btn-secondary">Kembali ke Pelatihan Saya</a>
    </div>
  </div>

  <article class="certificate-sheet" aria-label={`Sertifikat kelulusan milik ${certificate.recipientName}`}>
    <div class="sheet-spine" aria-hidden="true">
      <span class="spine-text mono">CENDEKIA · VERIFIED COMPLETION</span>
    </div>

    <div class="sheet-content">
      <div class="sheet-frame">
        <header class="sheet-header">
          <div class="sheet-brand">
            <span class="sheet-emblem">
              <Icon name="brand-mark" size={24} />
            </span>
            <span class="sheet-wordmark">Cendekia</span>
          </div>
          <p class="sheet-eyebrow mono">Sertifikat Kelulusan Pelatihan Resmi</p>
        </header>

        <div class="sheet-body">
          <p class="sheet-intro">Diberikan dengan hormat kepada</p>
          <h2 class="recipient-name">{certificate.recipientName}</h2>
          <p class="sheet-intro">
            Atas keberhasilannya menuntaskan seluruh modul pelatihan video terstruktur:
          </p>
          <h3 class="course-name">{certificate.courseTitle}</h3>
        </div>

        <div class="sheet-seal" aria-hidden="true">
          <Icon name="seal-certificate" size={32} />
          <span class="mono">LULUS</span>
        </div>

        <footer class="sheet-footer">
          <div class="sig-block">
            <div class="sig-line"></div>
            <strong>{certificate.creatorName}</strong>
            <span>Pengajar / Creator Pelatihan</span>
          </div>

          <div class="sig-block">
            <div class="sig-line"></div>
            <strong>{formatDateIndonesia(certificate.issuedAt)}</strong>
            <span class="mono">{certificate.certificateCode}</span>
          </div>
        </footer>
      </div>
    </div>
  </article>
</div>

<style>
  .cert-page-shell {
    display: flex;
    flex-direction: column;
    gap: 1.75rem;
  }

  .cert-actions-bar {
    display: flex;
    flex-wrap: wrap;
    align-items: flex-end;
    justify-content: space-between;
    gap: 1rem;
  }

  .cert-kicker {
    font-size: var(--text-xs);
    text-transform: uppercase;
    letter-spacing: 0.08em;
    color: var(--accent-terracotta);
    font-weight: 600;
    margin-block-end: 0.3rem;
  }

  .cert-actions-bar h1 {
    font-size: var(--text-h2);
  }

  .cert-buttons {
    display: flex;
    flex-wrap: wrap;
    gap: 0.65rem;
  }

  .certificate-sheet {
    display: grid;
    grid-template-columns: 74px 1fr;
    background-color: var(--surface-canvas);
    border: 1px solid var(--border-strong);
    border-radius: var(--radius-lg);
    overflow: hidden;
    box-shadow: var(--shadow-dialog);
    aspect-ratio: 1.414 / 1;
    max-width: 1060px;
    margin-inline: auto;
    width: 100%;
  }

  .sheet-spine {
    background-color: var(--surface-teal);
    border-inline-end: 5px solid var(--accent-ornament);
    display: flex;
    align-items: center;
    justify-content: center;
    padding: 1rem 0.5rem;
  }

  .spine-text {
    writing-mode: vertical-rl;
    transform: rotate(180deg);
    font-size: 0.72rem;
    letter-spacing: 0.16em;
    color: var(--accent-gold-dark);
    font-weight: 600;
  }

  .sheet-content {
    padding: clamp(1rem, 2.8vw, 2.4rem);
    display: flex;
  }

  .sheet-frame {
    flex: 1;
    border: 2px solid var(--surface-teal);
    outline: 1px solid var(--accent-ornament);
    outline-offset: -8px;
    padding: clamp(1.5rem, 3.5vw, 3rem);
    display: flex;
    flex-direction: column;
    justify-content: space-between;
    align-items: center;
    text-align: center;
    background-color: var(--surface-paper);
  }

  .sheet-brand {
    display: inline-flex;
    align-items: center;
    gap: 0.55rem;
    margin-block-end: 0.5rem;
  }

  .sheet-emblem {
    width: 34px;
    height: 34px;
    border-radius: var(--radius-sm);
    background-color: var(--surface-teal);
    color: var(--accent-gold-dark);
    display: inline-flex;
    align-items: center;
    justify-content: center;
  }

  .sheet-wordmark {
    font-family: var(--font-display);
    font-size: 1.5rem;
    font-weight: 700;
    color: var(--surface-teal);
  }

  .sheet-eyebrow {
    font-size: 0.78rem;
    letter-spacing: 0.12em;
    text-transform: uppercase;
    color: var(--accent-terracotta);
    font-weight: 600;
  }

  .sheet-body {
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 0.55rem;
    max-width: 680px;
  }

  .sheet-intro {
    font-size: var(--text-sm);
    color: var(--ink-secondary);
  }

  .recipient-name {
    font-size: clamp(1.85rem, 4vw, 3.1rem);
    color: var(--ink-primary);
    line-height: 1.1;
    margin-block: 0.25rem 0.5rem;
  }

  .course-name {
    font-size: clamp(1.15rem, 2vw, 1.6rem);
    color: var(--surface-teal);
    line-height: 1.28;
  }

  .sheet-seal {
    width: 82px;
    height: 82px;
    border-radius: 50%;
    background-color: var(--surface-teal);
    border: 3px solid var(--accent-gold-dark);
    color: var(--accent-gold-dark);
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    font-size: 0.68rem;
    font-weight: 700;
    letter-spacing: 0.1em;
  }

  .sheet-footer {
    width: 100%;
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: 2rem;
    padding-inline: 1rem;
  }

  .sig-block {
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 0.2rem;
  }

  .sig-line {
    width: 180px;
    max-width: 100%;
    height: 1px;
    background-color: var(--border-strong);
    margin-block-end: 0.5rem;
  }

  .sig-block strong {
    font-size: var(--text-sm);
    color: var(--ink-primary);
  }

  .sig-block span {
    font-size: var(--text-xs);
    color: var(--ink-secondary);
  }

  @media (max-width: 720px) {
    .certificate-sheet {
      grid-template-columns: 1fr;
      aspect-ratio: auto;
    }

    .sheet-spine {
      border-inline-end: 0;
      border-block-end: 4px solid var(--accent-ornament);
      padding: 0.65rem;
    }

    .spine-text {
      writing-mode: horizontal-tb;
      transform: none;
    }

    .sheet-footer {
      grid-template-columns: 1fr;
      gap: 1.25rem;
      margin-block-start: 1.5rem;
    }
  }
</style>
