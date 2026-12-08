/**
 * 管理画面からのメール送信（パスワード再設定、お知らせのメール配信で使う）
 * RESEND_API_KEY と MAIL_FROM があれば Resend で送る。なければサーバーのログに出す（開発用）。
 */
export async function sendMail({ to, subject, text }: { to: string; subject: string; text: string }): Promise<void> {
  const apiKey = process.env.RESEND_API_KEY;
  const from = process.env.MAIL_FROM;
  if (!apiKey || !from) {
    console.info(`[mail:dev] to=${to}\nsubject=${subject}\n${text}`);
    return;
  }
  const { Resend } = await import('resend');
  const { error } = await new Resend(apiKey).emails.send({ from, to, subject, text });
  if (error) throw new Error(`MAIL_SEND_FAILED: ${error.message}`);
}
