import type { Context } from "hono";
import { supabase } from "../lib/supabase";
import { env } from "../env";
import { sendShippedEmail } from "../lib/email";

/**
 * POST /api/webhooks/gelato — receives Gelato fulfilment status events and
 * mirrors them onto the order row. Secure it by appending ?secret=... to the
 * webhook URL you register in Gelato (set GELATO_WEBHOOK_SECRET to match).
 */
export async function gelatoWebhookHandler(c: Context) {
  if (env.gelatoWebhookSecret) {
    if (c.req.query("secret") !== env.gelatoWebhookSecret) {
      return c.json({ error: "Unauthorized." }, 401);
    }
  }

  let body: any;
  try {
    body = await c.req.json();
  } catch {
    return c.json({ error: "Invalid JSON." }, 400);
  }

  const reference: string | undefined =
    body.orderReferenceId || body.order?.orderReferenceId;
  const gelatoId: string | undefined = body.orderId || body.id || body.order?.id;
  const status: string | undefined =
    body.fulfillmentStatus || body.status || body.order?.fulfillmentStatus;

  if (!reference && !gelatoId) {
    return c.json({ received: true, note: "no order identifier" });
  }

  const trackingUrl = extractTrackingUrl(body);

  try {
    const db = supabase();
    const query = db.from("orders").select("id,customer_email,status,gelato_order_reference");
    const { data: order } = reference
      ? await query.eq("gelato_order_reference", reference).maybeSingle()
      : await query.eq("gelato_order_id", gelatoId!).maybeSingle();

    if (!order) return c.json({ received: true, note: "order not found" });

    const update: Record<string, unknown> = { updated_at: new Date().toISOString() };
    if (status) update.status = status;
    if (gelatoId) update.gelato_order_id = gelatoId;
    if (trackingUrl) update.tracking_url = trackingUrl;
    await db.from("orders").update(update).eq("id", order.id);

    const shipped = /ship|transit|deliver/i.test(status || "");
    if (shipped && order.customer_email) {
      await sendShippedEmail(order.customer_email, {
        reference: (order.gelato_order_reference || "").slice(-12),
        trackingUrl,
      });
    }
  } catch (err) {
    console.error("[gelato-webhook]", err);
    return c.json({ error: "Processing error." }, 500);
  }

  return c.json({ received: true });
}

function extractTrackingUrl(body: any): string | null {
  if (typeof body.trackingUrl === "string") return body.trackingUrl;
  const items = body.items || body.order?.items || [];
  for (const item of items) {
    for (const f of item.fulfillments || []) {
      if (f.trackingUrl) return f.trackingUrl;
      if (f.trackingCode && f.trackingUrl) return f.trackingUrl;
    }
  }
  const shipments = body.shipments || [];
  for (const s of shipments) {
    if (s.trackingUrl) return s.trackingUrl;
  }
  return null;
}
