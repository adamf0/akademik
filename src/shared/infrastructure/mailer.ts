import nodemailer from 'nodemailer';
import { getAppConfig } from '@/shared/config/env';
import {
  EMAIL_DELIVERY_STATUSES,
  type EmailDeliveryStatus,
} from '@/shared/constants/platform';
import {
  escapeHtml,
  formatDateTimeIndonesia,
  formatRupiah,
} from '@/shared/utils/formatters';

export interface PaymentInvoiceEmailData {
  orderCode: string;
  buyerName: string;
  buyerEmail: string;
  courseTitle: string;
  courseSlug: string;
  creatorName: string;
  amountIdr: number;
  bankName: string;
  bankAccountNumber: string;
  bankAccountHolder: string;
  createdAt: Date;
}

export interface PaymentStatusEmailData {
  orderCode: string;
  buyerName: string;
  buyerEmail: string;
  courseTitle: string;
  courseSlug: string;
  creatorName: string;
  amountIdr: number;
  bankName: string;
  bankAccountNumber: string;
  bankAccountHolder: string;
  verificationNote: string;
  processedAt: Date;
}

export interface CreatorNewOrderEmailData {
  orderCode: string;
  creatorName: string;
  creatorEmail: string;
  buyerName: string;
  buyerEmail: string;
  courseTitle: string;
  amountIdr: number;
  bankName: string;
  bankAccountNumber: string;
  bankAccountHolder: string;
  createdAt: Date;
}

export interface EmailSendResult {
  subject: string;
  htmlBody: string;
  deliveryStatus: EmailDeliveryStatus;
  errorMessage: string | null;
}

