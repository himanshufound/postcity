import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { env } from "../env";

let client: SupabaseClient | null = null;

/** Service-role client — bypasses RLS. Server-only, never ship this to a browser. */
export function supabase(): SupabaseClient {
  if (!env.supabaseUrl || !env.supabaseServiceRoleKey) {
    throw new Error(
      "Supabase is not configured (SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY).",
    );
  }
  if (!client) {
    client = createClient(env.supabaseUrl, env.supabaseServiceRoleKey, {
      auth: { persistSession: false },
    });
  }
  return client;
}

/**
 * status: 'pending_payment' → 'paid' → 'submitted' → (Gelato statuses) | 'gelato_failed'
 * The row is created (status 'pending_payment') BEFORE the customer pays, so
 * the Razorpay webhook — which carries no shipping info — has everything it
 * needs already on hand and only has to flip the status and fulfil.
 */
export interface OrderRow {
  id?: string;
  razorpay_order_id: string;
  razorpay_payment_id?: string | null;
  gelato_order_id?: string | null;
  status: string;
  size_id: string;
  frame: string;
  product_uid: string;
  image_url: string;
  amount_total: number;
  currency: string;
  customer_email: string;
  customer_phone?: string | null;
  shipping_address: unknown;
  poster?: unknown;
  tracking_url?: string | null;
  error?: string | null;
}

/**
 * Uploads a PNG to the posters bucket and returns its public URL. The bucket
 * must be public-read (Gelato needs to fetch the file); write access is
 * service-role only.
 */
export async function uploadPoster(
  bytes: Uint8Array,
  key: string,
): Promise<{ url: string; key: string }> {
  const bucket = env.storageBucket;
  const { error } = await supabase()
    .storage.from(bucket)
    .upload(key, bytes, { contentType: "image/png", upsert: false });
  if (error) throw new Error(`Storage upload failed: ${error.message}`);

  const { data } = supabase().storage.from(bucket).getPublicUrl(key);
  return { url: data.publicUrl, key };
}
