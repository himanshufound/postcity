import { Resend } from "resend";
import { env } from "../env";

let client: Resend | null = null;

function resend(): Resend | null {
  if (!env.resendApiKey) return null; // email is optional; degrade gracefully
  if (!client) client = new Resend(env.resendApiKey);
  return client;
}

async function send(to: string, subject: string, html: string): Promise<void> {
  const r = resend();
  if (!r || !to) {
    console.warn(`[email] skipped "${subject}" → ${to || "(no recipient)"} (Resend not configured)`);
    return;
  }
  try {
    await r.emails.send({ from: env.orderFromEmail, to, subject, html });
  } catch (err) {
    console.error("[email] send failed:", err);
  }
}

const shell = (inner: string) => `
  <div style="font-family:system-ui,sans-serif;max-width:520px;margin:0 auto;color:#1a1a1a">
    ${inner}
    <p style="color:#888;font-size:12px;margin-top:28px">Sent by your poster store · fulfilled by Gelato</p>
  </div>`;

export function sendOrderConfirmation(to: string, o: {
  sizeLabel: string;
  frameLabel: string;
  amount: string;
  reference: string;
}): Promise<void> {
  return send(
    to,
    "Your poster order is confirmed 🎉",
    shell(`
      <h2>Thanks for your order!</h2>
      <p>We've received your payment and sent your design to print.</p>
      <table style="font-size:14px;line-height:1.8">
        <tr><td style="color:#888">Size</td><td>&nbsp;${o.sizeLabel}</td></tr>
        <tr><td style="color:#888">Frame</td><td>&nbsp;${o.frameLabel}</td></tr>
        <tr><td style="color:#888">Total</td><td>&nbsp;${o.amount}</td></tr>
        <tr><td style="color:#888">Order</td><td>&nbsp;${o.reference}</td></tr>
      </table>
      <p>We'll email you tracking as soon as it ships.</p>
    `),
  );
}

export function sendShippedEmail(to: string, o: {
  reference: string;
  trackingUrl?: string | null;
}): Promise<void> {
  const track = o.trackingUrl
    ? `<p><a href="${o.trackingUrl}" style="background:#f2632b;color:#fff;padding:10px 18px;border-radius:8px;text-decoration:none;display:inline-block">Track your parcel</a></p>`
    : `<p>Your parcel is on the way.</p>`;
  return send(
    to,
    "Your poster has shipped 📦",
    shell(`<h2>On its way!</h2><p>Order ${o.reference} has shipped.</p>${track}`),
  );
}

/** Alerts the operator when an order is paid but fulfilment failed. */
export function sendFailureAlert(subject: string, detail: string): Promise<void> {
  const to = env.alertEmail || env.orderFromEmail;
  return send(
    to,
    `⚠️ ${subject}`,
    shell(`<h2>Order needs attention</h2><pre style="white-space:pre-wrap;font-size:13px">${detail}</pre>`),
  );
}
