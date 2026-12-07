import nodemailer from "nodemailer";

// Safety: during the assignment nothing goes to a real founder.
// Every send is redirected to the sender's own address (TEST_RECIPIENT or the profile email).

type SendResult = { ok: true; to: string; previewUrl?: string; via: string } | { ok: false; error: string };

export async function sendTestEmail(opts: {
  fromName: string;
  profileEmail: string;
  subject: string;
  body: string;
  intendedFor: string;
}): Promise<SendResult> {
  const to = process.env.TEST_RECIPIENT || opts.profileEmail;
  if (!to) return { ok: false, error: "Add your own email in the profile first, test sends go to you." };

  const text = `[TEST SEND, intended for: ${opts.intendedFor}]\n\n${opts.body}`;

  try {
    if (process.env.SMTP_HOST) {
      const t = nodemailer.createTransport({
        host: process.env.SMTP_HOST,
        port: Number(process.env.SMTP_PORT || 587),
        secure: process.env.SMTP_PORT === "465",
        auth: { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS },
      });
      await t.sendMail({ from: `${opts.fromName} <${process.env.SMTP_USER}>`, to, subject: opts.subject, text });
      return { ok: true, to, via: "smtp" };
    }

    // No SMTP configured: use a free Ethereal inbox so the flow still works end to end.
    const acc = await nodemailer.createTestAccount();
    const t = nodemailer.createTransport({ host: acc.smtp.host, port: acc.smtp.port, secure: acc.smtp.secure, auth: { user: acc.user, pass: acc.pass } });
    const info = await t.sendMail({ from: `${opts.fromName} <${acc.user}>`, to, subject: opts.subject, text });
    return { ok: true, to, via: "ethereal", previewUrl: nodemailer.getTestMessageUrl(info) || undefined };
  } catch (err) {
    return { ok: false, error: (err as Error).message };
  }
}
