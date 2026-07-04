import { createApp } from "../server/app";

/**
 * Vercel entry point. Vercel auto-detects a Hono app exported from a file
 * under `api/` as a serverless function (zero-config — no `hono/vercel`
 * wrapper needed outside of Next.js). Our routes are already defined with
 * the `/api/...` prefix baked in (see server/app.ts), which matches how
 * Vercel invokes this function for the whole `/api/*` path space.
 *
 * Local dev uses a separate entry (server/index.ts, via @hono/node-server)
 * — this file is Vercel-only and is never imported from there.
 */
export default createApp();
