import type { Context } from "hono";
import { verifyRazorpayWebhookSignature } from "../lib/razorpay";
import { supabase } from "../lib/supabase";
import { createGelatoOrder, splitName } from "../lib/gelato";
import { sendOrderConfirmation, sendFailureAlert } from "../lib/email";
import { getSize, formatPrice, type ShippingAddress } from "../lib/catalog";

/**
 * POST /api/webhooks/razorpay
 * On `payment.captured` we look up the order row that was created (with the
 * shipping address) BEFORE payment, mark it paid, submit it to Gelato, and
 * email the customer. Razorpay's payment webhook carries no shipping address —
 * that's why order.ts persists it up front instead of trying to recover it here.
 */
export async function razorpayWebhookHandler(c: Context) {
  const signature = c.req.header("x-razorpay-signature");
  if (!signature) return c.json({ error: "Missing signature." }, 400);

  const raw = await c.req.text();
  if (!verifyRazorpayWebhookSignature(raw, signature)) {
    console.error("[razorpay-webhook] signature verification failed");
    return c.json({ error: "Invalid signature." }, 400);
  }

  let event: any;
  try {
    event = JSON.parse(raw);
  } catch {
    return c.json({ error: "Invalid JSON." }, 400);
  }

  if (event.event !== "payment.captured") {
    return c.json({ received: true });
  }

  const payment = event.payload?.payment?.entity;
  if (!payment) return c.json({ received: true, note: "no payment entity" });

  const ourOrderId: string | undefined = payment.notes?.order_id;
  const razorpayOrderId: string | undefined = payment.order_id;

  try {
    await fulfil({ ourOrderId, razorpayOrderId, paymentId: payment.id, email: payment.email });
  } catch (err) {
    console.error("[razorpay-webhook] fulfilment error:", err);
    // 500 → Razorpay retries. fulfil() is idempotent on order id, so retries are safe.
    return c.json({ error: "Fulfilment error." }, 500);
  }
  return c.json({ received: true });
}

async function fulfil(input: {
  ourOrderId?: string;
  razorpayOrderId?: string;
  paymentId: string;
  email?: string;
}): Promise<void> {
  const db = supabase();

  const query = db
    .from("orders")
    .select(
      "id,status,size_id,frame,product_uid,image_url,amount_total,currency,customer_email,shipping_address",
    );
  const { data: order } = input.ourOrderId
    ? await query.eq("id", input.ourOrderId).maybeSingle()
    : await query.eq("razorpay_order_id", input.razorpayOrderId ?? "").maybeSingle();

  if (!order) {
    console.error("[razorpay-webhook] order not found for payment", input.paymentId);
    await sendFailureAlert(
      "Paid order not found",
      `Razorpay payment ${input.paymentId} (order ${input.razorpayOrderId}) has no matching row.`,
    );
    return;
  }

  // Idempotency: skip if we've already moved past 'paid'/'pending_payment'.
  if (!["pending_payment", "gelato_failed"].includes(order.status)) return;

  await db
    .from("orders")
    .update({ status: "paid", razorpay_payment_id: input.paymentId })
    .eq("id", order.id);

  const size = getSize(order.size_id);
  const address = order.shipping_address as ShippingAddress | null;
  if (!size || !address) {
    const detail = `Order ${order.id}: missing size or shipping address at fulfilment time.`;
    await db.from("orders").update({ status: "gelato_failed", error: detail }).eq("id", order.id);
    await sendFailureAlert("Order missing data", detail);
    return;
  }

  const { firstName, lastName } = splitName(address.name);

  try {
    const gelato = await createGelatoOrder({
      orderReferenceId: order.id,
      customerReferenceId: order.customer_email || input.email || order.id,
      currency: order.currency,
      productUid: order.product_uid,
      fileUrl: order.image_url,
      quantity: 1,
      shippingAddress: {
        firstName,
        lastName,
        addressLine1: address.line1,
        addressLine2: address.line2,
        city: address.city,
        state: address.state,
        postCode: address.postalCode,
        country: address.country,
        email: order.customer_email || input.email || "",
        phone: address.phone,
      },
    });

    await db
      .from("orders")
      .update({ status: "submitted", gelato_order_id: gelato.id, error: null })
      .eq("id", order.id);

    if (order.customer_email) {
      await sendOrderConfirmation(order.customer_email, {
        sizeLabel: size.label,
        frameLabel: order.frame === "none" ? "No frame" : "Framed",
        amount: formatPrice(order.amount_total, order.currency),
        reference: order.id.slice(-12),
      });
    }
  } catch (err) {
    const detail = err instanceof Error ? err.message : "Unknown Gelato error";
    console.error("[razorpay-webhook] Gelato failed:", detail);
    await db.from("orders").update({ status: "gelato_failed", error: detail }).eq("id", order.id);
    await sendFailureAlert(
      "Gelato submission failed (order is PAID)",
      `Order: ${order.id}\nProduct: ${order.product_uid}\nImage: ${order.image_url}\n\n${detail}`,
    );
    // Swallow: order is paid + recorded + alerted, not silently lost.
  }
}
