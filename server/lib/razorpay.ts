import Razorpay from "razorpay";
import { env } from "../env";

let client: Razorpay | null = null;

export function razorpay(): Razorpay {
  if (!env.razorpayKeyId || !env.razorpayKeySecret) {
    throw new Error(
      "Razorpay is not configured (RAZORPAY_KEY_ID / RAZORPAY_KEY_SECRET).",
    );
  }
  if (!client) {
    client = new Razorpay({
      key_id: env.razorpayKeyId,
      key_secret: env.razorpayKeySecret,
    });
  }
  return client;
}

export interface CreateRazorpayOrderInput {
  /** Total amount in the currency's minor unit (cents for USD). */
  amountMinor: number;
  currency: string;
  /** Our own order UUID — becomes the receipt and travels in notes so the
   *  webhook can look the order up without trusting anything else in the payload. */
  ourOrderId: string;
}

export async function createRazorpayOrder(
  input: CreateRazorpayOrderInput,
): Promise<{ id: string }> {
  const order = await razorpay().orders.create({
    amount: input.amountMinor,
    currency: input.currency,
    receipt: input.ourOrderId,
    payment_capture: true,
    notes: { order_id: input.ourOrderId },
  });
  return { id: order.id };
}

/** Verifies the `X-Razorpay-Signature` header on an incoming webhook. */
export function verifyRazorpayWebhookSignature(
  rawBody: string,
  signature: string,
): boolean {
  if (!env.razorpayWebhookSecret) return false;
  return Razorpay.validateWebhookSignature(
    rawBody,
    signature,
    env.razorpayWebhookSecret,
  );
}
