import nodemailer from 'nodemailer';
import { env, isSmtpConfigured } from '../config/env.js';

let transporter = null;
const outbox = [];

function getTransporter() {
  if (transporter) return transporter;
  transporter = nodemailer.createTransport({
    host: env.smtp.host,
    port: env.smtp.port,
    secure: env.smtp.secure,
    auth: env.smtp.user ? { user: env.smtp.user, pass: env.smtp.pass } : undefined,
  });
  return transporter;
}

/**
 * Send an email through SMTP when configured. Without SMTP credentials we run in
 * "outbox" mode: the message is logged and kept in memory so development flows
 * (like password reset) can still be completed. No email is actually delivered.
 */
export async function sendEmail({ to, subject, text, html }) {
  if (!to) return { sent: false, mode: 'skipped' };
  if (!isSmtpConfigured()) {
    outbox.push({ to, subject, text, at: new Date() });
    if (outbox.length > 50) outbox.shift();
    if (!env.isTest) console.log(`[email:outbox] to=${to} subject="${subject}"`);
    return { sent: false, mode: 'outbox' };
  }
  try {
    const info = await getTransporter().sendMail({ from: env.smtp.from, to, subject, text, html: html || undefined });
    return { sent: true, mode: 'smtp', messageId: info.messageId };
  } catch (err) {
    console.error('[email] delivery failed:', err.message);
    outbox.push({ to, subject, text, at: new Date(), error: err.message });
    return { sent: false, mode: 'error', error: err.message };
  }
}

export function getOutbox() {
  return outbox.slice();
}

export function resetOutbox() {
  outbox.length = 0;
}

/* ---------- Small, dependency-free HTML email templates ---------- */

function wrap(title, bodyHtml) {
  return `
  <div style="font-family:Georgia,'Times New Roman',serif;background:#F5EFE4;padding:32px;color:#14201B">
    <div style="max-width:560px;margin:0 auto;background:#fffdf8;border:1px solid #e4dac8;border-radius:18px;padding:32px">
      <p style="font-family:Arial,sans-serif;letter-spacing:.14em;text-transform:uppercase;font-size:11px;color:#E8613C;margin:0 0 12px">WearAgain</p>
      <h1 style="font-size:26px;line-height:1.2;margin:0 0 16px;font-weight:600">${title}</h1>
      <div style="font-family:Arial,sans-serif;font-size:15px;line-height:1.65;color:#3a463f">${bodyHtml}</div>
      <hr style="border:none;border-top:1px dashed #d8cdb8;margin:24px 0" />
      <p style="font-family:Arial,sans-serif;font-size:12px;color:#7a857e;margin:0">WearAgain — give your clothes a second life. This is an automated message.</p>
    </div>
  </div>`;
}

function button(href, label) {
  return `<p style="margin:22px 0"><a href="${href}" style="background:#E8613C;color:#fffdf8;text-decoration:none;padding:12px 22px;border-radius:999px;font-family:Arial,sans-serif;font-size:14px;font-weight:bold;display:inline-block">${label}</a></p>`;
}

export function resetPasswordEmail(name, url) {
  return {
    subject: 'Reset your WearAgain password',
    text: `Hi ${name}, use this link to reset your WearAgain password (valid for 30 minutes): ${url}\nIf you did not request this, you can ignore this email.`,
    html: wrap(
      'Reset your password',
      `<p>Hi ${name},</p><p>We received a request to reset your WearAgain password. This link is valid for 30 minutes and can be used once.</p>${button(url, 'Choose a new password')}<p>If you did not request a password reset, you can safely ignore this email — your password will not change.</p>`,
    ),
  };
}

export function welcomeEmail(name, role) {
  const roleLine =
    role === 'ngo'
      ? 'Your organisation application has been received and is now awaiting review by our team. We will email you as soon as a decision is made.'
      : 'Your donor account is ready. When you are ready, list your first donation and our rule-based matching engine will suggest verified NGOs that need what you have.';
  return {
    subject: 'Welcome to WearAgain',
    text: `Hi ${name}, welcome to WearAgain! ${roleLine}`,
    html: wrap('Welcome to WearAgain', `<p>Hi ${name},</p><p>${roleLine}</p>`),
  };
}

export function ngoDecisionEmail(orgName, approved, reason) {
  const title = approved ? 'Your organisation is verified' : 'Update on your organisation application';
  const body = approved
    ? `<p>Hi ${orgName} team,</p><p>Great news — your organisation has been verified. You can now publish clothing requirements, receive matched donations and coordinate pickups from your NGO dashboard.</p>`
    : `<p>Hi ${orgName} team,</p><p>After reviewing your application, our team could not approve it at this time.</p><p><strong>Reason:</strong> ${reason || 'Not specified'}</p><p>You can update your profile and upload revised documents from your dashboard to request another review.</p>`;
  return { subject: title, text: `${title}. ${reason || ''}`, html: wrap(title, body) };
}

export function donationStatusEmail({ title, message, donorName, link }) {
  return {
    subject: title,
    text: `Hi ${donorName}, ${message}`,
    html: wrap(title, `<p>Hi ${donorName},</p><p>${message}</p>${link ? button(link, 'View donation') : ''}`),
  };
}
