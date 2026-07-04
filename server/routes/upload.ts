import type { Context } from "hono";
import { randomUUID } from "node:crypto";
import { uploadPoster } from "../lib/supabase";

const MAX_BYTES = 20 * 1024 * 1024; // 20 MB safety cap

/**
 * POST /api/upload — accepts a raw image/png body, stores it, and returns a
 * public URL Gelato can fetch. Kept deliberately simple; add auth/rate-limits
 * before exposing publicly at scale.
 */
export async function uploadHandler(c: Context) {
  const contentType = c.req.header("content-type") || "";
  if (!contentType.includes("image/png")) {
    return c.json({ error: "Expected image/png body." }, 415);
  }

  const buf = await c.req.arrayBuffer();
  if (buf.byteLength === 0) return c.json({ error: "Empty body." }, 400);
  if (buf.byteLength > MAX_BYTES) {
    return c.json({ error: "Image too large." }, 413);
  }

  const datePrefix = new Date().toISOString().slice(0, 10);
  const key = `${datePrefix}/${randomUUID()}.png`;

  try {
    const result = await uploadPoster(new Uint8Array(buf), key);
    return c.json(result);
  } catch (err) {
    console.error("[upload]", err);
    return c.json(
      { error: err instanceof Error ? err.message : "Upload failed." },
      500,
    );
  }
}
