import { Hono } from "hono";
import { cors } from "hono/cors";
import { uploadHandler } from "./routes/upload";
import { createOrderHandler } from "./routes/order";
import { razorpayWebhookHandler } from "./routes/razorpayWebhook";
import { gelatoWebhookHandler } from "./routes/gelatoWebhook";

/**
 * The commerce API. Portable Hono app — runs on Node (local dev), and can be
 * dropped onto Vercel / Cloudflare Workers / Bun with their respective adapters.
 * Mounted under /api both locally (via Vite proxy) and in production.
 */
export function createApp() {
  const app = new Hono();

  app.use("/api/*", cors());

  app.onError((err, c) => {
    console.error("[api]", err);
    return c.json({ error: err.message || "Internal server error." }, 500);
  });

  app.get("/api/health", (c) => c.json({ ok: true }));

  app.post("/api/upload", uploadHandler);
  app.post("/api/create-order", createOrderHandler);

  // Webhooks read the raw body themselves — do not add body parsers here.
  app.post("/api/webhooks/razorpay", razorpayWebhookHandler);
  app.post("/api/webhooks/gelato", gelatoWebhookHandler);

  return app;
}
