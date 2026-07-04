/**
 * Server-side environment. These are NEVER exposed to the browser (no VITE_
 * prefix). Missing values are tolerated at boot so the server can start in a
 * partially-configured state; each feature checks the vars it needs and returns
 * a clear error if they're absent.
 */

function get(name: string, fallback = ""): string {
  return (process.env[name] ?? fallback).trim();
}

export const env = {
  // Where the browser reaches the app (for post-payment redirects).
  publicAppUrl: get("PUBLIC_APP_URL", "http://localhost:5173"),
  apiPort: Number(get("APP_API_PORT", "8787")),

  // Supabase (Postgres + Storage)
  supabaseUrl: get("SUPABASE_URL"),
  supabaseServiceRoleKey: get("SUPABASE_SERVICE_ROLE_KEY"),
  storageBucket: get("SUPABASE_STORAGE_BUCKET", "posters"),

  // Razorpay (Stripe is invite-only in India — see STORE_SETUP.md)
  razorpayKeyId: get("RAZORPAY_KEY_ID"),
  razorpayKeySecret: get("RAZORPAY_KEY_SECRET"),
  razorpayWebhookSecret: get("RAZORPAY_WEBHOOK_SECRET"),
  // Optional flat shipping fee (cents). 0 → folded into the item price only.
  shippingFlatCents: Number(get("SHIPPING_FLAT_CENTS", "0")),

  // Gelato
  gelatoApiKey: get("GELATO_API_KEY"),
  gelatoOrderUrl: get("GELATO_ORDER_URL", "https://order.gelatoapis.com/v4/orders"),
  // "draft" lets you inspect orders in Gelato before they print; "order" is live.
  gelatoOrderType: get("GELATO_ORDER_TYPE", "draft"),
  // Optional; if empty Gelato picks the cheapest available method.
  gelatoShipmentMethodUid: get("GELATO_SHIPMENT_METHOD_UID"),
  // Shared secret you append to the Gelato webhook URL (?secret=...) to verify it.
  gelatoWebhookSecret: get("GELATO_WEBHOOK_SECRET"),

  // Email (Resend)
  resendApiKey: get("RESEND_API_KEY"),
  orderFromEmail: get("ORDER_FROM_EMAIL", "orders@example.com"),
  // Where failure alerts go. Falls back to the from-address.
  alertEmail: get("ALERT_EMAIL"),

  get isProd(): boolean {
    return get("NODE_ENV") === "production";
  },
};

export function assertConfigured(keys: (keyof typeof env)[]): string | null {
  const missing = keys.filter((k) => {
    const v = env[k];
    return v === "" || v === undefined || v === null;
  });
  return missing.length ? `Missing server config: ${missing.join(", ")}` : null;
}