export function renderPaymentInvoiceEmailHtml(data: PaymentInvoiceEmailData): string {
  const { appName, appUrl } = getAppConfig();
  const safeBuyer = escapeHtml(data.buyerName);
  const safeCourse = escapeHtml(data.courseTitle);
  const safeCreator = escapeHtml(data.creatorName);
  const safeOrderCode = escapeHtml(data.orderCode);
  const safeBank = escapeHtml(data.bankName);
  const safeAccountNo = escapeHtml(data.bankAccountNumber);
  const safeAccountHolder = escapeHtml(data.bankAccountHolder);
  const formattedPrice = escapeHtml(formatRupiah(data.amountIdr));
  const formattedDate = escapeHtml(formatDateTimeIndonesia(data.createdAt));
  const dashboardUrl = `${appUrl.replace(/\/$/, '')}/belajar`;

  return `<!DOCTYPE html>
<html lang="id">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>Instruksi Pembayaran ${safeOrderCode} - ${escapeHtml(appName)}</title>
</head>
<body style="margin:0;padding:0;background-color:#F7F4EE;font-family:'Plus Jakarta Sans',-apple-system,BlinkMacSystemFont,'Segoe UI',sans-serif;color:#142220;">
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background-color:#F7F4EE;padding:32px 16px;">
    <tr>
      <td align="center">
        <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:620px;background-color:#FDFBF7;border:1px solid #D7CFC0;border-radius:8px;overflow:hidden;">
          <tr>
            <td style="background-color:#0F3D3E;padding:28px 32px;border-bottom:3px solid #C86D2D;">
              <table role="presentation" width="100%" cellspacing="0" cellpadding="0">
                <tr>
                  <td>
                    <span style="font-family:Georgia,'Times New Roman',serif;font-size:24px;font-weight:700;color:#F7F4EE;letter-spacing:-0.02em;">${escapeHtml(appName)}</span>
                    <div style="font-size:12px;color:#C5DDD9;margin-top:4px;letter-spacing:0.04em;text-transform:uppercase;">Instruksi Pembayaran Pelatihan</div>
                  </td>
                  <td align="right" valign="middle">
                    <span style="display:inline-block;padding:6px 12px;background-color:#092A2B;border:1px solid #2A6364;border-radius:4px;font-family:'IBM Plex Mono',Consolas,monospace;font-size:12px;color:#F0C36D;">${safeOrderCode}</span>
                  </td>
                </tr>
              </table>
            </td>
          </tr>

          <tr>
            <td style="padding:32px;">
              <p style="margin:0 0 12px;font-size:16px;line-height:1.6;color:#142220;">
                Halo <strong>${safeBuyer}</strong>,
              </p>
              <p style="margin:0 0 24px;font-size:15px;line-height:1.65;color:#455450;">
                Terima kasih telah memilih pelatihan di ${escapeHtml(appName)}. Pesanan Anda telah kami catat. Silakan lakukan transfer bank sesuai rincian produk dan nomor rekening tujuan di bawah ini agar akses penuh modul video dapat segera diaktifkan.
              </p>

              <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background-color:#F7F4EE;border:1px solid #D7CFC0;border-radius:6px;margin-bottom:24px;">
                <tr>
                  <td style="padding:18px 20px;border-bottom:1px solid #D7CFC0;">
                    <div style="font-size:12px;text-transform:uppercase;letter-spacing:0.06em;color:#455450;margin-bottom:6px;">Produk Pelatihan</div>
                    <div style="font-family:Georgia,'Times New Roman',serif;font-size:19px;font-weight:700;color:#142220;line-height:1.35;">${safeCourse}</div>
                    <div style="font-size:13px;color:#455450;margin-top:4px;">Pengajar / Creator: ${safeCreator}</div>
                  </td>
                </tr>
                <tr>
                  <td style="padding:16px 20px;">
                    <table role="presentation" width="100%" cellspacing="0" cellpadding="0">
                      <tr>
                        <td style="font-size:13px;color:#455450;padding-bottom:6px;">Tanggal Pesanan</td>
                        <td align="right" style="font-size:13px;color:#142220;padding-bottom:6px;">${formattedDate}</td>
                      </tr>
                      <tr>
                        <td style="font-size:14px;font-weight:600;color:#142220;padding-top:8px;border-top:1px dashed #D7CFC0;">Total Pembayaran</td>
                        <td align="right" style="font-family:'IBM Plex Mono',Consolas,monospace;font-size:20px;font-weight:700;color:#A54E17;padding-top:8px;border-top:1px dashed #D7CFC0;">${formattedPrice}</td>
                      </tr>
                    </table>
                  </td>
                </tr>
              </table>

              <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background-color:#0F3D3E;border-radius:6px;margin-bottom:24px;">
                <tr>
                  <td style="padding:22px 24px;">
                    <div style="font-size:12px;text-transform:uppercase;letter-spacing:0.08em;color:#F0C36D;margin-bottom:12px;font-weight:600;">Tujuan Transfer Bank Resmi</div>
                    <table role="presentation" width="100%" cellspacing="0" cellpadding="0">
                      <tr>
                        <td style="font-size:13px;color:#C5DDD9;padding:4px 0;">Nama Bank</td>
                        <td align="right" style="font-size:14px;font-weight:600;color:#F7F4EE;padding:4px 0;">${safeBank}</td>
                      </tr>
                      <tr>
                        <td style="font-size:13px;color:#C5DDD9;padding:8px 0;">Nomor Rekening</td>
                        <td align="right" style="font-family:'IBM Plex Mono',Consolas,monospace;font-size:18px;font-weight:700;color:#F0C36D;letter-spacing:0.04em;padding:8px 0;">${safeAccountNo}</td>
                      </tr>
                      <tr>
                        <td style="font-size:13px;color:#C5DDD9;padding:4px 0;">Atas Nama</td>
                        <td align="right" style="font-size:14px;font-weight:600;color:#F7F4EE;padding:4px 0;">${safeAccountHolder}</td>
                      </tr>
                    </table>
                  </td>
                </tr>
              </table>

              <div style="background-color:#EDE7DC;border-left:3px solid #A54E17;padding:14px 16px;border-radius:4px;margin-bottom:26px;">
                <div style="font-size:13px;font-weight:700;color:#142220;margin-bottom:4px;">Tahap Selanjutnya</div>
                <p style="margin:0;font-size:13px;line-height:1.6;color:#455450;">
                  Cantumkan kode pesanan <strong style="color:#142220;font-family:'IBM Plex Mono',Consolas,monospace;">${safeOrderCode}</strong> pada berita transfer Anda. Setelah transfer diterima, pemilik pelatihan akan memverifikasi pembayaran secara manual pada halaman verifikasi dan akses seluruh modul video Anda langsung aktif.
                </p>
              </div>

              <table role="presentation" cellspacing="0" cellpadding="0">
                <tr>
                  <td style="background-color:#A54E17;border-radius:6px;">
                    <a href="${escapeHtml(dashboardUrl)}" style="display:inline-block;padding:12px 22px;font-size:14px;font-weight:600;color:#FFFFFF;text-decoration:none;">Lihat Status di Pelatihan Saya</a>
                  </td>
                </tr>
              </table>
            </td>
          </tr>

          <tr>
            <td style="background-color:#EDE7DC;padding:18px 32px;border-top:1px solid #D7CFC0;">
              <p style="margin:0;font-size:12px;line-height:1.5;color:#455450;">
                Email ini dikirim otomatis oleh ${escapeHtml(appName)}. Simpan kode pesanan <strong>${safeOrderCode}</strong> sebagai referensi pembayaran Anda.
              </p>
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;
}

function renderPaymentStatusEmailHtml(
  data: PaymentStatusEmailData,
  mode: 'verified' | 'rejected'
): string {
  const { appName, appUrl } = getAppConfig();
  const safeAppName = escapeHtml(appName);
  const safeBuyer = escapeHtml(data.buyerName);
  const safeCourse = escapeHtml(data.courseTitle);
  const safeCreator = escapeHtml(data.creatorName);
  const safeOrderCode = escapeHtml(data.orderCode);
  const safeBank = escapeHtml(data.bankName);
  const safeAccountNo = escapeHtml(data.bankAccountNumber);
  const safeAccountHolder = escapeHtml(data.bankAccountHolder);
  const safeNote = escapeHtml(data.verificationNote);
  const formattedPrice = escapeHtml(formatRupiah(data.amountIdr));
  const formattedDate = escapeHtml(formatDateTimeIndonesia(data.processedAt));
  const baseUrl = appUrl.replace(/\/$/, '');
  const safeSlug = encodeURIComponent(data.courseSlug);

  const isVerified = mode === 'verified';
  const headerSubtitle = isVerified
    ? 'Pembayaran Terverifikasi & Akses Aktif'
    : 'Status Pembayaran Dibatalkan';
  const statusBadgeText = isVerified ? 'SUDAH DIBAYAR (ACC)' : 'DIBATALKAN / DITOLAK';
  const statusBadgeBg = isVerified ? '#E4F3EC' : '#FCEAE8';
  const statusBadgeColor = isVerified ? '#1E6F50' : '#B42318';
  const statusBorderColor = isVerified ? '#1E6F50' : '#B42318';
  const introText = isVerified
    ? `Pembayaran transfer Anda untuk pelatihan di ${safeAppName} telah berhasil diverifikasi. Seluruh modul video pembelajaran kini sudah terbuka dan dapat langsung Anda ikuti kapan saja.`
    : `Mohon maaf, pesanan pembayaran Anda di ${safeAppName} belum dapat kami verifikasi sehingga statusnya dibatalkan. Silakan periksa catatan verifikasi di bawah ini dan pastikan dana transfer sesuai rekening tujuan.`;
  const noteHeading = isVerified ? 'Catatan Verifikasi' : 'Alasan Penolakan / Pembatalan';
  const ctaUrl = isVerified ? `${baseUrl}/belajar/${safeSlug}` : `${baseUrl}/pelatihan/${safeSlug}`;
  const ctaLabel = isVerified ? 'Mulai Belajar Sekarang' : 'Lihat Pelatihan & Pesan Ulang';
  const ctaBg = isVerified ? '#0F3D3E' : '#A54E17';
  const titleText = isVerified
    ? `Pembayaran Terverifikasi ${safeOrderCode} - ${safeAppName}`
    : `Pembayaran Dibatalkan ${safeOrderCode} - ${safeAppName}`;

  return `<!DOCTYPE html>
<html lang="id">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${titleText}</title>
</head>
<body style="margin:0;padding:0;background-color:#F7F4EE;font-family:'Plus Jakarta Sans',-apple-system,BlinkMacSystemFont,'Segoe UI',sans-serif;color:#142220;">
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background-color:#F7F4EE;padding:32px 16px;">
    <tr>
      <td align="center">
        <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:620px;background-color:#FDFBF7;border:1px solid #D7CFC0;border-radius:8px;overflow:hidden;">
          <tr>
            <td style="background-color:#0F3D3E;padding:28px 32px;border-bottom:3px solid ${statusBorderColor};">
              <table role="presentation" width="100%" cellspacing="0" cellpadding="0">
                <tr>
                  <td>
                    <span style="font-family:Georgia,'Times New Roman',serif;font-size:24px;font-weight:700;color:#F7F4EE;letter-spacing:-0.02em;">${safeAppName}</span>
                    <div style="font-size:12px;color:#C5DDD9;margin-top:4px;letter-spacing:0.04em;text-transform:uppercase;">${headerSubtitle}</div>
                  </td>
                  <td align="right" valign="middle">
                    <span style="display:inline-block;padding:6px 12px;background-color:#092A2B;border:1px solid #2A6364;border-radius:4px;font-family:'IBM Plex Mono',Consolas,monospace;font-size:12px;color:#F0C36D;">${safeOrderCode}</span>
                  </td>
                </tr>
              </table>
            </td>
          </tr>

          <tr>
            <td style="padding:32px;">
              <div style="margin-bottom:18px;">
                <span style="display:inline-block;padding:6px 12px;border-radius:4px;background-color:${statusBadgeBg};color:${statusBadgeColor};font-family:'IBM Plex Mono',Consolas,monospace;font-size:12px;font-weight:700;letter-spacing:0.05em;">${statusBadgeText}</span>
              </div>

              <p style="margin:0 0 12px;font-size:16px;line-height:1.6;color:#142220;">
                Halo <strong>${safeBuyer}</strong>,
              </p>
              <p style="margin:0 0 24px;font-size:15px;line-height:1.65;color:#455450;">
                ${introText}
              </p>

              <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background-color:#F7F4EE;border:1px solid #D7CFC0;border-radius:6px;margin-bottom:22px;">
                <tr>
                  <td style="padding:18px 20px;border-bottom:1px solid #D7CFC0;">
                    <div style="font-size:12px;text-transform:uppercase;letter-spacing:0.06em;color:#455450;margin-bottom:6px;">Produk Pelatihan</div>
                    <div style="font-family:Georgia,'Times New Roman',serif;font-size:19px;font-weight:700;color:#142220;line-height:1.35;">${safeCourse}</div>
                    <div style="font-size:13px;color:#455450;margin-top:4px;">Pengajar / Creator: ${safeCreator}</div>
                  </td>
                </tr>
                <tr>
                  <td style="padding:16px 20px;">
                    <table role="presentation" width="100%" cellspacing="0" cellpadding="0">
                      <tr>
                        <td style="font-size:13px;color:#455450;padding-bottom:6px;">Waktu Pembaruan</td>
                        <td align="right" style="font-size:13px;color:#142220;padding-bottom:6px;">${formattedDate}</td>
                      </tr>
                      <tr>
                        <td style="font-size:13px;color:#455450;padding-bottom:6px;">Rekening Tujuan</td>
                        <td align="right" style="font-size:13px;color:#142220;padding-bottom:6px;">${safeBank} · <span style="font-family:'IBM Plex Mono',Consolas,monospace;">${safeAccountNo}</span> (${safeAccountHolder})</td>
                      </tr>
                      <tr>
                        <td style="font-size:14px;font-weight:600;color:#142220;padding-top:8px;border-top:1px dashed #D7CFC0;">Nominal Pesanan</td>
                        <td align="right" style="font-family:'IBM Plex Mono',Consolas,monospace;font-size:19px;font-weight:700;color:#0F3D3E;padding-top:8px;border-top:1px dashed #D7CFC0;">${formattedPrice}</td>
                      </tr>
                    </table>
                  </td>
                </tr>
              </table>

              <div style="background-color:#EDE7DC;border-left:3px solid ${statusBorderColor};padding:14px 16px;border-radius:4px;margin-bottom:26px;">
                <div style="font-size:13px;font-weight:700;color:#142220;margin-bottom:4px;">${noteHeading}</div>
                <p style="margin:0;font-size:13px;line-height:1.6;color:#455450;">${safeNote}</p>
              </div>

              <table role="presentation" cellspacing="0" cellpadding="0">
                <tr>
                  <td style="background-color:${ctaBg};border-radius:6px;">
                    <a href="${escapeHtml(ctaUrl)}" style="display:inline-block;padding:12px 22px;font-size:14px;font-weight:600;color:#FFFFFF;text-decoration:none;">${ctaLabel}</a>
                  </td>
                </tr>
              </table>
            </td>
          </tr>

          <tr>
            <td style="background-color:#EDE7DC;padding:18px 32px;border-top:1px solid #D7CFC0;">
              <p style="margin:0;font-size:12px;line-height:1.5;color:#455450;">
                Email ini dikirim otomatis oleh ${safeAppName}. Simpan kode pesanan <strong>${safeOrderCode}</strong> sebagai referensi Anda.
              </p>
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;
}

