import "./loadEnv"; // must run before any module that reads process.env
import { serve } from "@hono/node-server";
import { createApp } from "./app";
import { env } from "./env";

const app = createApp();

serve({ fetch: app.fetch, port: env.apiPort }, (info) => {
  console.log(`🖼️  Poster store API listening on http://localhost:${info.port}`);
  console.log(`    health: http://localhost:${info.port}/api/health`);
});
