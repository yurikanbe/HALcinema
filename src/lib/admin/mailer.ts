import type { Transporter } from 'nodemailer';

// 添付ファイル（cid を付けると HTML 本文に埋め込める）
export interface MailAttachment {
  filename: string;
  content: Buffer | string;
  contentType: string;
  cid?: string;
}

interface MailInput {
  to: string;
  subject: string;
  text: string;
  html?: string;
  attachments?: MailAttachment[];
}

const SENDER_NAME = 'HAL CINEMA';
// 実在しないと決まっているドメイン（デモアカウントなど）。送っても戻ってくるだけなのでログに出す
const RESERVED_DOMAIN = /\.(test|example|invalid|localhost)$/i;

/** ログ用の添付ファイル名の一覧 */
function attachmentNote(attachments: MailAttachment[]): string {
  return attachments.length > 0 ? `\n[添付] ${attachments.map((file) => file.filename).join(', ')}` : '';
}

/** 届かないと決まっている宛先か */
export function isUndeliverableAddress(to: string): boolean {
  return RESERVED_DOMAIN.test(to.trim().split('@')[1] ?? '');
}

let gmailTransport: Transporter | null = null;

/** Gmail の SMTP 接続を作る（使い回す） */
async function getGmailTransport(user: string, pass: string): Promise<Transporter> {
  if (!gmailTransport) {
    const nodemailer = await import('nodemailer');
    gmailTransport = nodemailer.createTransport({
      service: 'gmail',
      // お知らせの一斉配信で同時接続が増えすぎないようにする
      pool: true,
      maxConnections: 3,
      auth: { user, pass: pass.replace(/\s/g, '') },
    });
  }
  return gmailTransport;
}

/** メールを送る（Gmail → Resend の順に設定を探し、どちらもなければログに出す） */
export async function sendMail({ to, subject, text, html, attachments = [] }: MailInput): Promise<void> {
  if (isUndeliverableAddress(to)) {
    console.info(`[mail:skip] 送信しない宛先です to=${to}\nsubject=${subject}\n${text}${attachmentNote(attachments)}`);
    return;
  }
  const smtpUser = process.env.SMTP_USER;
  const smtpPass = process.env.SMTP_PASS;
  if (smtpUser && smtpPass) {
    const transport = await getGmailTransport(smtpUser, smtpPass);
    try {
      await transport.sendMail({
        from: { name: SENDER_NAME, address: smtpUser },
        to,
        subject,
        text,
        html,
        attachments: attachments.map((file) => ({
          filename: file.filename,
          content: file.content,
          contentType: file.contentType,
          cid: file.cid,
        })),
      });
    } catch (e) {
      throw new Error(`MAIL_SEND_FAILED: ${e instanceof Error ? e.message : String(e)}`);
    }
    return;
  }

  const apiKey = process.env.RESEND_API_KEY;
  const from = process.env.MAIL_FROM;
  if (apiKey && from) {
    const { Resend } = await import('resend');
    const { error } = await new Resend(apiKey).emails.send({
      from,
      to,
      subject,
      text,
      html,
      attachments: attachments.map((file) => ({
        filename: file.filename,
        content: file.content,
        contentType: file.contentType,
        contentId: file.cid,
      })),
    });
    if (error) throw new Error(`MAIL_SEND_FAILED: ${error.message}`);
    return;
  }

  console.info(`[mail:dev] to=${to}\nsubject=${subject}\n${text}${attachmentNote(attachments)}`);
}