export function renderPaymentVerifiedEmailHtml(data: PaymentStatusEmailData): string {
  return renderPaymentStatusEmailHtml(data, 'verified');
}

export function renderPaymentRejectedEmailHtml(data: PaymentStatusEmailData): string {
  return renderPaymentStatusEmailHtml(data, 'rejected');
}

export function renderCreatorNewOrderEmailHtml(data: CreatorNewOrderEmailData): string {
  const { appName, appUrl } = getAppConfig();
  const safeAppName = escapeHtml(appName);
  const safeCreator = escapeHtml(data.creatorName);
  const safeBuyer = escapeHtml(data.buyerName);
  const safeBuyerEmail = escapeHtml(data.buyerEmail);
  const safeCourse = escapeHtml(data.courseTitle);
  const safeOrderCode = escapeHtml(data.orderCode);
  const safeBank = escapeHtml(data.bankName);
  const safeAccountNo = escapeHtml(data.bankAccountNumber);
  const safeAccountHolder = escapeHtml(data.bankAccountHolder);
  const formattedPrice = escapeHtml(formatRupiah(data.amountIdr));
  const formattedDate = escapeHtml(formatDateTimeIndonesia(data.createdAt));
  const studioUrl = `${appUrl.replace(/\/$/, '')}/studio`;

  return `<!DOCTYPE html>
<html lang="id">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>Pesanan Baru ${safeOrderCode} - ${safeAppName}</title>
</head>
<body style="margin:0;padding:0;background-color:#F7F4EE;font-family:'Plus Jakarta Sans',-apple-system,BlinkMacSystemFont,'Segoe UI',sans-serif;color:#142220;">
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background-color:#F7F4EE;padding:32px 16px;">
    <tr>
      <td align="center">
        <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:620px;background-color:#FDFBF7;border:1px solid #D7CFC0;border-radius:8px;overflow:hidden;">
          <tr>
            <td style="background-color:#0F3D3E;padding:28px 32px;border-bottom:3px solid #C86D2D;">
              <table role="presentation" width="100%" cellspacing="0" cellpadding="0">
                <tr>
                  <td>
                    <span style="font-family:Georgia,'Times New Roman',serif;font-size:24px;font-weight:700;color:#F7F4EE;letter-spacing:-0.02em;">${safeAppName}</span>
                    <div style="font-size:12px;color:#C5DDD9;margin-top:4px;letter-spacing:0.04em;text-transform:uppercase;">Notifikasi Pesanan Masuk (Creator)</div>
                  </td>
                  <td align="right" valign="middle">
                    <span style="display:inline-block;padding:6px 12px;background-color:#092A2B;border:1px solid #2A6364;border-radius:4px;font-family:'IBM Plex Mono',Consolas,monospace;font-size:12px;color:#F0C36D;">${safeOrderCode}</span>
                  </td>
                </tr>
              </table>
            </td>
          </tr>

          <tr>
            <td style="padding:32px;">
              <div style="margin-bottom:18px;">
                <span style="display:inline-block;padding:6px 12px;border-radius:4px;background-color:#FFF4E5;color:#A54E17;font-family:'IBM Plex Mono',Consolas,monospace;font-size:12px;font-weight:700;letter-spacing:0.05em;">MENUNGGU VERIFIKASI TRANSFER</span>
              </div>

              <p style="margin:0 0 12px;font-size:16px;line-height:1.6;color:#142220;">
                Halo <strong>${safeCreator}</strong>,
              </p>
              <p style="margin:0 0 24px;font-size:15px;line-height:1.65;color:#455450;">
                Ada peserta baru yang membuat pesanan untuk pelatihan berbayar Anda di ${safeAppName}. Silakan periksa mutasi rekening tujuan di bawah ini, lalu lakukan verifikasi manual (ACC atau Tolak) melalui halaman Studio Creator.
              </p>

              <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background-color:#F7F4EE;border:1px solid #D7CFC0;border-radius:6px;margin-bottom:22px;">
                <tr>
                  <td style="padding:18px 20px;border-bottom:1px solid #D7CFC0;">
                    <div style="font-size:12px;text-transform:uppercase;letter-spacing:0.06em;color:#455450;margin-bottom:6px;">Pelatihan Dipesan</div>
                    <div style="font-family:Georgia,'Times New Roman',serif;font-size:19px;font-weight:700;color:#142220;line-height:1.35;">${safeCourse}</div>
                  </td>
                </tr>
                <tr>
                  <td style="padding:16px 20px;">
                    <table role="presentation" width="100%" cellspacing="0" cellpadding="0">
                      <tr>
                        <td style="font-size:13px;color:#455450;padding-bottom:6px;">Nama Peserta</td>
                        <td align="right" style="font-size:13px;font-weight:600;color:#142220;padding-bottom:6px;">${safeBuyer}</td>
                      </tr>
                      <tr>
                        <td style="font-size:13px;color:#455450;padding-bottom:6px;">Email Peserta</td>
                        <td align="right" style="font-family:'IBM Plex Mono',Consolas,monospace;font-size:12.5px;color:#142220;padding-bottom:6px;">${safeBuyerEmail}</td>
                      </tr>
                      <tr>
                        <td style="font-size:13px;color:#455450;padding-bottom:6px;">Waktu Pesanan</td>
                        <td align="right" style="font-size:13px;color:#142220;padding-bottom:6px;">${formattedDate}</td>
                      </tr>
                      <tr>
                        <td style="font-size:13px;color:#455450;padding-bottom:6px;">Rekening Dipilih</td>
                        <td align="right" style="font-size:13px;color:#142220;padding-bottom:6px;">${safeBank} · <span style="font-family:'IBM Plex Mono',Consolas,monospace;">${safeAccountNo}</span> (${safeAccountHolder})</td>
                      </tr>
                      <tr>
                        <td style="font-size:14px;font-weight:600;color:#142220;padding-top:8px;border-top:1px dashed #D7CFC0;">Nominal Transfer</td>
                        <td align="right" style="font-family:'IBM Plex Mono',Consolas,monospace;font-size:19px;font-weight:700;color:#A54E17;padding-top:8px;border-top:1px dashed #D7CFC0;">${formattedPrice}</td>
                      </tr>
                    </table>
                  </td>
                </tr>
              </table>

              <table role="presentation" cellspacing="0" cellpadding="0">
                <tr>
                  <td style="background-color:#0F3D3E;border-radius:6px;">
                    <a href="${escapeHtml(studioUrl)}" style="display:inline-block;padding:12px 22px;font-size:14px;font-weight:600;color:#FFFFFF;text-decoration:none;">Buka Verifikasi Pembayaran di Studio</a>
                  </td>
                </tr>
              </table>
            </td>
          </tr>

          <tr>
            <td style="background-color:#EDE7DC;padding:18px 32px;border-top:1px solid #D7CFC0;">
              <p style="margin:0;font-size:12px;line-height:1.5;color:#455450;">
                Email ini dikirim otomatis oleh ${safeAppName} saat peserta membuat pesanan baru dengan kode <strong>${safeOrderCode}</strong>.
              </p>
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;
}

export interface IMailerService {
  sendPaymentInvoiceEmail(data: PaymentInvoiceEmailData): Promise<EmailSendResult>;
  sendCreatorNewOrderEmail(data: CreatorNewOrderEmailData): Promise<EmailSendResult>;
  sendPaymentVerifiedEmail(data: PaymentStatusEmailData): Promise<EmailSendResult>;
  sendPaymentRejectedEmail(data: PaymentStatusEmailData): Promise<EmailSendResult>;
}

export class NodemailerService implements IMailerService {
  private async deliverHtmlEmail(
    to: string,
    subject: string,
    htmlBody: string
  ): Promise<EmailSendResult> {
    const { smtp } = getAppConfig();

    if (!smtp.host) {
      // shortcut: SMTP credentials not configured in local dev, persist HTML email preview in email_logs
      return {
        subject,
        htmlBody,
        deliveryStatus: EMAIL_DELIVERY_STATUSES.PREVIEW_ONLY,
        errorMessage: null,
      };
    }

    try {
      const transporter = nodemailer.createTransport({
        host: smtp.host,
        port: smtp.port,
        secure: smtp.secure,
        auth: smtp.user ? { user: smtp.user, pass: smtp.pass } : undefined,
      });

      await transporter.sendMail({
        from: smtp.from,
        to,
        subject,
        html: htmlBody,
      });

      return {
        subject,
        htmlBody,
        deliveryStatus: EMAIL_DELIVERY_STATUSES.SENT,
        errorMessage: null,
      };
    } catch (error) {
      const message = error instanceof Error ? error.message : 'SMTP delivery failed';
      return {
        subject,
        htmlBody,
        deliveryStatus: EMAIL_DELIVERY_STATUSES.FAILED,
        errorMessage: message,
      };
    }
  }

  async sendPaymentInvoiceEmail(data: PaymentInvoiceEmailData): Promise<EmailSendResult> {
    const { appName } = getAppConfig();
    const subject = `[${appName}] Instruksi Pembayaran ${data.orderCode} - ${data.courseTitle}`;
    const htmlBody = renderPaymentInvoiceEmailHtml(data);
    return this.deliverHtmlEmail(data.buyerEmail, subject, htmlBody);
  }

  async sendCreatorNewOrderEmail(data: CreatorNewOrderEmailData): Promise<EmailSendResult> {
    const { appName } = getAppConfig();
    const subject = `[${appName}] Pesanan Baru ${data.orderCode} - ${data.courseTitle}`;
    const htmlBody = renderCreatorNewOrderEmailHtml(data);
    return this.deliverHtmlEmail(data.creatorEmail, subject, htmlBody);
  }

  async sendPaymentVerifiedEmail(data: PaymentStatusEmailData): Promise<EmailSendResult> {
    const { appName } = getAppConfig();
    const subject = `[${appName}] Pembayaran Terverifikasi ${data.orderCode} - ${data.courseTitle}`;
    const htmlBody = renderPaymentVerifiedEmailHtml(data);
    return this.deliverHtmlEmail(data.buyerEmail, subject, htmlBody);
  }

  async sendPaymentRejectedEmail(data: PaymentStatusEmailData): Promise<EmailSendResult> {
    const { appName } = getAppConfig();
    const subject = `[${appName}] Pembayaran Dibatalkan ${data.orderCode} - ${data.courseTitle}`;
    const htmlBody = renderPaymentRejectedEmailHtml(data);
    return this.deliverHtmlEmail(data.buyerEmail, subject, htmlBody);
  }
}
