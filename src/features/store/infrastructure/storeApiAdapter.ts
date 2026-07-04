import { fetchAdapter } from "@/core/http";
import type { FrameId, ShippingAddress } from "@/features/store/domain/catalog";

/**
 * Client adapter for our own commerce backend (the Hono server under /api).
 * All IO lives here so UI/hooks stay free of raw network calls.
 */

const API_BASE = "/api";

export interface UploadResult {
  url: string;
  key: string;
}

/**
 * Streams the print-ready PNG to the backend, which stores it and returns a
 * publicly fetchable URL (required by Gelato). Sent as a raw binary body —
 * the shared IHttp port only accepts string bodies, so this one call uses
 * fetch directly, which is appropriate inside an infrastructure adapter.
 */
export async function uploadPosterImage(blob: Blob): Promise<UploadResult> {
  const res = await fetch(`${API_BASE}/upload`, {
    method: "POST",
    headers: { "Content-Type": "image/png" },
    body: blob,
  });
  if (!res.ok) {
    throw new Error(await extractError(res, "Upload failed"));
  }
  return (await res.json()) as UploadResult;
}

export interface CreateOrderRequest {
  imageUrl: string;
  sizeId: string;
  frame: FrameId;
  poster: { city: string; country: string; theme: string };
  shipping: ShippingAddress;
}

export interface CreateOrderResult {
  orderId: string;
  razorpayOrderId: string;
  razorpayKeyId: string;
  amount: number;
  currency: string;
}

export async function createOrder(
  req: CreateOrderRequest,
): Promise<CreateOrderResult> {
  const res = await fetchAdapter.post(
    `${API_BASE}/create-order`,
    JSON.stringify(req),
    { headers: { "Content-Type": "application/json" } },
    30_000,
  );
  if (!res.ok) {
    throw new Error(await extractError(res, "Could not start checkout"));
  }
  return (await res.json()) as CreateOrderResult;
}

async function extractError(res: Response, fallback: string): Promise<string> {
  try {
    const data = (await res.json()) as { error?: string };
    return data.error || `${fallback} (${res.status})`;
  } catch {
    return `${fallback} (${res.status})`;
  }
}
