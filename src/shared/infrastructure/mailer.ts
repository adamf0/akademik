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

export interface IMailerService {
  sendPaymentInvoiceEmail(data: PaymentInvoiceEmailData): Promise<EmailSendResult>;
}

export class NodemailerService implements IMailerService {
  async sendPaymentInvoiceEmail(data: PaymentInvoiceEmailData): Promise<EmailSendResult> {
    const { appName, smtp } = getAppConfig();
    const subject = `[${appName}] Instruksi Pembayaran ${data.orderCode} - ${data.courseTitle}`;
    const htmlBody = renderPaymentInvoiceEmailHtml(data);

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
        to: data.buyerEmail,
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
}
