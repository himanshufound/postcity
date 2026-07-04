import type { Context } from "hono";
import { supabase } from "../lib/supabase";
import { createRazorpayOrder } from "../lib/razorpay";
import { env } from "../env";
import {
  getSize,
  getVariant,
  isPlaceholderUid,
  validateShippingAddress,
  CURRENCY,
  type FrameId,
  type ShippingAddress,
} from "../lib/catalog";

interface CreateOrderBody {
  imageUrl?: string;
  sizeId?: string;
  frame?: FrameId;
  poster?: { city?: string; country?: string; theme?: string };
  shipping?: ShippingAddress;
}

/**
 * POST /api/create-order
 * Validates the requested product against the AUTHORITATIVE server catalog
 * (client price is ignored), persists the order row BEFORE payment (with the
 * shipping address — Razorpay's payment webhook carries no address info), then
 * opens a Razorpay Order for the browser's Checkout widget to pay against.
 */
export async function createOrderHandler(c: Context) {
  let body: CreateOrderBody;
  try {
    body = await c.req.json();
  } catch {
    return c.json({ error: "Invalid JSON." }, 400);
  }

  const { imageUrl, sizeId, frame, shipping } = body;
  if (!imageUrl || !sizeId || !frame || !shipping) {
    return c.json({ error: "Missing imageUrl, sizeId, frame or shipping." }, 400);
  }
  if (!/^https?:\/\//.test(imageUrl)) {
    return c.json({ error: "imageUrl must be an absolute URL." }, 400);
  }

  const size = getSize(sizeId);
  const variant = getVariant(sizeId, frame);
  if (!size || !variant) {
    return c.json({ error: "Unknown product." }, 400);
  }
  if (isPlaceholderUid(variant.gelatoProductUid)) {
    return c.json(
      { error: "Product not connected to Gelato yet (placeholder UID)." },
      409,
    );
  }

  const addressError = validateShippingAddress(shipping);
  if (addressError) {
    return c.json({ error: addressError }, 400);
  }

  const amountMinor = variant.priceCents + env.shippingFlatCents;
  const db = supabase();

  const { data: row, error: insertError } = await db
    .from("orders")
    .insert({
      razorpay_order_id: "", // filled in once Razorpay confirms the order below
      status: "pending_payment",
      size_id: sizeId,
      frame,
      product_uid: variant.gelatoProductUid,
      image_url: imageUrl,
      amount_total: amountMinor,
      currency: CURRENCY,
      customer_email: shipping.email,
      customer_phone: shipping.phone || null,
      shipping_address: shipping,
      poster: {
        city: (body.poster?.city || "").slice(0, 120),
        country: (body.poster?.country || "").slice(0, 120),
        theme: (body.poster?.theme || "").slice(0, 60),
      },
    })
    .select("id")
    .single();

  if (insertError || !row) {
    console.error("[create-order] insert failed:", insertError);
    return c.json({ error: "Could not create order." }, 500);
  }

  try {
    const rpOrder = await createRazorpayOrder({
      amountMinor,
      currency: CURRENCY,
      ourOrderId: row.id,
    });

    await db
      .from("orders")
      .update({ razorpay_order_id: rpOrder.id })
      .eq("id", row.id);

    return c.json({
      orderId: row.id,
      razorpayOrderId: rpOrder.id,
      razorpayKeyId: env.razorpayKeyId,
      amount: amountMinor,
      currency: CURRENCY,
    });
  } catch (err) {
    console.error("[create-order] Razorpay order failed:", err);
    await db
      .from("orders")
      .update({ status: "order_create_failed", error: String(err) })
      .eq("id", row.id);
    return c.json(
      { error: err instanceof Error ? err.message : "Could not start payment." },
      500,
    );
  }
}
